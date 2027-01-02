# Crosswalk review for the street surveys

This review records where dated imagery shows crossing paint, which survey placements
support a saved crossing, and what evidence each remaining approach needs. Arrow-worker
is the canonical Gerardus store.

## Current coverage

The Dec 14, 2026 Pacific rollout checked all **29 surveys and 31 named street nodes**.
The public list contains 27 of the surveys. Broadway–Steiner and Union–Webster have
recorded December captures awaiting accepted placements. All 29 sites now have reference
bundles on Arrow. Twenty-seven have at least one accepted scan. SoMa 1 is an unlocated
playback demo.

A read-only evaluation covered the 22 published poses that matched an accepted Arrow
scan. Twelve had both ground p95 and façade p75 at or below 0.20 m. Four lacked usable
façade p75 data. Six exceeded at least one threshold. These are site-level measurements.
Each crossing still needs checks within its footprint. Marina, Van Ness–Sacramento,
Polk–Jackson and California–Steiner have a public versus Arrow pose mismatch.
Scott–Clay now has a scoped pre-bump acceptance on Arrow using the exact published
transform. Marina’s historical overlay uses its original scan and public transform.

Arrow returned 114 proposed markings within 38 m of the 31 named nodes, with at
least one proposal at 26 nodes. This proximity screen includes partial groups and
neighbouring markings. A proposal count cannot establish coverage.

On 31 December 2026, Arrow returned **29 saved crossing spans with 241 stripes
across twelve sites**. The other 17 surveys have no saved crossing. The
web export now carries **24 spans with 198 stripes at eight sites**, including
[the Scott–Clay north crossing](#does-the-rendered-north-crossing-fit-the-recording)
and [all four at Laguna–Eddy](survey-end-motion.md#what-did-the-regenerated-site-show).
Five spans with 43 stripes remain off the map. Columbus–North Point and
Lombard–Broderick need frontage checks. The
[27 background comparisons](survey-end-motion.md#can-we-keep-the-published-background)
found matching points even where the replay fingerprints differed.
California–Steiner needs a stable interval and a
[check of the station frontages](#do-the-two-station-footprints-contain-solid-walls).
At Polk–Jackson, [the east crossing](polk-jackson-east-crossing.md) passed the local
height checks and the [viewer retest](polk-jackson-east-crossing.md#did-the-close-up-still-hide-the-stripes).
The two frontages, placement and four lane windows remain open.
The previous 28 saved spans have [two survey-only views](#what-does-the-southern-california-crossing-look-like-in-the-public-frame).

| Survey               | Saved spans |         Stripes | Remaining scope                                                                                                              |
| -------------------- | ----------: | --------------: | ---------------------------------------------------------------------------------------------------------------------------- |
| Marina–Broderick     |           2 |          7 + 12 | Historical display. Check the physical ends and northern access. West provisionally unmarked.                                |
| Lombard–Laguna       |           4 | 6 + 14 + 6 + 14 | All four approaches are verified for the web release.                                                                        |
| Embarcadero–Folsom   |           4 |   7 + 9 + 4 + 9 | Check [the inland beam gap](#why-did-a-longer-recording-miss-the-inland-paint) and the rail median separately.               |
| Columbus–North Point |           2 |          13 + 8 | Check [southeast and west ends](#which-north-point-stripes-repeat-on-the-drive).                                             |
| Embarcadero–Bryant   |           3 |      4 + 11 + 6 | Check the [blind spots inland](#did-a-clear-interval-expose-both-inland-crossings-at-bryant) and the waterfront access.      |
| Lombard–Broderick    |           1 |               8 | Resolve the south approach placement and the partially obscured east and west approaches.                                    |
| Embarcadero–Broadway |           3 |      7 + 9 + 12 | Verify the northwest bay-side and southeast inland spans and the rail and path boundaries.                                   |
| Hyde–O’Farrell       |           3 |       8 + 9 + 9 | Resolve the shortened terminal and uniform fit on the east approach.                                                         |
| Laguna–Eddy          |           4 |   7 + 7 + 7 + 7 | [Four in the shorter replay](survey-end-motion.md#what-did-the-regenerated-site-show). The south stripe retains its gap.     |
| California–Steiner   |           1 |               7 | [South saved](#what-do-the-californiasteiner-drives-add). Check the other ends and motion.                                   |
| Polk–Jackson         |           1 |               7 | [East saved](polk-jackson-east-crossing.md). Verify north gaps, west short ends and the south limit.                         |
| Scott–Clay           |           1 |               7 | [North in web export](#does-the-rendered-north-crossing-fit-the-recording). Verify east and south ends and the western kerb. |

All 27 public manifests, first-part headers, placements and compressed
vector files matched main at `73b36633b102fc82082e5d8134d4a1300f7d3eee`
before adding Scott's northern span.
On 31 December I read the models and street features at all 29 sites from
Arrow. All 27 served placements, 27 compressed vector files and the Marina
overlay matched `388bfa4cd9660be8c81ef22b4a6159a4c9264521` byte for byte.

I ran `scene-vectors.py --crosswalks-only` against Arrow for the twelve
sites with paint. I used each saved source scan or the unique scan matching
its pose, and the historical replay at Marina. All 29 feature and revision
pairs matched. Count fitted stripes after omissions. Laguna’s split stripe
counts once, giving 242 painted pieces for 241 stripes.

The 22 spans in standard web arrays matched the fresh exports exactly,
including the row IDs. For the [two historical spans at Marina](#saved-revisions-and-public-paint)
I compared the seven and twelve projected strokes separately. Every component
differed by less than `0.00001` in the stored units. This checks the
published coordinates. At 65 s, with normal Google scenery depth testing,
all seven Broderick stripes were visible at 90° and 42°. Part of the
twelve-stripe waterfront span remained hidden at both angles. Showing
paint through scenery revealed all twelve overhead. Keep the measured
heights and investigate that local obstruction separately.

Each saved pattern uses one width, one span and regular spacing. The fitter checks the
shared footprint before export. The published Marina overlay can be rebuilt exactly
from Arrow for its original capture. The rules and read-only rebuilding command are in
the [crosswalk display check](survey-crosswalk-display.md).

### Would fresh street vectors keep the public lanes?

**Twenty-six surveys risk losing lanes on a full export.** Compare the
published vectors at `0f698676276a5953473e06c33647a85c0b361ef4` with
Arrow on 30 December 2026. The 27 public surveys have **137 saved travel
lanes**. Of these, 85 carry one or more reviewed time windows. Only
Ashbury–Downey still has matching IDs on Arrow, five of the eleven native
lanes at that site. The other 26 sites have no saved travel lane IDs in
the current street-use response. A replacement from that layer would
omit **132 lanes, including 80 with windows**. This comparison cannot
tell us why the two stores differ.

Run [the read-only check](../../../tools/s2-archive/README.md#street-geometry-from-gerardus)
with `GERARDUS_URL` set to the intended server. I compared
`ListStreetUse` feature IDs with the site-frame GeoJSON used by the
exporter. Both checks counted only saved `street_use` features of kind
`travel_lane`. The 27 served vector files matched the repository. The
unlocated SoMa demo has no vectors. The two unpublished December surveys
have no public baseline.

| Site                  | Public lanes | With windows | Missing IDs |
| --------------------- | -----------: | -----------: | ----------: |
| Ashbury–Downey        |            5 |            5 |           0 |
| Embarcadero–Bryant    |            3 |            3 |           3 |
| Columbus–North Point  |            7 |            1 |           7 |
| Lombard–Broderick     |            6 |            5 |           6 |
| Laguna–Eddy           |            1 |            1 |           1 |
| California–Steiner    |            6 |            6 |           6 |
| Scott–Clay            |            2 |            2 |           2 |
| Other 20 public sites |          107 |           62 |         107 |

I checked the recording references separately. Across all 27 public sites
the 85 lanes with windows have 93 intervals. Each interval had a start
before its end and matched a published part header on both
`source_vrlog_sha256` and `start_ns` (the window's `part_start_ns`).
This checks identity and ordering only. It does not test the support
for every passage or whether the window fits inside a stable interval.

The [earlier review files](survey-lane-approval-review.md#provenance)
matched all four documented hashes for preflight, approval, readback
and follow-up. I also compared the 24 `reviewed-lanes.json` receipts
at `becbe1dd87b06fbcd2050ff6c3834e8df3f1636c` with the 125 published
lanes at those sites. All 72 former IDs still occurred. For 57 of them,
the geometry and every `REVIEWED_LANE_IDENTITY` property agreed exactly.
All 57 also matched on the sorted triples of part start, window start
and window end. **None of those 57 matched on replay fingerprint.**
The current windows matched the current part headers. Retain that
distinction if the earlier lane evidence is recovered. These receipts
alone cannot authorise a transfer between recordings or site frames.

Use the [Scott crossing-only comparison](#what-survived-saving-and-export)
when checking paint at an unchanged transform. An ID match alone proves
neither placement nor scope. Before replacing a whole scene, reconcile
the original lane geometry, pose, source recording, part start and timed
windows. A proposal cannot substitute for a missing review.

On 30 December the viewer passed the [terrain check](#does-any-paint-go-under-the-survey-surface)
for all 28 saved spans. Use the public ground with the checked overlay
at ten sites, including Marina's historical projection. At California–Steiner
use the full Arrow export with its own placement. Sample `createCrosswalkHeight`
in sensor axes before levelling both meshes. The 234 stripes gave 235
pieces, 2,908 supported vertices, 2,438 triangles and 11,345 intersections.
Clearance was 19–101 mm with at most 5 × 10⁻¹⁵ m² area discrepancy per
triangle. This measures display clearance. It leaves the outstanding
physical checks open. The combined imagery comparisons follow below.

#### Which original lane lines can we recover?

**All 137 published paths still agree with earlier releases.** Keep them while
checking new paint. At `411edcd433130f76a66bb45440a4e9019821c3bd`, I compared
each `street_use` travel lane by ID, ordered sensor coordinates and
all properties except `reviewed_lane_windows`. All 125 at the first
24 sites agreed with `05b0daa1e5a575d6ae1403b1ea622fa627e062e7`.
The other twelve agreed with `af22939e176215a32349383ea402a41c3d001d30`
(six at California–Steiner, four at Polk–Jackson and two at Scott–Clay).
These are display records. Check the [recording and interval](#would-fresh-street-vectors-keep-the-public-lanes)
separately before using a line in a replay.

For the first 24 sites I also checked the December site coordinates.
The SHA-256 of `placement-release-20261202/final-corpus-agreement.json`
is `08248b8c8857376194345a456f56145eff4563d349f7f50b87460369c5bdc792`.
Verify each `final-corpus-inputs` file against its `lane_response_sha256`,
cell and placement record. All 24 matched. Each lane ID had a distinct row
within its site. Invert the published `sensor_to_site` transform by
applying the transposed rotation after subtracting the translation
in metres. Use `scene_features` from
[the exporter](../../../tools/s2-archive/scene-vectors.py) to compare
the ordered XYZ to the nearest centimetre and the same properties as above.

| Comparison with the December inputs                                                     | Lines | With public windows |
| --------------------------------------------------------------------------------------- | ----: | ------------------: |
| Match at the same Arrow record, model and bundle                                        |    93 |                  58 |
| Match at the same record with a different model or bundle at Embarcadero–Broadway       |    10 |                   0 |
| Match only against the historical placement at Marina–Broderick and Van Ness–Sacramento | 7 + 6 |               0 + 6 |
| Match the earlier Lombard–Laguna release only                                           |     9 |                   9 |

**116 of 125** match the public geometry. The first row includes three
Bryant inputs that already carry review windows. Excluding those leaves
90 lines from inputs without embedded windows. Of these, 55 have windows
in the public scene. The model check used the 30 December Arrow
`GetSiteModel` responses. For 22 sites the accepted record, both frame
IDs and the matrix at export precision agreed. For 21 of those the
model and bundle IDs also agreed. A matching transform alone says
nothing about the quality of the physical fit.

Using the unrounded Arrow pose instead of the published matrix gave
99 matches among those 22 sites. The published matrix gave 103.
One coordinate moved by 1 cm after rounding on each of four lines
(ID suffixes `BGJTW` at Columbus–North Point, `6ZZEK` at Columbus–Broadway,
`YTD2K` at Embarcadero–Folsom and `P869W` at 3rd–Folsom). The matrix
records translation to 0.1 mm and rotation to twelve decimal places.
Reproduce the original precision before deciding that a lane moved.

All nine Lombard–Laguna inputs reproduce the earlier lines at
`ff12ec7c2ecc15569bac3e9b3c9d134d0633ffc1`. The later
`315aaee` fitter preview matches five current paths. Four differ in
both vertex count and source IDs. The preview SHA-256 is
`0f5749639db7f09ebc439e2224005666e2d14b75a2fecf0bed97784f0208601e`.
The [through-traffic fit](../../ui/survey-approach-speed.md#lombardlaguna-lane-review)
at `137e916a4cfe93b8135ee77e4ec99e14ab9d516d` matches all nine.
Keep that fit when comparing the paint. The earlier rows alone cannot establish
the current path, its timing or the limits of a turn.

### What does the southern California crossing look like in the public frame?

I reopened `gms:01MB4N7KSR9MANBFF9E8C88AE6` in Street Painter on
30 December. It showed four vertices and seven 0.67 m stripes. The
Visualiser sources at `1a52bd9b2068e0d61ca15754ce375e2c91c767c5`
matched the review build (Git tree `2034151584c02e810588800b8bbdab6fc7f93964`).
I first selected the saved decision by hand. With the VRLOG alone,
VV displayed the record for comparison. I then [opened the matching
run](#which-field-belongs-to-this-recording) and checked the same mark at
the accepted pose.

The [standard preview](../../../tools/s2-archive/README.md#preview-saved-crossings-before-publication)
still refused the mismatch. Both placements share a site frame and
reference bundle. For a [separate display comparison](survey-crosswalk-display.md#comparing-the-two-california-placements)
I projected the saved site coordinates into each sensor frame. The four
outline vertices and fourteen stripe ends differed by 12.6–12.8 mm in
plan. That is the effect of choosing a transform on these points.
Absolute placement accuracy remains open.

I used the published projection in the
[deployed player at 697.207262 s](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=697.207262&scenery-height=geoid18#evidence).
The manifest, first part header, placement and compressed vectors matched
the Git revision above. The camera reported GEOID18 −32.536 m. At both
90° and 42° the scenery hid parts of several stripes. **Show paint through
scenery** revealed all seven. Switching off the imagery left seven intact
stripes across the two opposing lanes. Clearing the preview restored the
25° camera at 11:37. The link opens the unmodified recording. It does
not carry the comparison.

The 28 spans saved by 30 December across eleven sites had paired overhead and oblique
survey-only screenshots. California's pair records the private comparison. The two filenames start with `california-steiner-0-`.
The SHA-256 digests are
`eec29067e73bee59d04803fdfb6ef56ab264afdf4b8458c9e8c71d4496856a18`
for `overhead.jpg` and
`fbc6aeff39383f4fe5ec524bd40b955d55b0192bc66e8f7ffb771c396aa8e006`
for `oblique.jpg`. These are local review files. No imagery supplied
coordinates or heights. Keep the export on hold for the
[station frontage check](#do-the-two-station-footprints-contain-solid-walls),
the [moving end](survey-end-motion.md#did-the-scanner-move-at-californiasteiner)
and reconciliation of all six lane windows.

### Can we compare new paint without replacing lanes?

On 30 December I read the five outstanding paint exports against the files at
`13f8fac28c985bdbcba5c0d7a74a618d9c8da8ba`. The
[preview command](../../../tools/s2-archive/README.md#preview-saved-crossings-before-publication)
checked the accepted scan against the published placement. For the four matches,
the public vectors, placement, manifest and recording header each matched Git
byte for byte. The comparison uses the [saved revisions](#saved-revisions-and-public-paint)
and the later [Scott readback](#what-survived-saving-and-export).

| Site                 | Spans | Stripes | Local comparison                                         |
| -------------------- | ----: | ------: | -------------------------------------------------------- |
| Scott–Clay           |     1 |       7 | Same matrix, different records. Pre-bump only            |
| Laguna–Eddy          |     4 |      28 | Same placement. One gap gives 29 pieces                  |
| Columbus–North Point |     2 |      21 | Same placement. The frontage question remains open       |
| Lombard–Broderick    |     1 |       8 | Same placement. Check the disputed frontage separately   |
| California–Steiner   |     1 |       7 | Refused. The public matrix differs from the accepted one |

At 1,055.2 s the local Scott player rejected the Laguna receipt. With Scott's
receipt the camera framed seven stripes at 90° and 42°, with both lane lines
and the vehicle visible. Clearing twice, with a fresh preview in between,
restored the opening view at 25° and 50 m each time without moving the clock.
This exercised the local display without Google scenery. It changed no survey
asset. The receipt binds the comparison to the published files. It cannot prove
that the chosen scan belongs to the recording or settle a disputed kerb.

#### What did the combined preview show?

On 30 December 2026 the four public survey pages served viewer
`7e61cad581` from `f6cd8c56e675c7fb8fbffff586dda95bb936abca`.
I opened the matching saved crossings locally in the deployed player.
I checked each span at 90° and 42° with Google imagery and ordinary
occlusion, then compared with **Show paint through scenery**. These
were visual checks at the original city height. The public files
contained no paint at these four sites.

| Survey               |   Paused time | What was visible                                                                                                                                                                        |
| -------------------- | ------------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scott–Clay           |     1,055.2 s | All seven stripes, both lane directions and the vehicle. Toggling paint exposed an apparent offset at the stripe ends, particularly in the oblique view.                                |
| Columbus–North Point |     402.374 s | The northwest end resolved as detail loaded. Part of a stripe was obscured in the oblique view. The east span kept eight stripes and the blank after the first pair.                    |
| Lombard–Broderick    |     548.608 s | Eight northern stripes remained visible with a box and trail entering the span. This view did not resolve the low wall or canopy.                                                       |
| Laguna–Eddy          | 126 and 128 s | Seven stripes per approach. Scenery hid parts of the north and west stripes. The east set was visible. The southern sixth stripe retained its break with and without scenery occlusion. |

The [independent height comparison](../../ui/google-3d-scenery.md#comparing-local-geoid18-with-the-city-height)
tests the coordinate conversion. Retain the measured ground and original
lane windows. The [end of the Laguna recording](survey-end-motion.md) and
the [two frontage checks](bryant-lanes-and-frontage-review.md#what-would-settle-the-five-sites)
remain separate release decisions. No coordinates came from the imagery.

#### Did the local height explain the offset?

I repeated all eight previews at the same times and angles on 30 December
2026 with `scenery-height=geoid18` in deployed viewer `862b4aae08`
(`d1ea481b2f48684b8dba335d7fdc8c6e215c6a55`). I toggled **Show paint
through scenery** at both angles. All 64 stripes were present. The height
in the table is the geoid separation shown in the camera panel.

| Survey               | Height (m) | What changed with the local conversion                                                                                                                                              |
| -------------------- | ---------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scott–Clay           |    −32.539 | All seven stripes remained visible. Hiding and restoring the crossing still showed an apparent offset at the ends.                                                                  |
| Columbus–North Point |    −32.497 | Scenery obscured portions of several northwest stripes and clipped eastern ends. Drawing through the scenery restored the missing portions and kept the blank after the first pair. |
| Lombard–Broderick    |    −32.536 | All eight stripes showed overhead. At 42° parts of the middle stripes disappeared near the vehicle and returned with the diagnostic switch.                                         |
| Laguna–Eddy          |    −32.534 | North and west remained partly hidden. East remained visible. At 128 s the southern break persisted in both modes.                                                                  |

Keep this comparison optional. Better agreement with a datum conversion
does not guarantee agreement with a particular patch of the scenery mesh.
Neither raising individual stripes to clear obstructions nor shifting
their ends to match a texture would verify the underlying survey.
No registration, crossing or public scene asset changed in this check.

## Retained browser views on 2 January 2027

All 24 public crossing spans across eight surveys have paired 90° and 42° screenshots at the
same paused replay time, with Google 3D scenery enabled and normal occlusion. The eight
public compressed vector files match the frozen copies. SHA-256 receipts and screenshot files
are retained in `browser-evidence-20270102` on the attached LiDAR volume. Use the published
replay, debug camera menu and **Frame a saved crossing** to repeat each view. Seven pairs came
from the Bryant and Lombard–Laguna review. This pass added the other 17 pairs.

| Survey               | Paused time | Spans | Observation                                                                                                                                  |
| -------------------- | ----------: | ----: | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Embarcadero–Broadway |       160 s |     3 | The west pattern remains visible. Scenery clips part of the southeast bay-side and northwest inland ends.                                    |
| Embarcadero–Bryant   |       533 s |     3 | All published groups were visible in both views.                                                                                             |
| Embarcadero–Folsom   |       160 s |     4 | Parts of both bay-side groups and the southwest group sit behind the scenery in at least one view. All four northwest inland stripes appear. |
| Hyde–O’Farrell       |       100 s |     3 | The viewer warned of partial tile loading. The junction rendered in both views with part of each group clipped by scenery.                   |
| Laguna–Eddy          |       128 s |     4 | The north and west groups are partly obscured. All seven east positions show. The intentional gap in the south remains visible.              |
| Lombard–Laguna       |       310 s |     4 | The north and east groups are visible. Parts of the south and west groups are obscured in the normal oblique view.                           |
| Marina–Broderick     |       100 s |     2 | All seven Broderick stripes show. The diagnostic reveals the hidden Marina Boulevard paint in amber. Normal occlusion was restored.          |
| Scott–Clay           |   1,055.2 s |     1 | All seven stripes and both lane directions show in the pre-bump replay. The apparent offset at the stripe ends remains visible.              |

Check that scenery has actually rendered before saving the overhead view. At Laguna–Eddy the
camera and credits appeared before the scenery. A second view after tile rendering gives the
retained north screenshot. Differences between the overlay and context imagery remain a
prompt for the [field checks](survey-fieldwork.md). The screenshots contain contextual imagery.
No measured coordinates came from the imagery. The five saved spans outside the public exports
remain in their existing review states. This check did not change Arrow or publish geometry.

## Arrow and public display on 29 December 2026

**The public viewer carries 19 spans and 163 stripes.** The other three saved
spans have 29 stripes between them. Keep them off the public map while the
[frontage checks](bryant-lanes-and-frontage-review.md#kerb-and-wall-checks-on-29-december-2026)
remain open. The [approach screen](#approach-screen) below covers all 31 named
nodes, including the two nodes in each of the California–Lyon–Baker and
Marina–Webster–Beach recordings. An empty crossing layer leaves the approach
unresolved unless the evidence below establishes otherwise.

### Saved revisions and public paint

The order of the revisions follows the approaches, with the displayed stripe
count in brackets. A span stops at its reviewed end. In particular the eight
stripes on east North Point leave the recorded gap open.

| Survey               | Approaches and stripes                               | Arrow street-use revisions                                                                                                             | Public display  |
| -------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Bryant               | NW bay (4), west (11), SE bay (6)                    | `gms:01M9V42057FWPFKE2C2QNRX2K2`, `gms:01M9VJQ5SA8VM1KA3PHVPWDPWK`, `gms:01M9X9X2GGGZ404HVP61NA6XEW`                                   | All three       |
| North Point          | NW Columbus (13), east North Point (8)               | `gms:01M9TKR1EAN33C7F4M81KDTDXH`, `gms:01M9VRC3BBBBSGG32YXSZPQBRE`                                                                     | Both held       |
| Lombard–Broderick    | North Broderick (8)                                  | `gms:01M9V4NG39DA6Q7J85HYVMX0NM`                                                                                                       | Held            |
| Marina–Broderick     | Broderick (7), Marina (12)                           | `gms:01M9TKQJAHM7K3J5E1MTMGD56D`, `gms:01M9TKQJASJQPDWWGNSZR5S2NF`                                                                     | Both historical |
| Lombard–Laguna       | North (6), east (14), south (6), west (14)           | `gms:01M9TKR2SVKGSDZY2MR4GKJ47G`, `gms:01M9TKR2T0NK5P7Q1389P1E4T9`, `gms:01M9WHWTVJE47GCTNN1PERZ266`, `gms:01M9WHWTVXXFJ7JZP898C2FG2M` | All four        |
| Embarcadero–Broadway | SE bay (9), west (12), NW inland (7)                 | `gms:01M9V50W9FVKVHFN41JJEBRZ7E`, `gms:01M9VPP1Z985NCPGGY0R6N3Z6D`, `gms:01M9W3ZWQAH393YVYVHN5HA12P`                                   | All three       |
| Embarcadero–Folsom   | NW bay (7), SE bay (9), NW inland (4), SW Folsom (9) | `gms:01M9TKR307N3PG1MVCZ1DT0AD5`, `gms:01M9TKR308BQ8WDXFRB3CCNFD9`, `gms:01M9VT5WZMQFVF20QXDGA99M3V`, `gms:01M9WMH2YD4V4RBW8PB2WE2H0K` | All four        |
| Hyde–O’Farrell       | West (9), north (8), south (9)                       | `gms:01M9VAKXGAK27RERGQZHXRPQMT`, `gms:01M9VDMW01RJ4SXFWSBHPR6FYW`, `gms:01M9VDMW0BJZESJRV75ZE9KMQ7`                                   | All three       |

The 27 public placement files and compressed vectors matched the repository at
`55075a8e0628e35ae7f658dacc474e8e02e765d0`. Compare the recording header,
sensor and site frame names and the placement record in each vector collection
with the corresponding site model. For the eight sites with marks, use the
standard crossing export against Arrow and match each feature and row ID to
`ListStreetUse`. Rebuild the paint from the pattern before comparing it with
the public array. Seventeen spans with 144 stripes matched the standard arrays
exactly. Marina's two historical patterns reproduced all 19 exported strokes
exactly. Its footprint vertices agreed within 2 × 10⁻¹⁴ m. The served
`marina-review-geometry.js` had SHA-256
`e47cf7088e06e90207a6772898bd7529643c64fefd2f9d934c24511c1c31595c`.
The historical rendering proves repeatability at the original pose only.

### Does any paint go under the survey surface?

**All 192 stripes stayed above the exported ground.** Check this in the player’s
survey frame, using its own terrain triangles. The 29 held stripes use the same
exported ground in a local preview. Google imagery plays no part in this test.

| Survey               | Stripes | Paint triangles | Intersections | Vertical gap (mm) |
| -------------------- | ------: | --------------: | ------------: | ----------------: |
| Columbus–North Point |      21 |             242 |         1,251 |             32–75 |
| Embarcadero–Broadway |      28 |             362 |         1,675 |             49–96 |
| Embarcadero–Bryant   |      21 |             250 |         1,115 |             54–66 |
| Embarcadero–Folsom   |      29 |             362 |         1,685 |            19–101 |
| Hyde–O’Farrell       |      26 |             226 |         1,053 |              6–59 |
| Lombard–Broderick    |       8 |              64 |           271 |             55–66 |
| Lombard–Laguna       |      40 |             308 |         1,493 |             40–67 |
| Marina–Broderick     |      19 |             218 |         1,005 |             18–73 |

At the commit above, use the survey background’s `ground_z` or, if absent,
`min_z`. Follow `buildCrosswalks` in `scene-player.js` with the published
`up_sensor`, `createGroundSurface`, `createTrackGrounding` and `createCrosswalkPaint`.
The player adds 60 mm along the scene Y axis at sampled edges. Triangle
interpolation and the difference between sensor up and survey vertical affect
the gap. All 2,416 vertices had terrain support.

Transform both meshes to the level frame. Clip each paint triangle against each
overlapping ground triangle in the horizontal plane. Ignore intersections of
area at most 5 × 10⁻¹³ m². The sum of the clipped areas agreed with the projected
area of each paint triangle within 7 × 10⁻¹⁵ m². The height difference is linear
on each clipped polygon. Evaluate both heights at every polygon vertex and
report the range to the nearest millimetre. The 2,032 paint triangles yielded
9,548 intersections. The smallest gap was 6.21 mm at the south Hyde crossing. The
largest was 101.39 mm on the southeast bay side at Folsom. Inspect both when
checking occlusion. This test leaves survey accuracy and visibility through
other layers open.

The check used Node 22.17.1, Three.js 0.186.1 and comparison script SHA-256
`376456a2231b3b26a27d467ba54cb79ec12b98cc5b1f1be547550b319a6e0f43`.

### Six differences in placement records or models

Twenty-one public surveys matched the Arrow record, model and bundle. Of the
other six, two used the same numerical pose within export rounding. Compute
Arrow minus public translation in site east, north and up metres. The angle
is the magnitude of the relative 3D rotation. A change in angle carries no
instruction to move either survey.

| Survey               |         East (m) |        North (m) |           Up (m) | Angle (°) | Decision                                                                                                                |
| -------------------- | ---------------: | ---------------: | ---------------: | --------: | ----------------------------------------------------------------------------------------------------------------------- |
| Marina–Broderick     |         −0.02212 |         +0.86312 |         −0.02582 |   0.92453 | Keep the historical capture and pose paired. Resolve the disputed ends separately.                                      |
| Van Ness–Sacramento  |         −0.10231 |         −0.09475 |         −0.04042 |   0.32649 | Check the two bundle versions on fixed controls and the divided roadway.                                                |
| Polk–Jackson         |         −0.01954 |         −0.04375 |         +0.00552 |   0.06900 | Keep both decisions visible in the [pose comparison](#californiasteiner-and-polkjackson-placement-differences).         |
| California–Steiner   |         −0.00119 |         +0.01244 |         −0.00479 |   0.02028 | Confirm which capture the accepted decision covers. Do not move the pose to fit the paint.                              |
| Scott–Clay           |                0 |                0 |                0 |         0 | Identical transform, different record. Limit the acceptance to the pre-bump interval.                                   |
| Embarcadero–Broadway | <0.0001 absolute | <0.0001 absolute | <0.0001 absolute |  <0.00001 | Same decision and position at export precision. Review the changed bundle and model before replacing the street layers. |

At Embarcadero–Broadway record `gms:01M67BVJCNT7A4DSBZKRX5GJEG` stayed fixed.
The public bundle and model were
`3dbf3281456789e4128412c44dc3f78312c0bee4c60b2ef73ee373c45002ca7d` and
`0fcee30a6455ce62560b2d12a49105f551e9601c264e048cc1faaf0b679febaa`.
Arrow returned
`831f2cac6a8bac7f879d9525540efb30fce15edbb67aaafc0fc1ee05f345c96c` and
`f7e67dc4d0c4f38a30cbc450d68d8eceb99e0540d51b16f2f69612374cc0e617`.
The two December surveys without public scenes are covered in the
[five-recording review](bryant-lanes-and-frontage-review.md#independent-checks-on-the-five-recordings).

The [December drive](bryant-lanes-and-frontage-review.md#does-the-december-drive-locate-both-recordings)
favours Union–Fillmore. The new Broadway starting point still failed registration.
The [city grade sheets](bryant-lanes-and-frontage-review.md#which-junctions-fit-the-city-grades)
support checking Fillmore and Steiner first. Both surveys remain on hold.
The [side view at Union](bryant-lanes-and-frontage-review.md#does-the-side-view-settle-the-union-frontage)
leaves the low corner of parcel `SF0540018` unresolved. The [same 61 directions](bryant-lanes-and-frontage-review.md#what-did-the-same-beams-see-at-union)
reached beyond the mapped frontage both before and after the event.
Compare the low frontage with the surface above 2.5 m on site.

### Do the exported stripe ends match the saved paint?

**Keep Marina’s two historical crossings paired with their published placement.**
Changing just the placement would move their stripe ends by 0.917 to 1.154 m
in the sensor plane. With each scene’s own placement, all 398 published
ends agree with the saved paint to within 0.713 mm. This measures the
conversion to web coordinates. The physical position of a kerb, the
road height and clearance from a building need separate evidence.

On 31 December 2026 I compared the 27 public surveys with Arrow. The eight
sites showing paint had 24 spans and 198 stripes. One stripe at Laguna–Eddy
has two pieces. Four more sites had five spans with 43 stripes in Gerardus
only. I generated their coordinates in memory and kept them off the website.
The two unplaced recordings have no public placement to test.

Each column of distances uses the same sensor coordinates. **Public** uses
the matrix served with the scene. **Arrow** uses the current pose of the
scan named by the mark. The held rows show what would happen if we copied
the generated paint into the existing public scene. No such copy was made.

| Survey               | Display    | Ends | Public median (mm) | Public max (mm) | Arrow max (mm) |
| -------------------- | ---------- | ---: | -----------------: | --------------: | -------------: |
| Embarcadero–Bryant   | Public     |   42 |              0.401 |           0.602 |          0.581 |
| Embarcadero–Broadway | Public     |   56 |              0.367 |           0.633 |          0.634 |
| Embarcadero–Folsom   | Public     |   58 |              0.392 |           0.656 |          0.616 |
| Hyde–O’Farrell       | Public     |   52 |              0.413 |           0.675 |          0.645 |
| Laguna–Eddy          | Public     |   58 |              0.426 |           0.650 |          0.664 |
| Lombard–Laguna       | Public     |   80 |              0.393 |           0.713 |          0.674 |
| Marina–Broderick     | Historical |   38 |              0.419 |           0.507 |      1,154.017 |
| Scott–Clay           | Pre-bump   |   14 |              0.414 |           0.660 |          0.660 |
| Columbus–North Point | Held       |   42 |              0.378 |           0.602 |          0.604 |
| Lombard–Broderick    | Held       |   16 |              0.372 |           0.603 |          0.577 |
| California–Steiner   | Held       |   14 |             12.663 |          13.109 |          0.672 |
| Polk–Jackson         | Held       |   14 |             47.140 |          47.407 |          0.671 |

Rounding at this scale cannot explain the
[North Point frontage overlap](bryant-lanes-and-frontage-review.md#what-hid-the-north-point-track)
or the [height difference at Lombard–Broderick](#does-a-tilt-explain-the-low-southern-crossing).
For California and Polk, keep both
[placements](#six-differences-in-placement-records-or-models) in the review.
The smallest differences in the public frame were 12.196 mm at California
and 46.567 mm at Polk. These distances alone cannot select the better placement.

#### Which reference changed?

The [recording check](#which-recording-does-the-saved-decision-name)
found six references that differed from plain run and clip IDs. Five
identify [specific frame intervals](accumulated-scan-ground-review.md#what-did-vv-reopen).
I matched the parent recordings and retained the intervals. The sixth names
Scott’s pre-bump capture only.

I compared the first record per scan in Arrow’s `ListRegistrationRecords`
with `GetSiteModel` and `GetSite`. All 29 decisions agreed with their
model on scan, record, capture, state and pose. The frame definitions
agreed with the current sites, including the origins and datums. **Twenty-five
decisions name earlier bundles.** Their review dates precede preparation
of the current bundles. The sources or hashes for aerial points, kerbs and
footprints changed at Bryant, North Point and Lombard–Broderick.
A change in the source list or its hashes cannot tell us whether a specific
kerb moved. Check control points against the bundle used for the export.

#### Repeating the endpoint comparison

Use `28c5a56776baef59ef48ff804607ef88d405aa92`. The live
`placement.json` and compressed vectors matched that revision byte for byte
at all 27 sites. The [saved revisions](#saved-revisions-and-public-paint)
identify eight sets of marks. Use the additional revisions recorded below
for Laguna–Eddy, Scott–Clay and California–Steiner. At Polk–Jackson I read
`gms:01MB5PSNC2M74GZBWFSS2Y6NFK`. For Marina use
`marina-review-geometry.js` with SHA-256
`e47cf7088e06e90207a6772898bd7529643c64fefd2f9d934c24511c1c31595c`.
The module’s two arrays matched the historical output exactly.

1. Read `ListStreetUse` and `GetSiteModel` on Arrow. Bind each crossing to
   its scan and decision. Use the historical replay reference at Marina.
   Compare the standard arrays by feature and revision with
   `scene-vectors.py` using `--crosswalks-only` and that scan. Check widths,
   order and piece counts before comparing coordinates.
2. Independently expand `crosswalk_pattern_enu_v1` in site metres. At each
   zero-based position add the index times `step` to `first`. Skip omitted
   positions. Add the appropriate fraction of `span` for each end, starting
   at zero and finishing at one. For an interruption also use both break
   fractions in order. North Point keeps its blank and Laguna keeps its gap.
3. For each XYZ end subtract the placement translation. Solve the 3 × 3
   rotation system for sensor XYZ. For Arrow use the rotation quaternion
   in XYZW order and the translation in metres. For the public scene use
   the upper three rows of `sensor_to_site.matrix`. Compare XY with the
   corresponding end in `paint` by Euclidean distance. Take the median
   and maximum across all ends at that site before rounding.

I also repeated the calculation with `pattern_strokes` and the transposed
rotation. Both methods gave the same public maximum of 0.713 mm.
The web coordinates are rounded to millimetres and the public placement
has finite precision. Keep the exact matrix check for previews even if an
offset looks small on screen.

### What was visible in the browser?

I opened all 27 public surveys in Aerial and Overhead with Google imagery on.
For a repeatable screen use the survey URL with
`?debug=true&replay-time=65&replay-paused=1#evidence`. I used 22 s for
Lombard–Laguna, 533 s for Bryant, 1,086.873 s for North Point and 0.608 s for
Lombard–Broderick. This checks the player, camera controls and layer loading
at one instant per scene. It gives no physical clearance measurement.

The Marina pattern was visible in both views. Hyde showed three separate groups.
At the Embarcadero sites some spans fell outside the sensor-centred view.
Lombard–Laguna also clipped approaches. Some outlines draw in the foreground
even over an obscuring surface. The later
[close views of all 19 public spans](../../ui/google-3d-scenery.md#live-crossing-views-on-30-december-2026)
showed every span in full. Offsets at Broadway, Hyde and Laguna still need independent
checks. Paint drew over foreground objects at Folsom and Laguna.
I retained no Google imagery, following
the [viewer’s visual and data boundaries](../../ui/google-3d-scenery.md#visual-and-data-boundaries).

## Five more recordings in Street Painter on 30 December 2026

I opened the five full recordings on Hydra and selected all **14 saved crossings**
individually. Each selection showed the expected feature ID and four vertices.
The [saved revisions](#saved-revisions-and-public-paint) match the live vectors
for all 14 spans and **123 stripes**. Ashbury's eleven marks were all travel lanes.
An empty crossing layer there tells us nothing about whether paint was present.

### Which scan did the operator see?

At Embarcadero–Folsom two entries showed the same minute, heading and rounded
position. Selecting the matching decision in `2fa2e949` produced a warning that
it had changed. All four decisions lacked façade p75, p95 and range slope.
A fresh decode of an unchanged decision reproduced the warning because missing
values in the two copies compared unequal. Arrow returned the same records before and
after the failure.

I repeated the check in the signed Debug build of
[#1545](https://github.com/banshee-data/velocity.report/pull/1545),
`1feef5956c364ac91e8c43a0791035b4ffa3c294`. All 33 alignment tests passed,
including a genuine 1 cm movement and a zero compared with a missing reading.
The matching decision opened. In **Runs**, open the recording explicitly on
each server. In **Align**, choose the site, refresh **Records** and check the
decision and capture together. At Ashbury select the October decision. The
November scan has the same displayed heading and position.

| Site                 | Arrow decision                   | Capture prefix | Scans | Registered points | Replay time |
| -------------------- | -------------------------------- | -------------- | ----: | ----------------: | ----------: |
| Embarcadero–Folsom   | `gms:01M629Z9NM9P4VS28V7FCWWY6S` | `3a06421b`     |     2 |            88,747 |        1:05 |
| Lombard–Laguna       | `gms:01M65JQPJ01KGD7PQ8P8FHDPNM` | `95f63441`     |     1 |            42,723 |        0:22 |
| Embarcadero–Broadway | `gms:01M67BVJCNT7A4DSBZKRX5GJEG` | `ddf262a9`     |     1 |            50,172 |        1:05 |
| Hyde–O’Farrell       | `gms:01M680DBY7PV1RD7FVESY922EM` | `d40c419e`     |     1 |            20,565 |        1:05 |
| Ashbury–Downey       | `gms:01M637XHPEK6ANSKE5PZKWQG6B` | `69290ea7`     |     2 |            87,300 | 10:16–10:17 |

Street Painter drew the following fields under **This recording** at the default
five-track floor. Each `part=all&progress=1` request to the
[#1529 replay service](bryant-lanes-and-frontage-review.md#which-field-did-the-painter-use)
returned HTTP 200. The Laguna request took 95.933 s in the earlier build. The
table records the repeat with #1545. The times describe individual requests.

| Run                 | Rotations | Public frames | Tracks |  Cells | Request (s) | High / medium proposals | Spans / stripes |
| ------------------- | --------: | ------------: | -----: | -----: | ----------: | ----------------------: | --------------: |
| Folsom `fe14a1d7`   |    12,128 |         6,064 |  1,121 | 52,097 |      59.402 |                   0 / 5 |          4 / 29 |
| Laguna `514bf2ff`   |    23,276 |        11,638 |  1,703 | 66,885 |     104.484 |                  0 / 12 |          4 / 40 |
| Broadway `8338a7a1` |    12,096 |         6,048 |  1,268 | 63,386 |      76.557 |                   0 / 4 |          3 / 28 |
| Hyde `e8c3467a`     |    12,009 |         6,005 |    463 | 24,258 |      47.350 |                   0 / 5 |          3 / 26 |
| Ashbury `9070a6e4`  |    12,273 |         6,137 |    135 | 11,461 |      11.527 |                   4 / 1 |           0 / 0 |

Folsom’s separate site aggregate had 270 tracks in 18,268 cells. At Ashbury
all five proposals were already marked adopted. None of these replay runs had
a clip ID. Their run IDs differ from the capture references. **Send lane field**
remained disabled. I left the existing lane decisions in place.

### What the comparison establishes

The local recordings used `caa4b62dc2e64b50ee936a5b78a371aaca729594`, configuration
`sha256:247a4a648fa76ddd120d8a0a09a53bf5562571afb7c7777f133cc2121e9bd90b`
and the `site/hesai-pandar40p` ENU frame. I matched the database run IDs to the
recording directories and checked the packet filenames and configuration hashes
against the headers. Each published part had
the same start in nanoseconds and the expected stride-two count. The published
build was `8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16`. Sharing a start time does
not establish identical tracker output.

For each site I compared the Arrow models, registration histories, street-use
features and proposals before and after the session on Gerardus
`0.2.0+8ba93b3a3425`. All four reads agreed. I checked the live vector hashes
and part headers against the earlier inventory, then compared the decision,
feature IDs, source rows and stripe counts. Four sites matched the current
bundle and model. Broadway retained the
[older public bundle and model](#six-differences-in-placement-records-or-models).
Check those changed layers before replacing the public reference. This review
made no new placement or paint decision.

The [live obstruction checks](../../ui/google-3d-scenery.md#checking-the-obstruction-control)
settle the drawing order at Laguna and Folsom. The remaining measurements are
specific to the following approaches.

- At [Folsom](#southeast-inland-folsom-approach-and-rail-median) separate the
  inland ends from the rail median.
- At [Broadway](#remaining-embarcaderobroadway-carriageways) [check both ends](#what-did-the-full-broadway-recording-add)
  of the narrow bay-side mark and the two inland stations beside the rails.
- At [Hyde](#east-ofarrell-at-hyde) establish where the short terminal on east
  O’Farrell stops before fitting the group.
- At [Ashbury](#northeast-ashbury-at-downey) locate the opposite edge and the
  last band beyond the proposed end. The
  [frontage observations](#which-ashbury-returns-did-the-tracker-assign) remain
  a separate question.

## Which recording does the saved decision name?

On 31 December 2026 I compared the 29 site models on Arrow with the local
recording catalogue. Twenty-seven sites had placements. Of the 29 scan
references at those sites, **18 matched run IDs**, five matched clip IDs
and six matched neither in this catalogue. For all 18 runs the archived
VRLOG directory name, sensor, source filename, frame window and configuration
ID agreed with the run row. Seventeen also had a different clip ID. This
explains why opening the exact recording could still leave a reviewer
looking at **Comparing a saved pose**.

On main at `28c5a56776baef59ef48ff804607ef88d405aa92`, Street Painter
showed that message for Bryant even though both the open run and the
decision named `7ef484b6`. The app had kept just the clip ID for matching.
The fix keeps the original upload name and also recognises the exact run
when the reviewer explicitly opens a saved decision. Only the current
accepted decision for the scan qualifies. A run-specific match leaves the
clip preference alone.

To check the match, open **Runs**, select the original recording, pause
and open **Align**. Refresh **Records**, select the saved decision before
placing a hint, then choose **Paint streets → This recording**. Compare
the full IDs below. The short forms help locate the rows in the app.

| Recording              | Decision suffix | Native result          | Tracks |  Cells | Marks |
| ---------------------- | --------------- | ---------------------- | -----: | -----: | ----: |
| Bryant `7ef484b6`      | `6ZTABDS8`      | Pose accepted          |     54 |  2,038 |     3 |
| North Point `b08c0b6a` | `E61J4353`      | Pose accepted          |     74 |    124 |     2 |
| Bryant `9f4a5f41`      | `6ZTABDS8`      | Comparing a saved pose |  1,395 | 65,799 |     3 |

These are the results in the patched Debug app on Hydra with the
five-track floor. The two short recordings each contain 901 rotations.
Both loaded their existing models and decisions from Arrow. I selected
both North Point marks. The northwest mark had 13 stripes at 1.00 m width.
The east mark retained eight at 0.80 m and one blank. I used the stored
records without accepting a pose, uploading a field or changing a mark.

Send stayed disabled on the longer Bryant control. It has the same clip, sensor and source file as
the short run. The separately generated [Bryant full-rate release check](#bryant-full-rate-release-check)
uses another run, `248883d2`, with no clip binding. Opening that one by path
and then through Runs gave 1,456 tracks in 62,351 cells both times. The
site aggregate had 1,312 tracks in 65,015 cells. The current public
[turn at 8:53](https://velocity.report/surveys/embarcadero-bryant/?debug=true&replay-source=published&replay-paused=1&replay-time=533&scenery-height=geoid18#evidence)
showed 4, 11 and 6 stripes overhead and at 42°. The two inland approaches
are [still open](#did-a-clear-interval-expose-both-inland-crossings-at-bryant).
Recognising a recording establishes which saved decision applies. It
cannot establish the physical accuracy of that decision or resolve the
[North Point frontage](bryant-lanes-and-frontage-review.md#what-hid-the-north-point-track).

### Repeating the recording match

Use the run, clip, capture list, site, configuration, parameters and track
rows from the recording catalogue in an isolated review database. I checked
the copied rows against their sources, including the clip associations,
then ran SQLite foreign key and quick checks. Use the SHA-256 of the exact
`header.json` bytes followed by `index.bin` for the replay fingerprints
below. These identify the header and index. They do not cover frame payloads.

- Bryant decision `gms:01M684AR57ZPDAHJKC6ZTABDS8` names run
  `7ef484b6-8ada-4d17-a649-2eb40b24f321` on clip
  `dcc58069-fd30-460d-b629-88823e4b97d7`. Frame timestamps span
  `1788471697854391330`–`1788471787821846330` ns. The fingerprint is
  `b7f219ea0b7aca47189c2457bae26971c8392712228237da02ef66610920bc5a`.
- North Point decision `gms:01M678THXY2V5KK866E61J4353` names run
  `b08c0b6a-084c-46a7-a14a-f6b3ec7bd38b` on clip
  `1eb2cb1f-1e21-4efa-a114-794f375ed02c`. Frame timestamps span
  `1788375274547966330`–`1788375364522197330` ns. The fingerprint is
  `9d4f609f8785972520ff669480a0456387d443173c31f74e38baa3decc7836a4`.
- The control on the same Bryant clip is
  `9f4a5f41-ec66-4a24-9b50-7a432146209f`, with 13,625 rotations from
  `1788471637854069330` to `1788473000171311300` ns. Its fingerprint is
  `0b8c3b3c8cd5a54d08da6059ca76152eb938187796442ffb494e6b9df2963614`.

Both full-frame sources record build `ab787541c3cd9bfb2ac08422f88867caea3d1fed`
and configuration SHA-256
`ba9d319f60138b520b4eace9bc1eef26e7c45589c5781f2b7a1bbcf92e1c2d56`.
Keep the 90-second placement evidence separate from traffic counts for
the complete observation.

## Three recordings with no saved crossings on 30 December 2026

**Keep all three placements unchanged and leave the crossings open.** Columbus’s
current registration agrees with far more repeated surfaces than either earlier
decision. Howard’s height check is good, but a nearly flat road places weak
constraints on horizontal position. At 3rd a group of low surfaces conflicts
with the aerial survey. Only eight of 86 proposed stripe positions across the
three sites had repeat samples at both ends. These are sampling counts.
A beam reaching the road need not have struck paint.

### Which recording was in view?

I opened the archived VRLOGs in Velocity Visualiser on Hydra and drew each
decision from **Align → Records**. All three sites showed zero saved marks in
Street Painter. The recordings opened directly through the replay service.
There was no database run binding. The run field and Send stayed unavailable.
Medium lane proposals and the aggregate traffic layer do not establish paint.

| Survey            | Arrow decision                   | Registered points | VV offsets  | Public view | Medium lane proposals |
| ----------------- | -------------------------------- | ----------------: | ----------- | ----------- | --------------------: |
| Columbus–Broadway | `gms:01M5GKWEZRV8YEVPSRTA1YGE6Y` |            36,618 | 5:25, 29:20 | 5:25        |                    23 |
| Howard–6th        | `gms:01M69JDEK423MMZWZAHAYDCZMV` |            45,001 | 2:40, 14:20 | 2:40        |                     3 |
| 3rd–Folsom        | `gms:01M69HBF9Y6CS46MT2C3Y1YDZX` |            39,856 | 1:40, 6:15  | 6:15        |                     3 |

Changing recordings outside **Runs** in `714c763f` left Columbus’s map
over Howard, then Howard’s over 3rd. For each inspection I opened the
matching record explicitly. I repeated the transitions in
[#1547](https://github.com/banshee-data/velocity.report/pull/1547) at
`b227862ee84af4c3a50ddd821172f1bea7dc1e0b`. A seek held the Columbus
registration. Loading Howard cleared it. Choosing the paused second server
cleared Howard’s map and removed the acceptance action before a frame arrived.

The Arrow model, registration history, proposals and marks matched before and
after the checks. The live vectors matched the current model, bundle and
decision IDs. Each decision names an older bundle. I kept the pose fixed
against the current terrain. The public manifest and part header matched the
inventory. The public crossing arrays were empty. I checked Aerial and Overhead
with Google 3D enabled at the offsets above. At 3rd the first view was coarse.
Turning the imagery off and on brought back detailed scenery. These checks
show what the viewer loaded. They cannot resolve the geometry or clear the
[footprint conflicts](#published-vehicle-footprints). No imagery was retained.

### Which placement fits the same surfaces?

Take two 0.25 s windows, starting at the whole second below a quarter and
three quarters of the replay duration, from the first data packet. Apply the
[repeated surface test](bryant-lanes-and-frontage-review.md#where-does-the-ground-disagree)
in sensor coordinates. Keep the lowest point in each 0.6 m square at horizontal
ranges over 5 m and under 55 m. Pair mutual nearest neighbours within 0.20 m
and apply the local plane checks to their midpoints before testing any pose.
No stripe, vehicle or road alignment enters the fit. Compare the same centres
at each placement. The last two columns are absolute height errors.

| Decision                                  | Seconds    | Pairs | Continuous patches | Within 0.20 m | Median (m) | p95 (m) |
| ----------------------------------------- | ---------- | ----: | -----------------: | ------------: | ---------: | ------: |
| Columbus current                          | 508, 1,524 | 2,772 |                617 |           613 |      0.031 |   0.064 |
| Columbus `gms:01M5GG6MS9781BSYTRHTKT4FTS` | 508, 1,524 | 2,772 |                617 |           180 |      0.393 |   1.715 |
| Columbus `gms:01M5FS04R78ZAK8S2WX5G23MW9` | 508, 1,524 | 2,772 |                617 |           121 |      0.407 |   1.732 |
| Howard manual                             | 300, 901   | 2,332 |                383 |           383 |      0.040 |   0.085 |
| 3rd manual                                | 300, 901   | 3,150 |                504 |           455 |      0.048 |   7.496 |

At 3rd, ten centres were above the terrain by more than 0.20 m and 39 were
below it by more than 0.20 m. Retaining only centres below the sensor still
left 39 discrepancies among 494 centres. Of the 38 more than 1 m below the
terrain, twelve had a class 2 aerial return within 0.30 m horizontally.
Those twelve lay **7.51–7.56 m below** the nearest return. Of the 455 centres
within 0.20 m of terrain, 378 had a return that close and all 378 agreed
within 0.20 m. Report the two populations separately. Interpolation alone
cannot explain the low group. Verify which level each instrument saw east
of the sensor before changing a pose or choosing a surface for paint. See the
[earlier 3rd checks](#3rdfolsom-capture-check) for construction dates and
the independent 2025 comparison.

### Where did the beams reach the proposed stripe ends?

Sample 0.25 s every 20 s from 10 s to three seconds short of the end.
This gave 101, 60 and 60 windows in table order. Use each 3DEP proposal with
a pitch and a first corner within 56 m of the sensor. Centre its stated
number of stripes at the proposed pitch along the fourth corner’s axis,
starting from the first corner. Use the stated bar width across each centre.
Measure along the first edge. Test the last 0.35 m inside each end and
the adjoining 0.35 m outside. Require a return within 0.15 m vertically of
the ground in at least three distinct windows in each half, separately
for each band. Widening to 0.20 m left the two rightmost counts unchanged.
Suffixes identify proposals. Several are fragments and can overlap.

| Site     | Proposal  | Positions | Both inside ends | Inside and outside at both ends |
| -------- | --------- | --------: | ---------------: | ------------------------------: |
| Columbus | `RRV1Q1V` |         6 |                1 |                               0 |
| Columbus | `2WJCGJJ` |         6 |                0 |                               0 |
| Columbus | `67G7SRG` |         4 |                1 |                               0 |
| Columbus | `FZV0292` |         5 |                1 |                               1 |
| Columbus | `XK095TD` |         4 |                0 |                               0 |
| Columbus | `71M299B` |         8 |                0 |                               0 |
| Columbus | `WCAD6AW` |         6 |                0 |                               0 |
| Columbus | `MCCENE5` |         5 |                0 |                               0 |
| Columbus | `V30TF6Y` |         4 |                0 |                               0 |
| Howard   | `TA9ZS0H` |         7 |                1 |                               1 |
| Howard   | `S0W9CQM` |         9 |                1 |                               0 |
| Howard   | `AHGK03J` |         5 |                0 |                               0 |
| 3rd      | `PSNSBGT` |        11 |                3 |                               0 |
| 3rd      | `VJBVTKR` |         3 |                0 |                               0 |
| 3rd      | `8X3DQNB` |         3 |                0 |                               0 |

For [east Broadway](#further-checks), also test the eleven centre lines from
the first archived optical profile. Invert the recorded site-to-pixel affine
map on that source’s own endpoints and use a 0.30 m half-width. Ten interiors
had repeated samples, positions 7 and 8 had both inside bands, and none had
all four. The earlier tapered-end question survives the longer sampling.
Keep the [northwest Howard terminal](#northwest-howard-at-6th) open too.
The missing samples cannot tell us where a stripe stops.

### Repeating the placement and stripe checks

For each recording below, the first data packet was 54,670 ns after the
VRLOG start. Use half-open packet windows, Pandar40P ranges strictly between
2 and 62 m, and [the firing corrections](bryant-lanes-and-frontage-review.md#repeating-the-range-check).
Use site east, north and up in metres. For the 1 m ground file, `x0` and `y0`
already locate the centre of the first cell. Interpolate bilinearly at
`(east − x0, north − y0)`. An exploratory pass applied a second half-cell
offset. I repeated the extraction from packets with the centre convention
in Gerardus `8ba93b3a3425533f5a6383706bbee8ad6f7ccedd`. All figures here
use that second pass.

| Site     | Capture reference                      | VRLOG start (Unix ns) | Rotations | Public frames |
| -------- | -------------------------------------- | --------------------: | --------: | ------------: |
| Columbus | `6451411d-81c3-47f3-a5ff-5ce37b3ab768` |   1788380436986210330 |    20,330 |        10,165 |
| Howard   | `34360ea1-e35c-4afb-8133-8b30439943aa` |   1788475843642189330 |    12,015 |         6,008 |
| 3rd      | `4341672c-e07f-496c-9688-9be2d46b89a5` |   1788474041034128330 |    12,016 |         6,008 |

The archived replays name `42c8b39d909e4b077aa355e3cc7a8fae1df77f18`.
The public headers name `8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16`.
The source clocks and stride agree. Those checks alone cannot establish
identical tracker output. The SHA-256 digests below identify the frozen
inputs. The local header digest covers the bytes of `header.json`.

| Input                     | Columbus                                                           | Howard                                                             | 3rd                                                                |
| ------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Original PCAPNG           | `aa69875be4dd45094d79c371ca25e434b3a4d8bec0966c116931720cc1653b66` | `ab3c24890bc5f0cdd75ec9cfdb12fcc730acb41c8e38851aa41c50804d090bff` | `1c991d5b5c53f9cf8a9d5a737d5a08e9472ce1686b5558da8cef2ecbfe6a3c35` |
| Local header              | `a13603c6704f2d99950cb5eb6ec5294acd2fecbe52156bd1e1ba1992e281f3a2` | `d387ab6f86116a97e5569027dae7f68838daf27fa9ed5c8e237d51e13bd92c8c` | `898b2b87166fc9f9321fd1e61e057be568c18077fe674508abb68d6a1be28932` |
| Arrow bundle at review    | `d79910524e39b75f7ae2bb60a6682b17faa06a6285dee173585b922c7804432b` | `c665f9cd63f965700d2c6da7791b4122b39febeae8424b777f220cc59cb5172b` | `1307486da387b0a707ceb488318f6fc9183ca8d44f6bc3b05eb3f0402e27cdbc` |
| Ground                    | `36ca789d7d8284f19e1e5dde0c112346d2392bb41d648a60347a7e88582fcab4` | `487e74705dd4f6107ca67ddba960fbfa293e75fb9449afbddf13e0476974eb32` | `f8c5ce73700a582c4fb42f2a90b3d436726e1d46c602ae7fb4ed6a1500cd369b` |
| Proposals                 | `07553bb0f83b29c5ab6f48e71a5616250377faa4dafd8a793daf7ac03e23114e` | `e056c1ed577c0dc861abaebd671d9fb6d60b7765527c01fd7c062a41fd30b2b9` | `889cb37c9873cb8135c29acd827696f9cb35c404c163ff69e4a658b0bccb0f9f` |
| Public compressed vectors | `1523dbef6969fcfece857362832391a024ebf1098f7ea39fa6658eced6973ca7` | `c2f78d5541dc4f5eddc67c21ad3649a7ae133f855c7ca39a32c4238ba59c410d` | `fcced1266520c9f8cf4e9b112ec1143ffe30535acdd343af7c5c90b51c9c1f8c` |

The 25,273 class 2 aerial points at 3rd came from the retained response
`5520cd8870fbec1cb1432b63f717052669c1052503c2ffbcd462639f5d7d65c5`.
The east Broadway optical profile and affine archive had digests
`f8943a2db1f49c52e2d3ca5641779a6db3524c2a34c94d4d0426a0258fd9ea32`
and `74a36585c7bda2005007a3d5bca9395e658f417c3c4a31c84bf4228035ecf8a2`.
The first source uses zero transverse shift. Its individual edges can differ
from the three-source summary.

## Three placements and the buildings beside them

On 30 December 2026 I checked **California–Steiner, Polk–Jackson and
Van Ness–Sacramento**. Keep all three registrations as they stand. Changing
to the Arrow placement made little difference to the number of vehicle boxes
inside the mapped buildings. At Polk, the line from the sensor through a
box centre and the beams that measured points inside that box reached
different parts of the frontage. A review based on the centre alone would
have missed that distinction.

### What was open in Street Painter?

I used Velocity Visualiser on Hydra at main
`46f7f43db2e94a7a4fa39ebb265de7c15ed9027a`. I opened each VRLOG directly,
selected the accepted record in Align and checked the registered points with
the buildings visible and hidden. I hid the traffic and proposal layers to
inspect the ground. Street Painter showed zero marks at each site. The
direct replay had no database run binding. I left the lane proposals open.

| Survey              | Arrow registration               | Points in view | VV offsets   |                                                                                                                                     Public playback (s) | Lane proposals, high / medium |
| ------------------- | -------------------------------- | -------------: | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------: | ----------------------------: |
| California–Steiner  | `gms:01M9E0B4NY2YT39D6DM2T8ZZY3` |         54,049 | 12:15, 12:34 |    [713.907912](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=713.907912#evidence) |                        1 / 12 |
| Polk–Jackson        | `gms:01M9DYG129VWF6GDPQEZ92VP7X` |         49,436 | 3:26–3:27    |          [167.899232](https://velocity.report/surveys/polk-jackson/?debug=true&replay-source=published&replay-paused=1&replay-time=167.899232#evidence) |                         0 / 9 |
| Van Ness–Sacramento | `gms:01M67AYXF4S3S8196GWNNHZKP9` |         56,826 | 14:01, 18:32 | [1112.612209](https://velocity.report/surveys/van-ness-sacramento/?debug=true&replay-source=published&replay-paused=1&replay-time=1112.612209#evidence) |                         0 / 4 |

The public viewer loaded Google 3D in aerial and overhead views. I used
the imagery for context under the [visual and data boundaries](../../ui/google-3d-scenery.md#visual-and-data-boundaries).
I kept the replay times and retained no Google imagery. All three public
crossing arrays were empty. The live indexes and all 68 compressed chunks
matched the local exports byte for byte, covering 33,203 frames. A second
read of Arrow returned the same models, registrations, lane proposals,
street use, ground and fixed features. Only the response epoch changed
in the fixed feature collections. The public placements, headers and
compressed vectors also matched on rereading. There was no edit or export.

### Can the recordings distinguish the placements?

I used the [same continuous surfaces](#which-placement-fits-the-same-surfaces)
for the public and Arrow transforms, without fitting to paint or traffic.
Both comparisons use the current Arrow terrain. Pairs below give public
then Arrow values. The p95 is the 95th percentile of absolute height error.

| Survey     | Public registration              | Packet offsets (s) | Patches | Within 0.20 m |         p95 (m) |
| ---------- | -------------------------------- | ------------------ | ------: | ------------: | --------------: |
| California | `gms:01M9HB92B5DASFQ3HY2WND0QR5` | 327, 983           |     662 |     661 / 661 | 0.0807 / 0.0850 |
| Polk       | `gms:01M9HB2GCTYN2MW2FRFJ2DTG9P` | 363, 1091          |     320 |     310 / 311 | 0.1341 / 0.1349 |
| Van Ness   | `gms:01M8WF0QKMFDEW6BY639ZX3XTR` | 317, 951           |     781 |     781 / 781 | 0.0757 / 0.0879 |

At Polk the 101 patches at 15–25 m gave p95 of 0.2635 / 0.2716 m.
The more selective surface check leaves the [earlier ground failures](#californiasteiner-and-polkjackson-placement-differences)
open. At California, small height differences cannot distinguish the two
horizontal placements. At Van Ness, earlier Arrow record
`gms:01M67AQ562ZRRYRS87HX2K57E6` gave the same height results as the
accepted one. The public bundle, bundle at acceptance and current bundle
are all different. Check fixed kerbs on both sides of the median and an
independent façade across the street before choosing a registration.

### Where are the vehicle boxes relative to the buildings?

I compared the public transform and its exported footprints with the
accepted transform and current Arrow footprints. The second calculation
reprojects the same track samples. A future export still needs a check
of its own. Only car and bus labels occurred among the motor vehicle
classes tested. I excluded unclassified and generic dynamic objects.
No tested sample carried a synthetic flag. For the December exports I
separated predictions marked `coasted` from observations. The September
export lacks that distinction.

For each sample, transform `bx, by, z` and the heading `bh` into site
coordinates, normalise the horizontal heading and use the reported length
and width. Separately test the trail point at `x, y, z` without connecting
successive samples. Count a sample once if it intersects any footprint
inset by 0.50 m. Count track and building pairs separately. Allow 0.50 m
vertical tolerance between the ground-to-box-top interval at the box centre
and the footprint’s lowest vertex to its highest vertex plus building height.
This conservative check ruled out no overlaps. It cannot establish the
position of a ground-floor wall or opening.

| Site and support    | Samples | Box hits, public / Arrow | Track and building pairs | Trail point hits |
| ------------------- | ------: | -----------------------: | -----------------------: | ---------------: |
| California observed |  49,674 |            4,012 / 4,014 |                  33 / 33 |    3,526 / 3,526 |
| California coasted  |  16,617 |            1,197 / 1,197 |                  22 / 22 |        768 / 768 |
| Polk observed       |  34,815 |            2,116 / 2,116 |                  61 / 61 |    2,096 / 2,099 |
| Polk coasted        |   7,450 |            1,043 / 1,043 |                  52 / 52 |        963 / 966 |
| Van Ness unknown    |  50,445 |            1,109 / 1,108 |                  41 / 40 |    1,029 / 1,031 |

In table site order the public layers had 186, 163 and 95 usable footprints.
A further 25, 23 and 9 had unusable geometry or height. None of their
bounding rectangles intersected a tested box or trail point. Arrow supplied
397, 342 and 260 usable footprints. The 25 California predictions without
terrain height missed the footprints. Applying a 0.90 m minimum to box
dimensions added one public Van Ness hit and left the other totals unchanged.

### Which beams reached the frontage?

The table samples the largest public box-centre depths at selected
frontages. Depth is the shortest distance from the public box centre to
the outline, in metres. The building suffix follows `datasf:ynuv-fyni/201006.`.
For the last two columns, take the ray from the sensor through the box
centre under the Arrow pose. At its first outline intercept, examine a
0.25 m radius in plan. Use the independent packet windows below, excluding
starts within 30 s of the event on the recording clock. Keep beams crossing
the outline 0.35–2.50 m above ground. Count returns within 0.30 m of the
outline along the horizontal ray and those over 2 m beyond it. Use the
terrain height at the intercept even if the distant endpoint has none.

| Site and track   | Public seconds | Building  | Depth (m) | At edge |  Beyond |
| ---------------- | -------------: | --------- | --------: | ------: | ------: |
| California `1wv` |     713.907912 | `0105430` |     4.231 |       0 |   7,602 |
| California `351` |    1249.607307 | `0036821` |     3.990 |       0 |  23,386 |
| Polk `hi`        |     167.899232 | `0001357` |    13.641 |  14,851 |       0 |
| Polk `2nb`       |     985.902472 | `0048546` |     2.348 |     201 | 107,934 |
| Van Ness `46x`   |    1112.612209 | `0003227` |    11.090 |     169 |   4,573 |
| Van Ness `33p`   |     841.613881 | `0003227` |    11.000 |   2,059 |   3,257 |

For the first four cases, match the web frame number and timestamp within
1.1 µs in the exact native replay. Require a unique observed track with
position, box centre, length and width each within 0.0051 m of the rounded
web values. Select foreground points in the native XY rectangle and at
least 0.50 m inside the Arrow outline. Follow `return_refs` and `packet_keys`
back to the original UDP payloads. Recomputing the 1,322 positions over
12 frames agreed within 0.1 mm. This confirms the origin of the points.
A point inside the rectangle may belong to another object.

| Track | Native ID suffix | Peak frame | Points at peak | Points in three nearest observed frames | Repeated directions past edge |
| ----- | ---------------- | ---------: | -------------: | --------------------------------------: | ----------------------------: |
| `1wv` | `2f49`           |      75190 |            195 |                                     588 |                           195 |
| `351` | `c5cc`           |      80547 |             98 |                                     280 |                            98 |
| `hi`  | `f7fe`           |      16629 |             47 |                                     270 |                            47 |
| `2nb` | `c662`           |      24802 |             42 |                                     184 |                            42 |

For each peak return, test its own laser and azimuth in the independent
windows. Require a non-zero return over 2 m beyond the first outline
intercept in at least three windows in each half. Tolerances of 0.055°
and 0.11° gave the same counts. These directions can overlap. This test
uses the raw range, without requiring a terrain value at the endpoint.

**Polk shows why the two tests matter.** For `hi` the centre ray reaches
the edge at (33.73, −22.06) in site metres. The 47 actual beams reach
it about a metre away. Within 0.26 m of (33.8904, −23.0986), the same
height and range test as the frontage table found 8,313 returns at the
edge and 9,171 beyond. Of the latter, 8,722 lacked an interpolable ground
height at the far endpoint. Requiring a far return between 0.75 m below
and 5 m above terrain left only four of the 47 repeated directions.
All 47 passed the range check alone. A missing height can conceal a
measured range. It cannot tell us whether the path was direct or reflected.

Check the low frontage and openings at those two Polk locations. At
California and the second Polk frontage, many beams reached beyond the
outline. Check for projecting roofs or open access before treating a
footprint as a solid wall. At Van Ness the two strips differ on the same
building. Recover the exact public replay to check observation support
there. None of these comparisons establishes that a car went through a wall.

### Could the Polk boxes be reflections?

**Check the two low frontages before moving the sensor.** At Polk–Jackson
two apparent cars line up with one bus when their measured centres are
reflected across opposite building outlines. The match depends on the
time of the bus pass. A mapped roof edge is only a proxy for a reflecting
surface. The test cannot tell whether there is glass there, whether the
laser took a direct path or how many vehicles passed.

I checked the [published scene at 15:48](https://velocity.report/surveys/polk-jackson/?debug=true&replay-source=published&replay-paused=1&replay-time=948.501735#evidence)
on 31 December 2026. In VelocityVisualiser, frames **9910–9914** of
14,598 show `825f car`, `2bfa bus` and `c662 car` together. They are
source frames 24426–24430, or 948.301543–948.701968 s in the web scene.
The run starts 39.998984030 s before web playback. The inspector narrows
the view enough to hide one of the labels. Close it for the three-way
comparison.

| Web ID | Native suffix | Where VV places it | Observed overlaps tested | Reflected means inside the named road box |
| ------ | ------------- | ------------------ | -----------------------: | ----------------------------------------: |
| `2mw`  | `825f`        | West               |                       55 |                               55 in `2lj` |
| `2nb`  | `c662`        | East               |                      355 |                              355 in `2lj` |
| `hi`   | `f7fe`        | West               |                       16 |                                14 in `dw` |
| `157`  | `55a0`        | West               |                       54 |                               54 in `122` |

The bus `2lj` (`2bfa`) measures 12.36–12.48 m long across those five
frames. The two other groups have distinct assigned points. Their
counts change from 106 to 26 on the west and from 441 to 451 on the
east. Both reflected means fall inside the bus box in each frame.
At the [west peak](https://velocity.report/surveys/polk-jackson/?debug=true&replay-source=published&replay-paused=1&replay-time=167.899232#evidence)
the 47 assigned points of `hi` give a reflected mean inside `dw`
(`7b85`). Two of the 16 observations lack an observed `dw` box.
At the [east peak](https://velocity.report/surveys/polk-jackson/?debug=true&replay-source=published&replay-paused=1&replay-time=985.902472#evidence)
only 19 points belong to `2nb`. The earlier rectangle test counted 42.

#### Which measurements lie behind the outlines?

Use the [three-site inputs](#inputs-for-the-three-comparisons), accepted
Polk decision `gms:01M9DYG129VWF6GDPQEZ92VP7X` and the
[reported box dimensions](#where-are-the-vehicle-boxes-relative-to-the-buildings).
I matched the public index and 24 compressed chunks byte for byte against
`ef4bc1cbef9fa5e56b3f5da3f2bc4979f6bb64b0`. Of 34,815 observed car and
bus boxes, 2,116 from 47 tracks meet the 0.50 m interior test. Exclude
the 7,450 coasted boxes. Keep one observation when it meets two outlines.
All 2,116 selected boxes have the car label.

I used the [sidecar join](#how-to-repeat-the-measurement-check) and
[packet and L4 method](#how-to-reproduce-the-assigned-clusters) with
the same parser and configuration as California. The Polk
`filter_record.ndjson.gz` SHA-256 is
`041fba89f6b264199c007ac1dffed3d8e1771b8e76b7e27c5b7edda62ecd67c8`.
The 2,065 frames required 372,264 distinct keys from 2,620,440 packets.
All 13,539,727 foreground returns agreed at float32 precision and in
intensity. The height band left 13,303,192 points. Of the 2,065 frames,
541 exceeded the 8,000-point limit. All assigned cluster IDs and unique
mean positions matched.

Count an assigned point once if it reaches 0.50 m inside any outline
flagged for that observation. Use the original polygon boundary. All
such points fall inside the mapped height bounds. West uses `0001357`,
east uses `0048546` and its adjoining outlines. Other covers `194`
and `3ur` at `0002707` and `0003192`. The [building prefix](#which-beams-reached-the-frontage)
is common to all six footprints.

| Group | Observations | Assigned points | Deep points | Observations with deep points | Deep points repeated within 0.15 m |
| ----- | -----------: | --------------: | ----------: | ----------------------------: | ---------------------------------: |
| West  |          290 |          85,630 |      84,977 |                           285 |                                525 |
| East  |        1,822 |         609,494 |     559,016 |                         1,822 |                            117,717 |
| Other |            4 |             346 |         136 |                             2 |                                  9 |
| Total |        2,116 |         695,470 |     644,129 |                         2,109 |                            118,251 |

[The last eight Polk frames](survey-end-motion.md#did-the-scanner-move-at-polk-and-jackson)
include both observations of `3ur`. Allowing for scanner movement
raises the count of its 136 deep points repeated within 0.15 m from
nine to 126. Check the earlier bus passes separately.

Five observations of `15v` and both of `194` have no deep assigned
point. Holding those 2,116 observations and outlines fixed, switching to
the published transform changes 6,190 point decisions. It changes none
of the 2,109 positive observation decisions or the seven negatives.

For recurrence, look for a neighbour in 3D in at least three windows in
each half of the capture, using 73 quarter-second windows in total. Exclude window
starts within 30 s of each tested frame. Use the same 2–62 m range
limits without a terrain mask. At 0.10 and 0.25 m the totals are 18,936
and 278,180. None of the 5,013 deep points of `hi` recur even at 0.25 m.
Passing through the same part of an outline repeatedly does not require
the final ranges to repeat. A stationary vehicle can also give repeated
ranges.

#### Does the match depend on the traffic at the time?

For each west or east cluster, take the mean of **all** assigned points
in site metres. Intersect the horizontal ray from the sensor through
that mean with the exterior of `0001357` or `0048546` respectively.
Take the first segment reached. Keep the mean only if the ray reaches
the mean beyond the segment and at least 0.50 m past its supporting line,
measured perpendicular to the line. This leaves 281 west and 1,822
east observations. Reflect the mean across that line in plan. No
vehicle or paint positions enter the choice of line.

Count a match when the reflected point falls in a different observed
car or bus box. Exclude the original track and all boxes flagged in
the 2,116 observations. Use the same rounded public dimensions and
Arrow transform as for the original screen. Count each reflected point
once even if there are several matches. Keep the source frame numbers
at least 300 from both ends of the observed car and bus range
(14950–29098) in every column. A frame with no counterpart scores zero.

| Side | Eligible | 300 frames earlier | 100 earlier | Same frame | 100 later | 300 later |
| ---- | -------: | -----------------: | ----------: | ---------: | --------: | --------: |
| West |      281 |                  1 |           0 |        263 |       112 |        59 |
| East |    1,722 |                122 |         644 |      1,190 |       684 |       171 |

The long stops make nearby frames correlated. These counts cannot
estimate classification precision. Across all 1,822 eastern observations
1,276 fall inside a same-frame counterpart. Even allowing 0.50 m
outside the box only matches 59 of 225 observations of `2fa`.
Keep that exception open.

Use the web views for context. I checked these three times from overhead
and obliquely with Google tiles enabled. Street Painter on `ef4bc1cbe`
reopened the seven-stripe crossing on the accepted pose. Arrow returned
feature `gms:01MB5PSNBR282V5BADR6V845A2` at revision
`gms:01MB5PSNC2M74GZBWFSS2Y6NFK`. The public vectors lack that mark. The
Arrow street layer lacks all four public lanes. Keep the existing public vectors. Inspect the west frontage near
(34.12, −24.57) and the east near (55.04, −28.38) in site metres. These
are median ray intercepts for `hi` and `2nb`. Measure the low face, openings
and any setback from the roof edge. Do not suppress either track or use
this comparison to move the placement.

### Do the two station footprints contain solid walls?

Most of California's apparent incursions fall at two petrol stations.
**Keep all 4,014 observations in the review.** At 3,521 of the 3,522
measured centres at least 0.50 m inside a footprint, repeated low beams
went more than 2 m beyond its near edge. That is evidence against treating
the whole outline as a wall. A post, pump, vehicle or reflected path can
still affect an individual measurement.

The parcel keys come from the Arrow footprints. The
[2013 Planning packet, page 1](https://commissions.sfplanning.org/cpcpackets/2012.0759D.pdf#page=1)
places a Chevron station on block 0634 including lot 004, northwest of
the junction. For the southwest corner the
[Planning motion](https://commissions.sfplanning.org/cpcpackets/2013.1407C.pdf#page=22)
identifies lots 001 and 002 on block 0655. The
[existing site plan](https://commissions.sfplanning.org/cpcpackets/2013.1407C.pdf#page=144)
shows a fuel canopy and the
[proposal](https://commissions.sfplanning.org/cpcpackets/2013.1407C.pdf#page=141)
would replace it. These are historical use records. They cannot locate
supports in December 2026. I used no drawing or image coordinates.

| Footprint | Parcel       | Box hits | Measured centres ≥0.50 m inside | Beyond in both halves | Beyond with no near return | Both near and beyond repeatedly |
| --------- | ------------ | -------: | ------------------------------: | --------------------: | -------------------------: | ------------------------------: |
| `0105430` | `SF0634004`  |    2,808 |                           2,554 |                 2,553 |                      2,552 |                               1 |
| `0036821` | `SF0655001`  |    1,148 |                             968 |                   968 |                        820 |                              34 |
| `0014941` | `SF0655002`  |       55 |                               0 |                     — |                          — |                               — |
| `0018009` | `SF0635010A` |        3 |                               0 |                     — |                          — |                               — |

The two station outlines account for 3,956 box hits. The public transform
has two fewer hits on `0105430` and the same hits elsewhere. Three
northwest IDs (`1zb`, `23j`, `2cn`) account for 2,347 hits. Each has
median length 3.71 m, width 0.39 m and height 1.28 m. Median speeds
are 0.02, 0.01 and 0.02 m/s. A 0.60 m square centred on site (24.65,
−18.25) has returns in only 14 of the 65 windows, between 750 and
1,030 s from the first packet. The persistence of a narrow shape during
that interval cannot establish a permanent obstruction or one vehicle.

At the other two outlines even the nearest measured centres stay 1.98 m
and 1.44 m outside. The nearest trail samples stay 2.04 m and 1.50 m
outside respectively. The boxes still reach the inset. Check `fi` at
154.502072–159.601816 s (52 observations), `gf` twice and `186` once at
`0014941`. At `0018009` the single `1ts` bus box is 12.47 × 9.41 m.
The two `37w` samples at 1,270.407621 and 1,270.507598 s are inside the
[recording end under review](survey-end-motion.md#did-the-scanner-move-at-californiasteiner).
Do not move either building or trim the track to fix an oversized box.

#### Which observations still need a closer look?

Open the public recording at the stated second. The Visualiser frame
number is one-based and includes background entries and the initial
40.002983 s omitted from the web. I selected the native tracks at the
first three frames and confirmed the bus label in the fourth frame.
The inspector shows current speed and maximum separately.

| Web track |                                                                                                                                        Public second | VV frame | Native ID suffix | Observation                                                                                                     |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------: | -------: | ---------------- | --------------------------------------------------------------------------------------------------------------- |
| `1ua`     |                                                                                                                                           697.107237 |    7,396 | `1185`           | Northwest. Repeated returns both near and beyond the edge.                                                      |
| `1ua`     | [697.207262](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=697.207262#evidence) |    7,397 | `1185`           | Only centre missing repeated evidence beyond. Same ID, 1.7 m/s current, 2.3 m/s maximum.                        |
| `w6`      |                                                                                                                                           314.403532 |    3,557 | `9e86`           | Southwest. First of 14 mixed observations ending at 315.703871 s. VV shows 0.9 m/s current and 4.8 m/s maximum. |
| `1ts`     |                                                                                                                                           732.904504 |    7,755 | `9d12`           | Bus label on the frame. Dimensions from the matched export.                                                     |

The other 20 mixed southwest observations are `ib` (7), `353` (5),
`176` (4), `1qj` (3) and `zf` (1). Check the assigned members and
low obstacles along those paths before classifying the conflicts.
A further 114 southwest observations have some near evidence below
the repeat threshold. Keep them distinct from the 820 with none.

#### How to repeat the measurement check

Use the [California inputs](#inputs-for-the-three-comparisons) and
the [inset test](#where-are-the-vehicle-boxes-relative-to-the-buildings)
at the accepted pose. Match native frame number and integer microseconds
from the published start. Remove deleted IDs and require the same row
count, consistent ID mapping in both directions and agreement on XY,
velocity components and speed within 0.005001 of each web value.
Join the tracker sidecar by exact frame timestamp and full native ID.
Require a confirmed observed update with measurement time, zero misses
and no refused update. All 4,014 rows on 32 IDs in 3,708 frames passed.
All measurements used `cluster_mean_v1`. None had its assigned cluster
in the frame's unassociated cluster list. The sidecar supplies measured
XY only. This test does not recover individual assigned returns.

Project measured XY at the recorded web track Z. The table uses this
estimate. Varying site height from −0.75 to 5 m above the local ground
at that estimate changes horizontal position by at most 0.340 m.
Bounding by the horizontal length of the sensor Z axis times the largest
height change divided by its vertical component leaves 3,496 centres
definitely inside the inset and 471 short of it under that assumption.
The other 47 depend on height.

For each nominal deep centre, take the first plan intersection on the
ray from the sensor. Compare the first boundary intersections of actual
beams within 0.25 m of it. Interpolate beam height at the edge and keep
0.35–2.50 m above local terrain. Count endpoints within 0.30 m along
the ray as near and over 2 m past as beyond. Require at least three
distinct quarter-second windows in each of the first 32 and last 33
windows for each repeat test. Several samples can share the same beams.
The test measures visibility through a neighbourhood over time, without
assigning those beams to the vehicle.

SHA-256 fingerprints for this comparison at
`1a52bd9b2068e0d61ca15754ce375e2c91c767c5` are as follows.

| Input                                                                                                                                | SHA-256                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Filter record, compressed                                                                                                            | `78462bc26b0dbeb4790c160d94f90de90f9c7cec5037522de52c339363d0e3b4` |
| 22 public chunks in order, compressed                                                                                                | `4ad676f3e3f6fc2e50005ceb7b27c3dc62f941b378a1de57f0b5a41873c9b17f` |
| 9,502,566 sampled returns in order, little-endian float32 east, north, relative height, intensity, one-based laser and window second | `ea21b117e8df8ab5c54fe3370ec7c2a4f48aaf615bf9dbc45b5b0e7a0f3c7920` |

### Which points reached the stations?

**Keep both station frontages under review.** I recovered the cluster
members for all 4,014 observed box hits at California–Steiner on 30 December 2026.
At the two stations, 3,753 observations contain a member at least
0.50 m inside the mapped outline. At the neighbouring buildings, just two
do. Both fall after the [scanner began to move](survey-end-motion.md#did-the-scanner-move-at-californiasteiner).
Changing the placement to clear the bus would move the whole street to
correct a box error.

The unit is one observed track in one frame against one footprint. Members
are the points in its reproduced measurement cluster. Each deep member is
at least 0.50 m inside the outline in plan. All members lie within the
building height interval expanded by 0.50 m at either end. A low member
is deep and 0.35–2.50 m above interpolated local ground.

| Footprint           | Box hits | Members |    Deep |     Low | Observations with a deep member | With ≥5 low members | Greatest depth (m) |
| ------------------- | -------: | ------: | ------: | ------: | ------------------------------: | ------------------: | -----------------: |
| Northwest `0105430` |    2,808 | 238,429 | 179,159 | 112,617 |                           2,640 |               2,590 |              4.243 |
| Southwest `0036821` |    1,148 | 289,342 | 244,360 | 228,407 |                           1,113 |               1,097 |              3.992 |
| `0014941`           |       55 |   2,401 |       0 |       0 |                               0 |                   0 |              0.013 |
| `0018009`           |        3 |   1,688 |      20 |      17 |                               2 |                   2 |              0.777 |
| Total               |    4,014 | 531,860 | 423,539 | 341,041 |                           3,755 |               3,689 |                    |

The two observations at `0018009` with at least five low members both
belong to `37w`. They contain ten and seven low members at source frames
80755 and 80756 (VV frames 13,148 and 13,149). Excluding frames from 80749
removes both observations and three of `395`. This leaves 341,009 low
members and 3,685 observations with at least five. The earlier limit at
80711 gives the same result for these hits.
Of the 4,009 remaining observations, 3,750 have deep members. Even setting
aside the three narrow northwest tracks leaves 1,403 of 1,662 with deep
members. The 55 hits at `0014941` include one point just 13 mm inside the
outline. Keep that distinction when checking the edge.

#### Where do the measured beams cross the outline?

For each deep member, follow the straight line from the sensor to the
return. Find its first intersection with the footprint boundary in plan
and interpolate the beam height there. Count a beam as passing the edge
when it crosses 0.35–2.50 m above local ground and continues over 2 m
horizontally. The low member test uses height at the endpoint instead.
Neither test identifies the object which returned the beam.

| Track | VV frame | Footprint | Members | Deep | Low | Passing the edge |
| ----- | -------: | --------- | ------: | ---: | --: | ---------------: |
| `fi`  |    1,953 | `0014941` |      49 |    0 |   0 |                0 |
| `gt`  |    1,953 | `0036821` |     282 |  272 | 234 |              272 |
| `w6`  |    3,557 | `0036821` |     368 |  199 | 165 |              199 |
| `1ua` |    7,396 | `0105430` |     414 |  162 | 140 |              134 |
| `1ua` |    7,397 | `0105430` |     414 |  178 | 154 |              149 |
| `1zb` |    7,755 | `0105430` |      60 |   60 |  34 |               34 |
| `1ts` |    7,755 | `0018009` |   1,330 |    0 |   0 |                0 |

At [154.502072 s](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=154.502072#evidence)
the two clusters illustrate why the join needs the ID as well as the time.
At [732.904504 s](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=732.904504#evidence)
the public oblique view shows the broad green box. The nearest bus member
is 6.263 m outside `0018009`. The site east and north spans of the returns
are 2.60 and 12.07 m. Check how the tracker carried the 9.41 m box width
into that frame.

The earlier [centre-ray test](#how-to-repeat-the-measurement-check)
lacked repeated evidence beyond the edge for `1ua` at 7,397. Its own
beams pass the edge in that frame. The two measurements sample different
directions and times. In all, 111,847 beams passed the northwest edge
and 239,056 the southwest. The paths argue against treating
each outline as a continuous wall. An opening, a projecting roof or a
reflection could explain them. Check the low supports and pump positions
against the actual paths before clearing either frontage.

#### Does the narrow northwest shape persist?

Compare all 140,258 members of `1zb`, `23j` and `2cn` with each of the
[65 quarter-second windows](#inputs-for-the-three-comparisons). Measure
nearest distance in east, north and height above terrain. At 0.20 m,
14 windows from 750 through 1,030 s match 80.3–96.7% of the pooled
members per window. The exception within that interval is 870 s. It and
the other 50 windows match under 0.07% each. At 0.10 m the same 14 windows
match 78.5–96.2%. The same surface can contribute many members.

As a separate check, omit windows whose start is within 30.25 s of each
member's observation. Require a match in at least three windows in each
half. Of the trio's 78,998 low members, one passes at 0.20 m and none at
0.10 m. Across the whole southwest footprint the counts are 41,643 and
18,424 of 228,407. Check the southwest returns for fixed surfaces mixed
into clusters. The northwest shape recurs over a limited interval. The
gap at 870 s could be occlusion. These counts cannot establish permanence,
a single vehicle identity or a clear route under either canopy.

#### How to reproduce the assigned clusters

Use the [frozen California inputs](#inputs-for-the-three-comparisons),
[sidecar join and sample hashes](#how-to-repeat-the-measurement-check)
and Arrow decision `gms:01M9E0B4NY2YT39D6DM2T8ZZY3`. I checked all 22 live
compressed chunks in order against `59e93fb1b044deac1d29115c77566eb8e0486dfe`.
Their combined hash matches the earlier comparison. The public vectors
still contain six scoped lanes and no crossing. Arrow returned the
[saved south crossing](#what-do-the-californiasteiner-drives-add) at
revision `gms:01MB4N7KT6ZS054P4SY05MS0GG`. The native inspector confirmed
the [track IDs](#which-observations-still-need-a-closer-look) on paused
playback. The member counts come from packet analysis.

1. Read the 3,708 selected native frames in index order. Match their
   667,708 distinct packet keys uniquely among 2,360,160 data packets.
   With the embedded Pandar40P calibration, use the recorded foreground
   order and return index `400 × packet + 40 × block + channel − 1` with
   one-based channels. Parse the original payloads. Transform into the
   sensor frame and retain double precision. All 11,554,326 foreground
   points agreed with stored XYZ at float32 precision and intensity exactly.
2. Use the producing build's parser, frame and L4 code. Those packages
   were unchanged at `8f6f93403a8d814b4f22293c317475f071e6d0b4`, used for
   the read-only comparison. The archived `execution_config.json` SHA-256
   is `93dc36f0f8683a0fefbde347fdd3899565e6572c6899df7165b82219fc2cf88c`.
   Preserve source ordinals and apply the −2.8 to +1.5 m height band.
   Run `dbscan_xy_v1` with 1 m radius, minimum eight points, mean centre,
   diameter 0.05–20 m and maximum aspect ratio 60. Keep members. Preserve
   the deterministic 8,000-point limit, exceeded in 234 frames.
3. Require the recorded cluster ID and a unique XY mean matching the
   sidecar at float32 precision. All 4,014 matched. No two reproduced
   members shared a frame and source ordinal. The VRLOG does not store
   these assignments as point masks.
4. Transform each member to site metres. Use signed distance to the
   original polygon boundary. Two member tests differ from intersecting
   the tessellated negative buffer in Shapely 2.1.2. Keep the original
   box sample fixed when testing the published matrix against the same
   Arrow footprints. The largest horizontal shift is 13.72 mm. Of the
   531,860 member tests, 67 change sides of the threshold. Only two
   observations change whether they have any deep member, both northwest.

Keep the accepted placement, public tracks and lane proposals unchanged.
The checks isolate one box conflict and narrow the physical review to the
station structures and the recording end. They do not qualify new paint.

#### Which field belongs to this recording?

At full speed the native window stopped responding. The local server
reported 38 of 51 frames rejected in one five-second interval. I paused
the replay and stepped through frames 7,754–7,757. The inspector showed
bus `9d12` at widths 9.2, 9.4, 9.4 and 9.4 m. At 7,755 it showed
2.1 m/s current and 6.4 m/s maximum. The nearby car label `77f3`
measured 3.7 × 0.4 × 1.3 m with speeds 0.0 and 0.9 m/s. The inspector
reports tracker estimates. A class label cannot identify the narrow shape.

Opening a VRLOG by path leaves the saved pose in comparison mode on an
empty server. To check the binding, I used an isolated database with an
exact copy of the original run, its 3,951 track rows, clip, site, run
configuration and parameter set. Row comparisons, foreign keys and the
SQLite integrity check passed. The run's recording path resolved to the
[fingerprinted replay](#inputs-for-the-three-comparisons).

1. In Runs, select `replay-e7a77071-2280-4f60-b0db-7592def22707-81ec1d0b`
   (21:51). Pause and refresh Records under Align. Select decision
   `M2T8ZZY3` for capture `e7a77071`. At frame 91, Street Painter showed
   **Pose accepted** and **Run open**. The south mark
   `gms:01MB4N7KSR9MANBFF9E8C88AE6` showed four vertices and seven stripes
   0.67 m wide in the overhead view.
2. Wait for the whole recording. The sole lane field request with
   `part=all&progress=1` returned HTTP 200 in 50.784 s. **The site** showed
   one capture, 750 tracks and 46,804 cells. **This recording** showed
   758 tracks and 47,829 cells at the five-track floor, with 39,005
   vehicle, 532 cycle and 8,292 pedestrian cells. I checked Centres and
   Extents. Keep the two sources separate.
3. Leave the 13 site proposals open. The one high eastbound proposal
   on California has 80 tracks, 0.25 m spread, 0.992 agreement and a
   0.06 m difference between halves. The other twelve are medium.
   Neither the grade nor a whole-run field rules out contamination by
   the moving scanner. Check the passage windows against the six
   published paths before approving any change.

The native build was `a2d4594436a196a639a09d1918988520a3df2df1`.
The Visualiser and protobuf sources matched main at
`59e93fb1b044deac1d29115c77566eb8e0486dfe`. The isolated server was
`2568f8ac67227d41d468ef09fc135a04a7fa769b`. No field was sent to Arrow.

### Which stripe ends still need evidence?

I compared the [February 2025 NOAA images](#sources-and-review-method)
with the retained 3DEP proposals and repeated the [stripe-end test](#where-did-the-beams-reach-the-proposed-stripe-ends).
The last column requires intensity at least 80 in both inside bands with
the same repeat rule. Counts held at 0.15 and 0.20 m above or below ground.
Fragments and nearby markings can contribute several groups per approach.

| Survey     | Windows | Groups | Proposed stripe positions | Both inside ends | All four bands | Both inside ends bright |
| ---------- | ------: | -----: | ------------------------: | ---------------: | -------------: | ----------------------: |
| California |      65 |      8 |                        37 |                2 |              1 |                       0 |
| Polk       |      73 |      4 |                        32 |                3 |              1 |                       2 |
| Van Ness   |      63 |      6 |                        41 |                3 |              2 |                       2 |

Only eight of 110 proposed positions had repeated samples at both inside
ends. Four had samples on both sides of both ends. Four had bright returns
at both inside ends. These sets differ. Bright returns alone cannot locate
a boundary between paint and bare road.

- **California.** All four groups are visible in parts. Preserve the [seven
  measured north centres and the change in spacing](#californiasteiner-paint-dates-and-endpoints).
  Establish both ends against the later markings before fitting the bars.
- **Polk.** Check the east, north and south limits against independently
  placed kerbs. Shadow and vehicles obscure the west ends. Resolve the
  local ground disagreement before drawing.
- **Van Ness.** Check east and west ends separately. Keep the north and
  south spans divided at the islands. Measure both road edges and each
  island terminal before drawing across either carriageway.

### Inputs for the three comparisons

Use site east, north and up in metres, the [Pandar40P corrections and
ground convention](#repeating-the-placement-and-stripe-checks) and half-open
0.25 s packet windows. The offsets above start at the first data packet.
For the stripe and frontage checks, start at 10 s and advance by 20 s
while below the whole recording duration in seconds minus three. Use
slant ranges strictly between 2 and 62 m for those checks. The repeat
test of individual laser directions also checked all non-zero ranges.
The packet timestamps use nanoseconds for the December clips and
microseconds for the September capture. Public playback starts at
VRLOG start plus the web offset, both given in nanoseconds.

| Survey     | Capture reference                      | VRLOG start (Unix ns) | First packet offset (ns) | Web offset (ns) | Public frames |
| ---------- | -------------------------------------- | --------------------: | -----------------------: | --------------: | ------------: |
| California | `e7a77071-2280-4f60-b0db-7592def22707` |   1796695313422180330 |                  4053670 |     40002983000 |        12,711 |
| Polk       | `33ff2804-3436-420f-9289-d044ad1db565` |   1796691806914261300 |                 99455700 |     39998984030 |        14,149 |
| Van Ness   | `38878690-6e7d-4ef5-978f-0360c8a648b9` |   1788384434678856330 |                    54670 |               0 |         6,343 |

California and Polk used the 7 December recordings. Their native and
public builds were `45b4390bf2a20c8e0802803e5beba6d3a43efaca`. Each
public export skipped 400 rotations. The native replay fingerprints
match the public headers. The 2 September Van Ness capture had the same
start and twice the frame count of the stride-two public export. The
native build was `42c8b39d909e4b077aa355e3cc7a8fae1df77f18` and the
public build was `8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16`. The native
fingerprint `f8397891c020b111f3e3e4884c95aa1fd172b0f177f87a048efe135d9a8d54d5`
differs. I used that replay only to inspect the site.

The SHA-256 replay fingerprint covers `header.json` followed by `index.bin`.
The chunk hash covers the gzip bytes in index order. Gerardus
`8ba93b3a3425` supplied the current bundles. California and Polk use the
same bundle for both poses. At Van Ness the public bundle was
`3021fb3fbdffd93a7b5f941d134f79c16ffb39308ed4b4f2b8ba4da8a569959e`
and the accepted decision names
`475bdfc267f1701357b35135b75ded4ad044b21d309983de65985587ded36fef`.

| SHA-256                   | California                                                         | Polk                                                               | Van Ness                                                           |
| ------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| PCAPNG                    | `b02e1f4ad6ca83c3672275c020e920aeacf00a6a7f86aeebff0cc7ac363cf6b5` | `ac0160d5ea35c3c9b95f3f2a078dfd58ccbafd804962720d16718e8458f78558` | `771d456b6f1eb9fc06190cdfb7eca58de1ad5165f9cc79f09403c54b8a6008a7` |
| Public replay source      | `134af2e0d6f2e2c1e16ee55bba72c1477db3a42b24b1a4a3db7fa5c134953337` | `504d5bf68987a9419cce47d74523cd0721f7b054ec5032f352f7f027769a86c4` | `6384e96b7cecb7d6e1efc8631c95bf1978b2386849ed11831bf1e23878ccdab2` |
| Current Arrow bundle      | `5d21da2bd9c994e6a1f7ea5914002f16d24137af97ed79e48c306b5258200e37` | `330551a3bc510c00b206c7b6a069f43be37b07cd62aacb9f7d461992735b8bb9` | `9df36b8037aa446fe193c20674940c687d7989a5b0154211d5cfdfe266e9b511` |
| Ground                    | `2eeab62923672a1d8225a73fe7f5c4184816230c3ff3800ebf7b6d801af2bd56` | `aa6b2d0fe597763db64fbdc6b36e43c21aae14e0c67d5d0b508cdcaa30a0fbfa` | `6cda370f3f7c7c952685077e47d841617eb3ee720f07d386f798d9a93ef4dbf4` |
| Archived proposals        | `6e22258ab35dc6569bacabe85f6b543f0151f89720450b2015c427207dbdc0cb` | `ff740f973cf9b6dd252a2f7f0afe756ef746c46d426209edd853e553f6b9cc3b` | `39bd34fc4600fa21d0b14993bc38531a89bcd6b551a1b30148bb32d952047bf8` |
| Public compressed vectors | `8c80b9af26b7c9a7d805f9880436273e726217fec88631989dd4f20ddcb4269b` | `63ebb72014f14390ac1def774950de3800cb4e1ab626b67fa8737e309eaf5b5a` | `aa1b4ec5cd32ba87306456387da8e7ead24f465751f9da6546b0a487dc235f50` |
| Public frame chunks       | `4ad676f3e3f6fc2e50005ceb7b27c3dc62f941b378a1de57f0b5a41873c9b17f` | `c565322ddc0b4d3948dcdf6e009306608271fa7fa041bdb5dbfd4480f5eae40f` | `5b4793b760c464b652452d4e468e163d4e750df05402afead158b354e093d1bb` |

## Reopening the Fulton and Pierce scan runs

On 1 January 2027 I reopened the original short runs in VelocityVisualiser built at
`9eb392c2a863db883b29813e09d9eacb55c7e727`, connected to Arrow-worker. These runs
are separate from the longer archived replays below. Their run metadata and track rows
were copied from the original database into an isolated review database. All source
track rows matched: 336 for Fulton and 107 for Pierce. Only the local VRLOG path
changed in each copied run row. The databases passed SQLite's quick and foreign-key
checks. The recorded source remains unchanged.

| Site              | Run                                    | Arrow decision                   | Scan reference  | Replay state                |
| ----------------- | -------------------------------------- | -------------------------------- | --------------- | --------------------------- |
| Fulton–Divisadero | `a8e10ca8-51a2-4d80-9c51-3f974e84466e` | `gms:01M64SA0EFBKQK6ZB9Q5B8C0HS` | Run `#f141-240` | Frame 39 of 905, zero-based |
| Pierce–Haight     | `e305c080-21b5-40d0-bcea-eb944112ca21` | `gms:01M64QWTNPJC43T8PTB8HJ4XZJ` | Run `#f1-100`   | Frame 38 of 905, zero-based |

Each scan reference identifies the frames accumulated for that scan. Visualiser drew
the saved pose for comparison; it did not show an accepted decision for the whole
recording. Four named approach overview bookmarks at each site remain blocked, not
inspected or approved. Fulton needs the north, east and west endpoints confirmed and
the shadowed south resolved. At Pierce, the saved pose's ground mismatch and the
crossing ends remain open. Neither the offline trial nor a comparison pose was sent
to Arrow. No crossing, lane, replay or public export was changed.

The [Pierce city sheet](#city-sheets-near-haight-and-divisadero) shows the
crossing layout as a design record. It does not prove capture-era paint or sensor
placement, and its geometry was not copied. Establish independent fixed controls and
mounting height before checking the ends against recorded surfaces and dated
imagery. The copied review databases, queues and source receipt are retained on the
attached LiDAR volume.

## The Divisadero and Pierce recordings on 30 December 2026

Two problems coincide at Pierce–Haight. The recorded street tips away
from the mapped surface during the main part of the recording. In the
last few seconds, ranges change across most of the view. A single rotation
improves the first problem and leaves all 14 deep trail hits in the second.
Fulton has a similar burst at the end, plus a separate wide box at the
start. At Haight–Divisadero the measured surfaces agree well with Arrow
where the scanner saw them. None of the three recordings establishes a
complete new crossing. I left the placements, marks and exports unchanged.

### What do the three players show?

I opened the three archived VRLOGs in Velocity Visualiser on Hydra at main
`0bd13e28cdf95c8a82bd60fa4b5923d9666ae6dc`. I selected each scan and its
current manual placement under Align → Records, checked the registered
points and inspected all four approaches in Street Painter. All three had
zero saved marks. These direct replays have no database run binding.
I left the medium lane proposals open and sent no field. Pierce's earlier
rejection `gms:01M64QTYSK88HX0V8ZBV4J8FNZ` has no pose to compare.

| Survey            | Site        | Points | VV offsets                 | High / medium lanes | Published playback (s)                                                                                                                                                                                                                                                                |
| ----------------- | ----------- | -----: | -------------------------- | ------------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Haight–Divisadero | `808580a8d` | 42,954 | 04:47, 19:14               |               0 / 2 | [221](https://velocity.report/surveys/haight-divisadero/?debug=true&replay-source=published&replay-paused=1&replay-time=221#evidence)                                                                                                                                                 |
| Pierce–Haight     | `808580a67` | 70,483 | 05:24, 21:32, 21:36, 21:40 |               0 / 5 | [1296.16](https://velocity.report/surveys/pierce-haight/?debug=true&replay-source=published&replay-paused=1&replay-time=1296.16#evidence)                                                                                                                                             |
| Fulton–Divisadero | `808580b03` | 92,790 | 00:02, 20:08, 20:09        |              0 / 11 | [2.20](https://velocity.report/surveys/fulton-divisadero/?debug=true&replay-source=published&replay-paused=1&replay-time=2.2#evidence), [1209.55](https://velocity.report/surveys/fulton-divisadero/?debug=true&replay-source=published&replay-paused=1&replay-time=1209.55#evidence) |

I checked the published scenes at 25° and overhead with Google 3D scenery
for visual context only. At Haight the five vehicles appeared on the road.
Pierce showed boxes across both frontages and Fulton showed boxes across
the corner and over the building. The early Fulton overhead view showed
a large oblique box. These links locate the views without copying imagery.
The player can show the preceding frame between samples. The following
counts use the compressed frames themselves.

### When did the measured scene move?

I compared [ranges at repeated laser directions](bryant-lanes-and-frontage-review.md#what-happens-before-the-recording-ends)
independently of the tracker. Take 100 ms of packets at 480 s and match
the same lasers at 190 and 960 s by nearest azimuth within 0.13°.
Keep ranges from 3 to 65 m with a spread under 0.12 m. Compare available
returns with their three-window median. All offsets here start at the
first data packet. The last two columns describe the final 100 ms window
ending at the last rotation start.

| Survey | Reference directions | Median absolute change at selected seconds (m)                                           | Available at end | Within 0.20 m at end |
| ------ | -------------------: | ---------------------------------------------------------------------------------------- | ---------------: | -------------------: |
| Haight |               44,199 | 0.012 at 2.2, 0.008 at 1154.661                                                          |           43,370 |                84.0% |
| Pierce |               53,853 | 0.008 at 1292.655, 0.048 at 1293.555, 0.196 at 1296.155, 0.436 at 1301.055               |           52,595 |                34.0% |
| Fulton |               53,536 | 0.008 at 2.2, 0.016 at 1208.560, 0.280 at 1208.760, 1.276 at 1209.160, 2.112 at 1209.560 |           51,538 |                10.1% |

Haight's median conceals local losses. Two 45° sectors finished below
20% agreement. At Fulton all eight finished below 30%. The broad changes
at Pierce and Fulton are consistent with sensor movement. They do not
locate an exact cut or explain every object. I kept the full recordings.

I repeated the [building comparison](#where-are-the-vehicle-boxes-relative-to-the-buildings)
with reported car and bus boxes and separate trail points. All 40,845
samples lack a support flag. Their observed or predicted status remains
unknown. Counts below pair the published placement and footprints with
the same samples projected onto the current Arrow model. Each cell gives
public then Arrow. The inset is 0.50 m. No height separation removed a hit.

| Site   | Samples / IDs | Box touches | Box reaches inset | Inset track and building pairs | Trail touches | Trail reaches inset |
| ------ | ------------: | ----------: | ----------------: | -----------------------------: | ------------: | ------------------: |
| Haight |   7,732 / 135 |       0 / 0 |             0 / 0 |                          0 / 0 |         0 / 0 |               0 / 0 |
| Pierce |   6,898 / 216 |     69 / 87 |           26 / 27 |                          3 / 4 |       29 / 29 |             14 / 14 |
| Fulton |  26,215 / 529 |     14 / 37 |            9 / 22 |                          4 / 5 |         2 / 2 |               1 / 1 |

The public layers also contain 46, 45 and 30 footprints with unusable
geometry or height respectively. Their bounding rectangles touched 0, 32
and 47 boxes and no trail points. I counted those separately. Applying a
0.90 m minimum box dimension increased Pierce's inset counts to 33 / 34.

- Before the last ten seconds, none of 7,609 Haight, 6,670 Pierce or
  25,991 Fulton trail points touched a building in either comparison.
  This time split describes the hits and leaves the totals intact.
- All 14 Pierce inset trail points belong to `15f` at 1293.556–1296.156 s.
  Maximum depth inside footprint `201006.0019657` was 1.779 / 1.783 m.
- Fulton `29v` at 1209.559776 s reached 1.045 / 1.046 m inside
  `201006.0026016`. Earlier, 13 boxes for `6` reached the inset of
  `201006.0007775` on Arrow at 0.400–2.999 s. At 2.199995 s the
  16.54 × 6.70 m box centre remained 5.154 m outside. Check its assigned
  returns separately. The last-second movement cannot explain that box.

### How far does the Pierce correction get?

I used the [repeated surface test](#which-placement-fits-the-same-surfaces)
before examining paint. Both current and public placements gave the same
counts and p95 absolute height errors to the precision shown.

| Site   | Packet windows (s) | Patches | Within 0.20 m | p95 (m) |
| ------ | ------------------ | ------: | ------------: | ------: |
| Haight | 288, 866           |     524 |           524 |  0.0727 |
| Pierce | 325, 975           |   1,175 |           290 |  1.4809 |
| Fulton | 302, 907           |     426 |           420 |  0.1021 |

All Haight patches lay within 25 m. At Fulton, six patches at 45–48 m
stood 6.04–6.18 m above terrain and at least 6.83 m from the nearest
mapped building. Their physical surface remains unidentified.

At Pierce I tested one rigid adjustment offline. With the sensor origin
fixed horizontally, left-multiply the Arrow rotation by the rotation
vector `(0.12734023, 0.02618018, 0)` radians in site east, north, up
axes and raise the origin 1.56530 m. I fitted signed vertical differences
from the 1 m bilinear terrain grid by least squares with soft L1 loss,
scale 0.05 m, starting at zero. This changes tilt by 7.45° and puts
the sensor 2.37 m above the grid instead of 0.81 m. The mounting height
needs independent confirmation. No vehicle, paint or façade entered the fit.

| Pierce windows         | Patches | Within 0.20 m, saved / trial | Absolute p95, saved / trial (m) |
| ---------------------- | ------: | ---------------------------: | ------------------------------: |
| Fit at 325, 975 s      |   1,175 |                  290 / 1,169 |                 1.4809 / 0.0411 |
| Held out at 120, 750 s |   1,391 |                  294 / 1,385 |                 1.7186 / 0.0526 |

The holdout repeats some of the same ground at other times. As a spatial
check I fitted a plane to signed errors in alternate 45° sectors from east
and tested the others, then reversed the split. The two test sets of 483
and 692 patches gave p95 of 0.057 and 0.176 m after detrending. Two
sectors were empty. This check measures the slope alone.

I also compared repeated upright surfaces in the two held-out windows.
Use 1.5 m spheres on a 1.5 m lattice in the saved site axes relative to
the sensor. Require 35 points per window, 1.45 m vertical span, second
principal RMS spread at least 0.30 m and normal RMS at most 0.035 m.
Keep unit normals with absolute up component at most 0.28, matching
within 2° and with mean positions within 0.05 m along the first normal.
For the 35 qualifying patches, p90 departure from vertical fell from
5.89° to 1.76°. Patches can overlap.

Horizontal agreement remains ambiguous. The median plan distance from
patch centres to the nearest first edge of an Arrow wall surface was
0.502 m as saved and 0.544 m after adjustment. Moving the trial one
metre west gave 0.530 m. One metre north tied the trial on 16 of 35
centres within 0.50 m. Turning it ±3° gave 13 and 11. This nearest-edge
test cannot identify the actual wall. Reprojecting the same Pierce
traffic at the trial pose gave 26 inset boxes and the same 14 inset
trail hits, all in the final ten seconds.

I checked the four local city kerbs at 1 m intervals out to 45 m.
Use straight runs with a two-metre chord of at least 1.995 m. Search
±1.2 m along the normal at 0.1 m steps. Within each one-metre length
compare median height above terrain 0.05–0.35 m either side, restricting
absolute residuals to 0.25 m. Require three windows per side in each half
of the stripe sample below. Of 256 stations, 76 had support somewhere
in the search and 21 at zero offset. At 32 stations a step of at least
0.07 m repeated with the same sign to within 0.04 m. The strongest steps
on kerb `4856` at 205–208 m along the line lay 0.8 m off it. At 210–211 m
they lay 1.1 and 1.0 m the other way. Verify the kerb faces and two
non-parallel walls against surveyed corners before changing the record.

### Which approaches have enough light at the ends?

The [May 2024 NAIP screen](#sources-and-review-method) shows all four
approaches at Haight and Pierce. At Fulton the south side is partly in
shadow. I checked all 11 nearby 3DEP proposals. The table groups them
by their position at the junction. A count describes proposed bars only.

Use [the packet sampling schedule](#inputs-for-the-three-comparisons),
giving 58, 65 and 60 windows. Centre the proposed pitch on each rectangle.
Inside each bar test the first and last 0.35 m along its width for
intensity at least 80 within 0.15 m of the mapped ground. Count bars with
at least three distinct windows at **both** ends in **each** half of
the recording. This measures coverage. Paint also needs a change across
each edge, a verified placement and the correct total extent.

| Site            | North         | East          | South             | West          |
| --------------- | ------------- | ------------- | ----------------- | ------------- |
| Haight          | `EBHKQ5X` 0/7 | `KJ6ZQEX` 0/6 | `VCH57V3` 0/7     | `D3WMPGY` 0/3 |
| Pierce as saved | `7590151` 0/7 | `3MQ02RB` 1/8 | `DB57SYH` 0/6     | `XQEJASZ` 2/8 |
| Pierce trial    | 3/7           | 6/8           | 0/6               | 2/8           |
| Fulton          | `1DR139D` 0/3 | `81X3FVW` 0/8 | No local proposal | `YC2WHMS` 0/9 |

No group has evidence at every end. The Haight west pitch puts its outer
centres beyond the proposed rectangle. Check the full width there. At
Pierce the eastern group is the strongest lead once the pose is settled.
At Fulton seek an unobscured view of the south and check the short north
fragment against both kerbs. Retain all twelve approaches for review.

### Matching the eleven archived replays to the web

I verified the eleven original packet hashes and compared all 222
compressed frame chunks and eleven indexes byte for byte with the public
files. Arrow returned the same registration and current bundle IDs as the
public placements. A second read after closing VV confirmed the scans,
records, lane proposals, ground, empty street-use lists and public
placements. Only the epoch changed on the three fixed reference reads.
The remaining eight rows after Fulton cover ten named junctions. This
pass establishes their recording identities only. The
[eight-recording review](#eight-recordings-covering-ten-junctions-on-30-december-2026)
below checks their surfaces, traffic and proposed paint.

The archived build `42c8b39d909e4b077aa355e3cc7a8fae1df77f18` used tuning
`c927ea3afe40a1be0fb1812083763d05a37269c7bfe6fe1098f91866fdec570d`.
The published build `8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16` used
`74bd4288c9b820a47572d578a3836fb07259f01d9918d2467d01e7e1dfad8d2b`.
Every source replay fingerprint differs. The timing match does not
establish matching tracks. Franklin's native header names the first
component PCAP. The hash below covers the combined catalogue capture.

For `site/hesai-pandar40p` in ENU, subtract the common start from native
timestamps, floor to microseconds and take every other distinct time in
order. Require one index entry with that time and the adjusted frame ID.
All 65,602 published frames matched. Of these, 58,915 matched exactly in
nanoseconds. Native offsets exceeded the web times by 30 ns on 6,009
Marina frames and 970 ns on 543 Franklin and 135 Bush frames. The first
data packet at or after each native boundary was 54,670 ns later except
at Marina's start, where the difference was 52,700 ns.

| Survey                | Arrow record and public placement | Native start (Unix ns) | Native end (Unix ns) | Web frames | Add to web frame ID |
| --------------------- | --------------------------------- | ---------------------: | -------------------: | ---------: | ------------------: |
| Haight–Divisadero     | `gms:01M64EW11AT2MM4RZYNGGKNA1W`  |    1788292762752867330 |  1788293917513845330 |      5,775 |                   0 |
| Pierce–Haight         | `gms:01M64QWTNPJC43T8PTB8HJ4XZJ`  |    1788294445196424330 |  1788295746351690330 |      6,507 |                   0 |
| Fulton–Divisadero     | `gms:01M64SA0EFBKQK6ZB9Q5B8C0HS`  |    1788296373731163330 |  1788297583390990330 |      6,049 |                   0 |
| California–Lyon–Baker | `gms:01M64Y5S3BNZTY2CTTQJW155PV`  |    1788298401213325330 |  1788299653232236330 |      6,261 |                   0 |
| Broadway–Franklin     | `gms:01M69M1GC8BKNGCKD2CHB3RRM3`  |    1788300631646959330 |  1788301749063165330 |      5,588 |              25,042 |
| Laguna–Eddy           | `gms:01M65714J5XHHJPWBYM3WPZ3D1`  |    1788302796580583330 |  1788304107295999330 |      6,554 |              47,392 |
| Marina–Webster–Beach  | `gms:01M65EDPR2VPGFPSRBBD4QVMW3`  |    1788370107366603300 |  1788371309325274330 |      6,010 |              24,196 |
| Embarcadero–Bay       | `gms:01M679M71S5N3DBNGBG2Q2N61N`  |    1788377717164539330 |  1788378672333575330 |      4,776 |              94,788 |
| Franklin–McAllister   | `gms:01M67EQ26XD5T0YGAF8MZNC0D8`  |    1788456952823348330 |  1788458165749300330 |      6,065 |             134,842 |
| Bush–Powell           | `gms:01M681N2MP6D48X0HYEW0AVRQ5`  |    1788460556633007330 |  1788461758452637330 |      6,009 |              86,776 |
| 1st–Mission           | `gms:01M682WRJ332JKT7FHT6NY0818`  |    1788469835676682330 |  1788471037052084330 |      6,008 |             139,264 |

The public slug for California–Lyon–Baker is `california-leon-baker`.
All digests below use SHA-256. The native replay fingerprint covers
the original header bytes followed by the binary index. The public
fingerprint comes from the served header.

| Site                  | Capture reference                               | Original packet file                                               | Native replay                                                      | Public source replay                                               |
| --------------------- | ----------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Haight–Divisadero     | `1b7ef28a-476f-48b1-96ec-9198258ac54b`          | `da4cb4a34ec4828ace41dbbf314c114055c6a50cf85a40618e3855d4581781e3` | `1a77bef90caceefa708e36cd50a20a12690f8901544e90c743314914452b87f1` | `c0da2ff2ab33e53819e8d89cbc60e53c0374eb8f1b10649985ed54a50d08a880` |
| Pierce–Haight         | `e305c080-21b5-40d0-bcea-eb944112ca21#f1-100`   | `9771bf57bfa19dc7aa0f0e0cfb15d1aa6ad132b5a562dbc80cce2d726a29d4aa` | `ed388cb17b0e3b3778c4d64d1cab8fb2090ab3b65699a6dcaa4c613e90779cad` | `aa98a510bc35898990d679366eb36b3b0582e809aac7e12d0e29de753027966e` |
| Fulton–Divisadero     | `a8e10ca8-51a2-4d80-9c51-3f974e84466e#f141-240` | `ae6c6f0660c7755801100949e2dfec2143c9ae3c67790db2ee2d3d3fe27e2e00` | `4665f5fa1d8b4751347d073d5630d0dd99ca5054c991bcf44652ce886d0f5b0d` | `6c75cd67509975de08d7066bb81ea3054216ea0752e3ee89e50d08e5de48b105` |
| California–Lyon–Baker | `d10fba15-aeab-445b-88b6-5e8d9fb6e895#f144-243` | `c21e469ffe6ccb00288d7c6ebce0bd03735424b571bd489f3f1b904a53511725` | `dc1b58eb83dd0d4121df5e229caffa547ad57371e9f0d5307d728b62f84635e0` | `64d3988cff2798b562296054fd3af0afa96991771ac13157dd2ca513eb45d9ee` |
| Broadway–Franklin     | `704287db-881f-4d32-b83a-62ae81fe3e5d`          | `8169d57498379e2d5c0f70720287cb435c6240b58ecfdc9267cbde1e19e0c704` | `8d7a1c481423e5c5e958d3a5e41dcb5493ebe18935c2f0ddb1de7252a9cc8862` | `1d166098fab162ee5bdf440b7f59449a95ef552b3b06792ab6248d99ee559889` |
| Laguna–Eddy           | `faab8236-a0c6-42cd-a027-e82e4604ee95#f24-123`  | `9d98d8873d40a56b1aaac13ac23a07b29727453de4de5b202aa8dee958e3d4ba` | `47fc51b805ea6c681ec79a6b513653a9986f7a64a0365e2877db536858c7349a` | `a71d178fa4af7f1466c8c8127c813d802e0b39fca773f53834f87295c03b73ba` |
| Marina–Webster–Beach  | `082d1e03-f418-4a0c-9d2f-3083bafcf923`          | `c7eee599c4f88a0abe50f68fa1ba6d00c403d5e266dc90e811d25aeaac5de8d8` | `4e95010dc50a25f88b5affc1364859d7b1f2f51ac2ce6f4298145e79fd0226b4` | `33b6f40749c2189b432ebc136dbb4f02cc4f29da5b4698c5f64d42735afce3ab` |
| Embarcadero–Bay       | `a1478aa0-6b42-4758-9a79-f30491bcf4b2`          | `50ccf70b60d820b136d49ef4750a196f531020e2d504ee666afd1c627891462f` | `9f2100bcf8de79bb1b3e980505b643bd70e326af5bd7f233f8691ea886685d00` | `d0f531fb351032da2e133bc869e461bba26c9598a430066e53eb6c7c96fd4b64` |
| Franklin–McAllister   | `c79fe8dc-587e-4e82-9b8b-5e4e1f7ee451`          | `60b37a00c5555c129ef62ebca429caa3080826610fac4c5a544fea9b10f9ac2c` | `3297e2241e46b5b1cda7cb4ff0398db320db147ef06750a789fe07f459cf6f54` | `31b0c5815e409d5f0d365ebb321864a95806a8b4df4b721a4c54ef946fa9684d` |
| Bush–Powell           | `137e5e5f-1d47-4b01-a560-59ea34790028`          | `c79dc65658735269f2138b14e7db699271596b5114718e78f39b0dbdda0cae8c` | `06ef45263d72b9c279879b39b551821c8ef3cf6b63f4f5f8b1e2330ea8f0a495` | `1834c6d407ef7ede436e1cc6d9b12dc170eb56aeea5b49eaccc8cb27bc659633` |
| 1st–Mission           | `2d0b6280-ee46-4606-9025-9adfd03ed843`          | `cef1cf1ba7f97415f36953b9dd3f17fdb28a61fd76d1dddcddc17f2e47cd0795` | `5297abd67f3b5849a816856f8d5abeaff9c240c3726c2f23fddf836b9e9f3c16` | `bed0d2e811e04af19eb0c96434463950d287c3e410bb76bea03058a490a34986` |

The three detailed checks used these scan IDs, bundles and inputs.
The fixed reference includes footprints, box walls, wall surfaces and kerbs
in site coordinates. The frame digest covers compressed chunks in index order.

| Input                      | Haight                                                             | Pierce                                                             | Fulton                                                             |
| -------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Scan                       | `b59d15efad5d8c4e0bdf7e8206fd5dac37b79772215c399c15e981e4866a190a` | `87a699cae10d2b6b155f46813b47d69a6d7750b7edad6998273cc9f0032f5200` | `c5ca38bd8f7b8610c4409646e74b647a6b07b828130d94bf7468fe9e396b0678` |
| Bundle at decision         | `75d7f293e7d6c0d63c3430999695235333630435cc9668ab6c630ae61d074679` | `32647b103cbe6b28113b62b0896ef897c2be967bca72040a392a4f1d915a59a5` | `05bb13c512d80a4fda4721d6c02eeebfe4c0ba926d1ab62b0d79410d5b8fe7ea` |
| Current and web bundle     | `d440afe6e82dca540661794b1d75dff118c2006ebed1399922828c454a60e2d3` | `59843093312d9783b6ca03d174fd29712e2855daa859ac4cde5ebbdd98aa0079` | `65dfbd48436b8931868cca806cb886f0f0b5f97c65480453f7de269ff754ce33` |
| Ground                     | `37f09fa6386706c45edbdc4559c90ce96f8f6520b086bdada07073982cd1597e` | `5828e623ad4e1038dddc18ccb971d544e30d7cf41a92195ad0cb03c16d223a52` | `6b416153042db15b571d106ff715059053a40d7b3f505778aa857b8e273e89b3` |
| First fixed reference read | `0e4096951c1083cf6fa0a517e60d84d34db0de8a2a55e97e639746293303afd5` | `21914bbcccd960c5f866687d7408b0c261e344063cd3ba05981b6d1e10725fa0` | `2517d45a18fc085a7fb3e0b8e951d3593b48ca88f59b100299b4eb1566b13b30` |
| 3DEP proposals             | `d4dba4221f04bed3cfffbbb45d689c8e80e2c64df52731db70995c2549aaf1fd` | `575b271ea288ffee11c1cdeb46881117d3fda515bb218154d8a582de719e4298` | `89f28162e53b431e4e4ccd80677c8af8790ed7c3c05f42526f4343b975512225` |
| Published placement        | `8021c8a60d17cf3b5318cc40c35235d3c741c7458a05824f425c41f2687abe8f` | `abb10e646fdfb83b82bbe1813bf8cbf6501cf7009d2c7b992430defefb585e44` | `0d93b558049ac365a5a1ce67e2649609abfd2be8ac79937e7f5e3cfd502b3ac0` |
| Compressed vectors         | `a8679482f8b94cf037730c7a6d17873a28319b84012c9da8d844df9b4fb8bc72` | `2585e3200ce4b7fae849b9a180c71a7f65764a2ed3f2621d7c2ca9ab137a7d38` | `c474f70ecc4fad64044f1b13574a025d4cbebd161c4d26db78162429ae6f4905` |
| Compressed frame chunks    | `02ea0b8950e8951eb23aa9ffd17e896ffeac81613ef13d802e7654e8ab3922c9` | `8c5165e6e1b4674d5078a8df4c624427d8c2ecc970bf895189e3bd93292eaac3` | `f6b3ed44354d0047f6b6714b7f8d3b0b4811c0e7f69757c3e6078093e8976964` |

## Eight recordings covering ten junctions on 30 December 2026

**Leave the ten junctions open.** The eight recordings following Fulton in
[the replay comparison](#matching-the-eleven-archived-replays-to-the-web)
have no saved crossing on Arrow and no crossing overlay in their published
vectors. No proposed stripe group had repeated bright returns at both ends
of every bar. Four recordings also show marked movement near the end.
Moving a whole site to explain a late track would move the earlier traffic too.

I opened the archived recordings in the signed Debug build of
VelocityVisualiser from `9a2bdffa3e0d96bf2a10db5abe4841c94e554a7a` with the
[replay server](bryant-lanes-and-frontage-review.md#which-field-did-the-painter-use)
in isolated databases. For each recording I chose the site, refreshed
Records, checked the decision and scan and inspected the measured points,
kerbs and proposed markings in Street Painter. VV had no run binding for
sending lanes. No high-confidence proposal appeared. Counts below are
what VV displayed. The replay table gives the exact recording, packet,
time and placement identities. The [input table](#inputs-for-the-eight-recordings)
identifies the reference data. A fresh read after the session matched the
first read, including the empty street-use lists.

### What did the two views show?

The links pause the published player at the checked offset. With Google 3D
enabled I checked the default elevation (25°, 12° at Bush) and the compass
view at 90°. These were visual checks of playback and occlusion. I kept
no Google imagery and used none for dimensions or registration. The views
cover the sensor area. They cannot clear the distant junctions or establish
coverage on every turn. With no overlay here, stripe height and spacing
remain untested. The [saved-span views](../../ui/google-3d-scenery.md)
cover the separate sites with paint.

| Survey and public replay                                                                                                                                        | L16         | Native offsets | Points shown | Medium proposals | Saved web lanes | What needs care                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------- | -----------: | ---------------: | --------------: | --------------------------------------------------------------------------------------------- |
| [California–Lyon–Baker](https://velocity.report/surveys/california-leon-baker/?debug=true&replay-source=published&replay-paused=1&replay-time=1249.15#evidence) | `808580cb7` | 05:11, 20:49   |       71,085 |                3 |               2 | The last view has many labels against the frontage. Compare the quieter 311.25 s view.        |
| [Marina–Webster–Beach](https://velocity.report/surveys/marina-webster-beach/?debug=true&replay-source=published&replay-paused=1&replay-time=864.5#evidence)     | `80858127f` | 05:30, 14:24   |       39,375 |                0 |               2 | Mid-block traffic is visible. Neither this view nor 330.4 s establishes both junctions.       |
| [Embarcadero–Bay](https://velocity.report/surveys/embarcadero-bay/?debug=true&replay-source=published&replay-paused=1&replay-time=61.85#evidence)               | `808580f99` | 01:01, 07:55   |       54,957 |                3 |               3 | Through traffic is clear. The separate pier-side case needs its own sightline.                |
| [Broadway–Franklin](https://velocity.report/surveys/broadway-franklin/?debug=true&replay-source=published&replay-paused=1&replay-time=1116.5#evidence)          | `808580c27` | 04:39, 18:36   |       32,580 |                9 |               5 | Lane arrows appear over a roof obliquely and on the road overhead. Check grade independently. |
| [Laguna–Eddy](https://github.com/banshee-data/velocity.report/tree/e014766d4b2d75db4d805d090d060c27596e7021/public_html/src/scenes/laguna-eddy/assets/part-000) | `808580bc5` | 08:20, 21:50   |       67,414 |                4 |               1 | Boxes break up across the frontage in the final second.                                       |
| [1st–Mission](https://velocity.report/surveys/1st-mission/?debug=true&replay-source=published&replay-paused=1&replay-time=998.65#evidence)                      | `808580631` | 16:38, 00:59   |       52,681 |                5 |               4 | The through movement continues towards a dark overhead structure.                             |
| [Franklin–McAllister](https://velocity.report/surveys/franklin-mcallister/?debug=true&replay-source=published&replay-paused=1&replay-time=1.46#evidence)        | `808580983` | 00:01, 07:45   |       37,392 |               12 |               6 | Several opening boxes lie at odd angles across the road under tree cover.                     |
| [Bush–Powell](https://velocity.report/surveys/bush-powell/?debug=true&replay-source=published&replay-paused=1&replay-time=784.8#evidence)                       | `8085808c3` | 13:04, 11:55   |       43,791 |                5 |               5 | A box appears against a wall obliquely. The overhead view separates the two streets.          |

### Which of the eight placements hold up?

I repeated the [surface comparison](#which-placement-fits-the-same-surfaces)
at the two times in the table, then held out 120 and 750 s. These are
quarter-second windows starting at offsets from the first data packet.
Both samples can cover the same surfaces. For each pair the table gives
the number of repeated ground patches within 0.20 m of the grid and the
95th percentile of absolute vertical error. Use the saved pose throughout.

For the later comparison I used the [upright surface test](#how-far-does-the-pierce-correction-get).
The wall column counts patch centres within 0.50 m of the nearest first
edge of a wall surface whose first vertex lies within 80 m of the sensor.
The six alternatives translate the scan one metre east, west, north and
south, then separately rotate it ±3° about the sensor. Each starts from
the saved pose. A nearby edge may belong to a different surface. Use
the comparisons to find ambiguity, never to select a pose by the count.

| Site       | First pair (s) | Within 0.20 m | p95 (m) |    Held out | p95 (m) | Wall centres | Median wall error (m) | E, W, N, S, +3°, −3°   |
| ---------- | -------------- | ------------: | ------: | ----------: | ------: | -----------: | --------------------: | ---------------------- |
| California | 313, 939       |       988/990 |  0.0551 |     833/834 |  0.0554 |        20/26 |                 0.063 | 16, 19, 13, 5, 17, 17  |
| Marina     | 300, 901       |       318/318 |  0.1127 |     277/277 |  0.1055 |          1/1 |                 0.361 | 1, 0, 1, 0, 1, 0       |
| Bay        | 238, 716       |   1,496/1,500 |  0.0880 | 1,428/1,431 |  0.0881 |        30/70 |                 0.523 | 50, 14, 48, 12, 21, 16 |
| Broadway   | 279, 838       |        90/837 |  2.6148 |   153/1,008 |  2.5351 |        12/22 |                 0.401 | 13, 9, 3, 11, 7, 5     |
| Laguna     | 327, 983       |   1,128/1,133 |  0.0651 | 1,191/1,196 |  0.0635 |        21/29 |                 0.159 | 14, 18, 13, 8, 5, 5    |
| 1st        | 300, 901       |       762/768 |  0.1481 |     994/999 |  0.1487 |        18/43 |                 0.582 | 22, 17, 16, 13, 24, 12 |
| Franklin   | 303, 909       |       795/801 |  0.0685 |     931/936 |  0.0697 |         1/26 |                 1.301 | 9, 13, 4, 7, 3, 8      |
| Bush       | 300, 901       |   1,220/1,222 |  0.0834 |     828/830 |  0.0831 |         4/17 |                 0.878 | 6, 5, 7, 7, 2, 2       |

**Broadway–Franklin needs a tilt and height check.** The same offline
ground fit as Pierce gave an east, north, up rotation vector of
(−0.00672614, 0.09752088, 0) radians about the sensor, followed by
+1.31913328 m up. The sensor height above the grid rose from 1.020 to
2.339 m. The change in tilt was 5.601°. The first pair then had 832/837
patches within 0.20 m and p95 of 0.0499 m. In the held-out pair, 989/1,008
passed with p95 of 0.0551 m. The 90th percentile departure of the planes
from vertical fell from 5.966° to 1.066°.

That fit still placed only 11 of 22 patch centres within 0.50 m of
a wall. Moving it one metre east gave 12. The separate alternating-sector
slope check gave adjusted p95 errors of 0.119 and 0.392 m. Verify mounting
height, two non-parallel walls and a kerb on the far side. I kept the
trial offline. At Franklin–McAllister and Bay, identify the actual façades
behind the nearer returns before considering either translation.

The [Broadway and Franklin follow-up](broadway-franklin-placement.md)
matched two kerbs at right angles and found a candidate for the stationary
interval. All three late tracks with boxes over buildings began after the
scanner moved. Keep the correction offline and check the short band beyond
the east proposal before assigning a stripe count.

I repeated the [beam stability check](#when-did-the-measured-scene-move).
Bay used 475, 820 and 190 s because the recording ends before 960 s.
The first sampled 100 ms interval below 70% agreement in the final
15 seconds is a warning. It gives no precise time of movement.

| Site       | Stable beams | First warning (s) | Final median range difference (m) | Final fraction within 0.20 m |
| ---------- | -----------: | ----------------: | --------------------------------: | ---------------------------: |
| California |       56,062 |         1,249.319 |                             0.736 |                        0.214 |
| Marina     |       31,198 |                 — |                             0.008 |                        0.994 |
| Bay        |       42,508 |                 — |                             0.008 |                        0.965 |
| Broadway   |       54,223 |         1,116.016 |                             0.764 |                        0.224 |
| Laguna     |       58,056 |         1,308.415 |                             1.988 |                        0.094 |
| 1st        |       34,181 |                 — |                             0.008 |                        0.912 |
| Franklin   |       36,191 |         1,207.626 |                             1.604 |                        0.134 |
| Bush       |       44,202 |                 — |                             0.008 |                        0.940 |

### How much traffic overlaps the reference buildings?

I kept all 212,276 car and bus samples, including the unstable ends.
The exports have no support flag to distinguish observed from coasted
positions and no positive synthetic flag. Apply the
[box and trail test](#where-are-the-vehicle-boxes-relative-to-the-buildings)
to the two sets of footprints with the same 0.50 m inset. Compute the
three scalar products identically at each vertex, including the closing
vertex. Different accumulation orders at the two copies of that vertex
can introduce a tiny gap and a spurious self-intersection. The counts
below use identical arithmetic. No vertical interval ruled out a hit.

| Site       | Samples | Box hits public / Arrow | Trail hits public / Arrow | Arrow track IDs with trail hits | Deepest trail, ID and time (s) | Depth (m) |
| ---------- | ------: | ----------------------: | ------------------------: | ------------------------------: | ------------------------------ | --------: |
| California |   6,628 |                 45 / 45 |                   14 / 15 |                               1 | `ov` 1,249.018                 |     1.043 |
| Marina     |  12,796 |                   0 / 0 |                     0 / 0 |                               0 | —                              |         — |
| Bay        |  32,298 |                 32 / 32 |                   11 / 11 |                               1 | `6l` 61.832                    |     4.411 |
| Broadway   |  22,947 |                 10 / 10 |                     0 / 0 |                               0 | —                              |         — |
| Laguna     |   9,059 |                 12 / 12 |                     4 / 4 |                               1 | `19u` 1,310.615                |     0.940 |
| 1st        |  54,886 |           5,507 / 5,506 |             4,467 / 4,467 |                             296 | `4l1` 998.584                  |    24.227 |
| Franklin   |  40,579 |                 25 / 25 |                     5 / 5 |                               1 | `4` 1.828                      |     1.302 |
| Bush       |  33,083 |               615 / 635 |                 527 / 527 |                              40 | `2ch` 784.738                  |    10.320 |

Depth is the plan distance inside the original Arrow outline. It cannot
establish physical penetration. I also counted samples touching the
bounding rectangles of unusable public footprints in site XY. These
were 23 boxes and 12 trail points at Bay, 34 and 14 at 1st, and 26 and
25 at Bush. They can overlap other counts. At 1st, 211 flagged trail
samples lacked terrain at the box centre. I retained them as unresolved.
The [rotation-by-rotation check](survey-end-motion.md) found movement at
California, Laguna, Broadway and Franklin. All California and Laguna hits
fall after the proposed cuts. Review the affected passages and peaks.
Franklin's five trail hits are at the start, separate from its end movement.
Bay's eleven are at 59.832–61.832 s. See the
[pier-side review](#embarcaderobay-placement-and-pier-side-playback).

**1st–Mission.** Of 4,467 flagged trail points, 4,357 from 289 IDs lie in
DataSF `201006.0000060`. The reference height is 2.58 m. At 2–130 m
slant range inside the terrain grid, within 1 m horizontally of any of
these points and inside the inset, 8,752 returns lay 7–11 m above terrain
in 60 of 60 sampled windows. Another 1,005 lay within 0.20 m of ground
in 57 windows. These are different locations within the outline. They
support checking for an elevated span with clearance beneath it. They
cannot identify the underside or prove the path is clear throughout.
The other 103 hits in `0001162` and seven in `0000548` need separate
frontage checks. At `0001162` no point in the same test fell within
0.20 m of terrain and 16,414 lay 4–7 m above it.

**Bush–Powell.** The northwest outline `201006.0007062` accounts for 449
hits from 32 IDs. The same test found 15,996 near-ground returns and
179,377 at 2.5–4 m above terrain. The second part `0007062#2` accounts
for three hits and `0013136` for 78. One sample can meet two parts.
Establish the street-level wall, any reflective surfaces and the turning
path on separate evidence. Do not move the corner to fit the traffic.

For each outline I also took the track with the deepest hit. For every
flagged sample of that track in the outline, I checked 100 ms of packets
starting at the web frame time on the native clock. I counted samples
with at least one return 0.20–2.50 m above terrain within 1 m of the
trail point. The last column counts such returns at the deepest sample.
This uses spatial proximity only. A stationary object, a reflected
return and another vehicle can all be near the track. Zero leaves
the sample unconfirmed. Verify ownership using the original tracker
assignments before classifying any of these as observed traffic.

| Site | Outline suffix | Track | Inside (samples) | With nearby returns | Deepest time (s) | Nearby returns then |
| ---- | -------------- | ----- | ---------------: | ------------------: | ---------------: | ------------------: |
| 1st  | `0000060`      | `4l1` |               57 |                  50 |          998.584 |                   0 |
| 1st  | `0001162`      | `bm`  |               14 |                   4 |           59.623 |                   0 |
| 1st  | `0000548`      | `c`   |                2 |                   2 |            3.025 |                  54 |
| Bush | `0007062`      | `2ch` |               15 |                   9 |          784.738 |                   0 |
| Bush | `0007062#2`    | `va`  |                1 |                   0 |          337.956 |                   0 |
| Bush | `0013136`      | `217` |                5 |                   5 |          697.541 |                  64 |

### What changed when the exporter kept finer corners?

The player tests footprints in sensor XY. All 922 public outlines matched
the original centimetre projection of the respective Arrow vertices.
GEOS found 17 invalid polygons in that plane. Four already folded before
rounding. Storing every footprint at millimetres exposed two further
folds, one at Marina and one at 1st. The
[selective check](https://github.com/banshee-data/velocity.report/pull/1552)
instead recovered 13 simple outlines, one at California, six at Marina,
three at Laguna, one at Franklin and two at Bush. It retained all feature
IDs and vertex counts and introduced no new invalid rings. Three Marina
outlines and one at 1st still need a projection decision. The separate
site XY check after the public transform went from 22 invalid rings to 12.

I compared the published and trial footprints using
[`createBuildingMask`](../../../public_html/src/js/scene-buildings.js).
The two versions agreed on all 923,148 calls to `hides` across every
class and 897,183 calls to `crosses` for the same ID in consecutive
published frames. This tests the predicates independently of player
settings. No published files changed. The extra digit cannot settle
the vertical clearance or registration questions.

### Which crossings still need a second view?

I used the [dated NOAA screen](#approach-screen) for the approaches,
then checked all 47 candidate rectangles within 38 m of these ten
junctions. The distance uses the nearest named centre and the mean of
the four corners in site east and north. For matching only, convert
degree differences from the origin with 111,316 times the cosine of
the origin latitude east and 110,996 north. Several rectangles can cover
parts of one approach. Neither the rectangles nor the counts below
establish a complete physical crossing.

For 44 stripe groups I used the [two-end test](#which-approaches-have-enough-light-at-the-ends).
The [quarter-second sampling schedule](#inputs-for-the-three-comparisons)
starts at 10 s and repeats every 20 s. I extended the upper range to
170 m at the two double junctions, keeping absolute east under 184 m
and absolute north under 265 m there. Baker and Beach are roughly
106 and 136 m from their sensors. The 0.15 and 0.20 m ground bands
gave the same eight passing bars out of 265. At Broadway the offline
adjustment still gave zero. Four proposed patterns put their first
bar centre outside the proposed length when centred at the stated
pitch. Keep `B23VFH8`, `BFX972B`, `XBSF475` and `DJGHDX7` open even
where a bright return passed.

| Site       | Windows |            Stripe groups | Bars with both ends / proposed | Other proposals | What would settle the approaches                                                                                                                                             |
| ---------- | ------: | -----------------------: | -----------------------------: | --------------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| California |      62 |    5 at Lyon, 4 at Baker |                           0/84 |               0 | At Lyon check both east fragments and the shadowed west end. At Baker obtain closer control for all four approaches. The north and south centre matches leave the ends open. |
| Marina     |      60 | 5 at Webster, 5 at Beach |                           0/63 |               0 | Separate Webster from the two Marina arms and access paths. At Beach keep the divided spans and Lower Fort Mason entrance separate.                                          |
| Bay        |      48 |                        6 |                           1/21 |               0 | `5WEW25C` has one bar. Resolve the northwest limits and separate road, rail, island and waterfront ends.                                                                     |
| Broadway   |      56 |                        4 |                           0/30 |               0 | Recheck north, east and west after the tilt check. The south also needs a clear view beyond the shadow.                                                                      |
| Laguna     |      65 |                        0 |                              — |         2 pairs | Check the west stripe style against dated ground evidence and the east side under trees. Verify the north and south limits independently.                                    |
| 1st        |      60 |                        6 |                           2/30 |               0 | One each in `JDGA54C` and `V6Q126J`. The tower masks the aerial view. Check all four arms from street level.                                                                 |
| Franklin   |      60 |                        6 |                           3/24 |               0 | Two in `CXV4K1V`, one in `H2FA8DY`. Check the north and east ends and distinguish the two more distant rectangles. South and west remain partial.                            |
| Bush       |      60 |                        3 |                           2/13 |          1 pair | One each in `DJGHDX7` and `0PW5DKG`. Check the north group separately, the west style, east limits and the inconsistent south pitch.                                         |

The three transverse pairs specify no stripe width. For each proposed
long edge I tested the first and last 0.35 m within 0.35 m on either
side of that edge. I kept the same intensity, height and repeat tests.
Only one of four ends at Laguna west (`T6YP1G4`) passed. Neither Laguna
east (`5VQKDTK`) nor Bush west (`Y0D5AB2`) had a passing end. This
checks coverage at the candidate boundaries without assigning a line
width. A failed test leaves paint uncertain.

### How many stripes cross the east side at Lyon and Baker?

**Recheck twelve positions at Lyon and eleven at Baker.** At Lyon the two
east rectangles sit side by side along the same run of stripes. The space
between them also has twelve bright peaks. Counting the two proposals as
separate crossings would double-count most of the paint. At Baker look
south of the ten proposed stripes. An eleventh peak sits 1.175 m outside
the rectangle. Neither count settles the endpoints or the registration.

On December 31, 2026 I reopened the original California run in
VelocityVisualiser at `d9d7944d48c878c0ba56cc993f6bfe47f9fd966f`.
Street Painter showed Arrow decision `gms:01M64Y5S3BNZTY2CTTQJW155PV` for
`d10fba15-aeab-445b-88b6-5e8d9fb6e895#f144-243` in comparison mode.
At 19 seconds the view showed 71,085 registered points. I panned over both
junctions, switching the 3DEP layer off to separate it from the recording.
The recording field returned 30 tracks. VV showed three medium lane
proposals, no high ones and no saved street marks. I left the pose and
street layer unchanged.

#### Which ends could the scanner reach?

I checked all 2,253,780 matching Pandar40P packets in the original capture.
The first packet was at 1788298401213380000 ns. The last followed
1,252.118384 s later. The largest forward gap was 13.078 ms with no reversals.
Use the [California packet and replay hashes](#matching-the-eleven-archived-replays-to-the-web)
and [site inputs for 808580cb7](#inputs-for-the-eight-recordings). Apply the
Pandar angle and firing corrections at packet RPM and the published
sensor-to-site matrix. In 40 m squares centred at (−70, −15) and (74, 8) m
east and north, 5,222,662 and 374 returns respectively fell within 0.20 m
of bilinear ground. Those whole-file counts include the
[late movement](survey-end-motion.md). Do not use the moving interval to place paint.

For the table take the first 1,220 s from the first packet in consecutive
five-second bins. Split at 610 s to keep whole bins before the earlier
1,228.719 s cut. Centre the proposed pitch in each rectangle. Test the
first and last 0.35 m inside each stripe at the supplied bar width. Count a
stripe only if **both ends** have returns within 0.15 m of ground in three
or more bins in **each** half. Bright requires intensity at least 80.

The beam column tests whether the scanner could sample both ends even with
an empty road. At 1 cm cell centres in each end, solve for the height of
each calibrated beam at that horizontal position under the fixed rotation.
Allow any azimuth. Count the bar if each end has at least one beam within
0.15 m of ground somewhere on that grid. This ignores masking, beam spread
and the actual azimuth steps. It cannot certify a clear view.

| Approach                 | Proposal suffix | Proposed bars | Beam reaches both | Repeated returns | Repeated bright |
| ------------------------ | --------------- | ------------: | ----------------: | ---------------: | --------------: |
| Lyon north               | `DACC4F8`       |             7 |                 0 |                0 |               0 |
| Lyon east, western strip | `T2FXH5N`       |            11 |                 5 |                0 |               0 |
| Lyon east, eastern strip | `16H8MJF`       |            12 |                 9 |                0 |               0 |
| Lyon south               | `9RFZ5JE`       |             7 |                 2 |                0 |               0 |
| Lyon west                | `K9N4T5P`       |            12 |                 4 |                1 |               0 |
| Baker north              | `4RK862G`       |             7 |                 0 |                0 |               0 |
| Baker east               | `F1Q2A1C`       |            10 |                 0 |                0 |               0 |
| Baker south              | `J30RRDT`       |             7 |                 1 |                0 |               0 |
| Baker west               | `2G9688Z`       |            11 |                 0 |                0 |               0 |

Even at 0.20 m the bright count stayed zero, including when I used the
whole file and split at half the replay duration. At Baker east the nearest
beam missed the sampled end surfaces by at least 0.964 m vertically. At
Baker north the minimum was 0.477 m. Waiting longer at the same pose would
still leave these gaps.

#### Why the east counts differ

Use metres in the proposal frame. From corner zero measure distance along
the edge to corner three, towards the north. Measure across it towards
corner one. In `T2FXH5N` coordinates the first strip ends at 1.589 m and
the second starts between 3.154 and 3.356 m. Sample across 1.8–3.0 m,
entirely between the strips. At Baker use 0.10–4.67 m across `F1Q2A1C`.

Use class 2 returns in the local 3DEP bundle within 0.20 m of ground.
Apply the same aerial flags mask as in the wall check below.
Count intensities of at least 37,500 in 5 cm bins from 2 m before to 2 m
after each rectangle. Smooth with a Gaussian of standard deviation 2.5
bins. Require peaks at least 1 m apart, with height and prominence at
least 25% and 15% of the maximum. At Lyon inspect 0–17 m along the gap.
At Baker keep both extensions. Thresholds of 35,000 and 40,000 gave the
same counts. In the gap each peak had at least 43 ground samples within
0.20 m of its centre. The smallest median intensity advantage over strips
0.60–0.80 m either side was 14,202. Baker's extra peak had 161 samples
and a median advantage of 19,646.

For the [NOAA crops](#sources-and-review-method), project site coordinates
from NAD83(2011) to UTM zone 10N, EPSG 6339. Sample bilinear mean RGB at
the same bin centres every 0.10 m across the strip. Average across it and
look for peaks 1 m apart with prominence 12 on the 0–255 scale. Take
0–18 m at Lyon, excluding a separate southern response. Compare peaks
in order only where the counts agree.

| East crossing | 3DEP positions | Pitch range (m) | 2022 peaks | February 2025 peaks | 2025 minus 3DEP along the crossing (m) |
| ------------- | -------------: | --------------: | ---------: | ------------------: | -------------------------------------- |
| Lyon gap      |             12 |       1.25–1.60 |         12 |                  12 | +0.90 to +1.05                         |
| Baker         |             11 |       1.50–1.60 |          8 |                  11 | +0.85 to +1.00                         |

The twelve Lyon centres in 2022 differed from 3DEP by +0.85 to +1.00 m.
I applied no correction from stripes. The September 2025 NOAA 14673 tile
index has no tile over either junction. Resolve the imagery offset on
independent fixed points before fitting common widths or extrapolating
through any island. Check the full west crossing at Lyon under the shadow.
At Baker the seven north and seven south centres still need both ends.

#### What distinguishes the saved position?

I compared upright surfaces in the placed 0.20 m scan and 3DEP. Use the
1.5 m site grid and a ball of radius 1.5 m around each occupied cell
centre. Retain points 1.5–14 m above ground. Use scan points within 94 m
east or west and 43 m north or south of the site origin. For airborne
points take class 1 within 102 and 50 m respectively, elevations 59–86 m,
requiring the aerial flags byte masked with 12 to equal zero. Require at least 15 scan or 32
airborne points, 1.4 m vertical span, plane RMS at most 0.05 m, second
principal spread at least 0.29 m and absolute vertical normal component
at most 0.13. Match the nearest airborne patch centre within 1.5 m whose
normal agrees within 7° up to sign. Measure absolute point-to-plane error.

Of 59 scan patches, 21 had matches. All 21 fell within 0.20 m with p75
of 0.042 m. **All 21 normals pointed mainly east or west.** Within 25 m
of Lyon, 17 of 25 matched, with p75 of 0.035 m. At Baker there were no
scan patches in that radius. The patches overlap. They cannot count as
independent controls. Moving 1 m east or west or turning 3° either way
about the scanner left no matches within tolerance. Moving 0.25 m north
gave 24 and the same 0.042 m p75. Keep the
[held-out ground check](#which-of-the-eight-placements-hold-up)
and seek a perpendicular wall and a surveyed kerb on the opposite side
at Lyon. At Baker take a closer view across the junction with both kerb
returns and fixed controls. Do not move the survey to match paint.

At [05:11](https://velocity.report/surveys/california-leon-baker/?debug=true&replay-source=published&replay-paused=1&replay-time=311.25#evidence)
the two public lanes were visible. At [20:49](https://velocity.report/surveys/california-leon-baker/?debug=true&replay-source=published&replay-paused=1&replay-time=1249.15#evidence)
the cluster beside the buildings remained in both overhead and oblique
views with Google tiles. The fresh in-memory export reproduced all
99,853 ground vertices and 198,685 triangles. Neither version had crossing
paint. One building geometry differed. The fresh layer omitted both
public lanes, each with a reviewed window. Keep the current files.

| Additional input                                 | SHA-256                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| Original 900-frame VV excerpt, header then index | `1f327957fcbd87007ca2e7f1202a211cb2da64d291237daf53c4cb3281b36167` |
| Placed scan, 37,184 XYZ triples                  | `0c8db6b5126011af2dcc27d5c6a80eaaddb6bd2a9e0fb9286b7baa35a80a11d5` |
| Site aerial binary                               | `d50eccefc2f9b9702a6b10457d033f2fad227efa7f746101b67cb32ed4e1150a` |
| Lyon 2022                                        | `71b1bb1719b7e9fc3f5f0351c07b0eb391bebfd91b7b96f580450dc336164c59` |
| Lyon 2025                                        | `79d373cdda796fb63669fe539ec8512210db725b3aa107b36b4ba3016672e47a` |
| Baker 2022                                       | `1a34a278ab196b819409b028d151d29cd582b387d581c2711a43db89d2097bba` |
| Baker 2025                                       | `269d818da448e45704df237e881cb8925757ea82dc8b06013d9ad4bf45fd88af` |
| NOAA 14673 tile index                            | `8953b7eba276c3940c9ed0712953b072813adcf85731f2ca0dfb4e3bde4c1a5d` |

### Inputs for the eight recordings

These SHA-256 digests accompany the
[eleven-recording table](#matching-the-eleven-archived-replays-to-the-web).
Each public placement names the current Arrow bundle. All eight bundles
at the original decisions differ from the current ones. Laguna has a
registered decision and the other seven have manual decisions. Use
the same fixed layers and compressed chunk order as in the preceding
table. The proposal digest covers the retained site list before the
38 m screen. The full-rate checks used the original packets, the
[Pandar40P corrections](#repeating-the-placement-and-stripe-checks)
and bilinear heights on the one-metre grid. No revised registration,
crossing, lane, replay or public asset follows from these checks.

| Input                     | `808580cb7`                                                        | `80858127f`                                                        | `808580f99`                                                        | `808580c27`                                                        |
| ------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Scan                      | `a8560c0a1e31456ad1ddf97d993fad03df10db3dac67ba2e67c8664e6ffcf1fa` | `c433a45711ae4990c665297a4d27a04e6cebebd8b8e07ab7a422cc9b2b4a977d` | `1e42d95d699e217405158b8af96201f9e4ad521da494ea216479c2895e4e3091` | `964a6bb2ada59437fac4505473684a68b608069baae5ccec6e95102beb776a78` |
| Bundle at decision        | `393b216c792a40621816e3ee04f134fae6ca94ee9fbfcf89ce3c9f82221ee7d7` | `7458117fd5dddc8e8485e42904a4d53019390caa976808e7f8e4eedb7a464906` | `a49b5eb57163c5c7d82fb6b36c69a2667613b8b8466b36e3a397e440f5099b4b` | `70191162c8d64eecf4b399a3c2a525f061dd1e401ef2850a1dfe316f0099e12a` |
| Current and public bundle | `9f1aa920ed57a23b1803fac10f15f907e27aa01977c3f96bebfe4d73c2f803aa` | `17ce98402a803696cf343e68a6b74f6994b0ba479ddedfc897e99124e424ff97` | `9d9efc84d7f079e1b5652e4591e7bd16ab80748d596e87d7e5286257922ad888` | `aa0ae11b9f0432bb08b06d672c36aff9785dfb08c1592ddde224d923405eabef` |
| Fixed reference           | `bccfc3a94d1a901f9b61438571c5191438f00ef434bb1e3a4f12b548da19d2fa` | `e7ae2c56c06629ff37cb3a1aad4d765fc95a539cec3028626d4de48a09247e24` | `53f224d6b0fef2bb39a5acc59ed9343f4aa81f380e0f6b3bb8cdbcca74b036ab` | `e8148f91470c24c11693ac4c012b7a935bab6b958ac9ae0228d9464b33128dab` |
| Ground                    | `e144287b9428ac9c35f53a07d6619a2761679207b700de353bede0f0cee98810` | `728c7f2175d5db9560a9fe1a62e3932cfab99c37c14d85cf0f08d373a5cacfe5` | `e91d2b49b301261c19afbedddee9ec08924aa8498f5abbdb769e567bf58acf3b` | `964f6550d57547253ae2f92f3cfff9f43beef56fcbdcc22a7aba2336afb7f343` |
| Proposals                 | `75bfc09398d2f4c233868e6d27b9514bf528ce33ba8fd51ae24d4b65a6dc3aed` | `3c83bba7dc825517e1b1966c232dfa0fa79da4b9dad34e8eff00bf077d3c46dc` | `dd0c35c24e41da3d9767efd8a076584d34204d9c54dbb6f2e411f00d87783872` | `5217cd80699f9602ebd087da833478e2faafe4a4c4f784a9b34c4facf3a1205c` |
| Published placement       | `7f236195d580cb0ff5182ca9d7900a779b295ad2cd4a6daf4d381a2c3de20817` | `3ba4fdeea8ca07f09e7c938ff3513670369341b258cc1308c8fea1f9f9e43d38` | `e2d588a3d3e8d68721e788f221db725f8c7fd0bc8ab92f0a792f1f34fda72d3e` | `beeea582ef9176e8c3929c9398a773b5309f5d03dc7fb1136aad2629ba5c256c` |
| Compressed vectors        | `fe4a7784ff05910eaafd0ed9ea54421926d1047c244ab6202ef6e12ceaa42a11` | `cc8dcaae81f05e4faf75b2c3eabe6a4bc00231dafad2fc6c81459509764b7a34` | `94a21e016efa6c30b1f08aaee9af60a0de7ce54f189756b748488730f7686d41` | `b4c92e6bdf4553dc0cbb13babb0cce5692030e40fada42d33817446851d9b9e2` |
| Compressed frame chunks   | `d32992e7bef51b44a234b6cde498b80377808045fdd03ec5864ed4d167a87f4e` | `7b851d57c8373c571f2b3433033e8641d291f12d860d973620f9820cf86535ac` | `a0c0be4e3dae1857e39ac6b316a99488304fe9412458bcaa6765823c27b0d019` | `b3dda6c44001b20910baf04fbdd2b122877023fb3888db64dc0398430831cd46` |

| Input                     | `808580bc5`                                                        | `808580631`                                                        | `808580983`                                                        | `8085808c3`                                                        |
| ------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Scan                      | `a4aad02822db80869081b3e028f22c74bd90d83dbaee9deb7f0203ff2fa33402` | `dd3aff410a58e2ff255ab29ee7041486db41d514be4d2f13e943bb898faea495` | `ed1ab5c4801f4e41a9f20b2b5daf52fa7353ff84b8d80631bbf2e2667ee39e69` | `ed63f8976e853cfc97d940d47adab688c72e99d34287f022485cd52df38b8ca4` |
| Bundle at decision        | `46e602380fb56d19437cf29a7fe1880f0b44054127d0d8811bc7a09d2adf7d48` | `1a6d64472606f49f44999bb9cbad4121cecec75240b7c6d1a5d60dff1e8e00a8` | `235e44049499728ae8647b0038eb2915021074036e449401b702ebc9ac1fd9ff` | `321de9ce0f3f6eb0f28e63f442a2098368ea2feba70981b65099172b901fba05` |
| Current and public bundle | `0afe920a0dca4e48c378c49399e668891525cb71361ccdc0ef3008456fb72084` | `45e550d6dac35c39b73b162dbbf7d860ab7a70e4f13a3ba16d4af781406036ea` | `5cec5457a895c19ef2ca20a92d1fa70ee3ba647917a100847394883e2d028492` | `22da1e56cd6c92a84f60b911bd55e238fb4221d1ad83e6f337888e2ac7fe2022` |
| Fixed reference           | `ff17b03f790708e838cf2e049753eac76ee9d4d1cfbe038b1b46229aba9e3ed6` | `e3cd8357c972ea23baa813db3d30ed870a7c07534e74a33d3b0ddaa04ca239ca` | `4249718a2f3f9da6ab5e2bd171ef5fc42abdbfbca189b3664a2f38e8660b423e` | `a26498e49d95d65e6c08c83fdc7b1bf0a89b54e69de0799e9ad34794e1f24d2c` |
| Ground                    | `835d9063bdbd6e4d79428459309061c6dc11326b8217d25dc3f7acc7d31b6b0a` | `350a8fc3c291e3f71a383805fbd037bda14ddfba822edaa21988c04e5c427f38` | `548a935bf7dd637a9da4ba3a78f06ac42b929b17a5d1b464f9758676cfdb3788` | `1f9d4985dc13eb2b3ff824b35db629e78361df24f649502188fbc6f3c350d0b6` |
| Proposals                 | `f93ab4aefc59424b13e8597285faad9c2a91240b4194114eac02c33f700499e2` | `eed06538604ca8894d47dd16fd9b9489b32fd609d13ed3a1ca2ae46c1fd9a00a` | `a32ab9c841bfcd59bf61f04bfd76709255eb82191bb385b8afcf62b06c613c73` | `8bf4dccd9c231bd4ee32c903c26591e4e807df234a8b3138410666d59bee4da3` |
| Published placement       | `0e4e8b3ee3e21bfc7a5d331811d9cf974c5fee951cacbc752f3bd7dcb517f969` | `d46581efdd4ce86fa49d1a3cfc08f7602069988965b59b47ef64dfdba23e0fd0` | `05f265cd3dd5f5580cec996cb89618d1d4e026095498a539c88120dfaf4c7f74` | `cebbdea8868110d2e41edb688cd8ae215bd161d85000937772f30a1dad900681` |
| Compressed vectors        | `05d4a7b7599afd4b9009fe04a1971a8bf676cd12bea2c318c20173abf4c686a3` | `c5987afa9372a63f3c5d687819d985b04c2eea132c543e72ad4d4adcaf4c4ee9` | `a5f4b8323dc5afdb8e33a7c6cdac6f6dd9c009e2f8e4c9032b4fd49cbef97b81` | `e931880004ff322ae7509b7c9f2e6ce37c70bb9374c62699d504e92c0346538e` |
| Compressed frame chunks   | `9bb4ae48d81053b21aee29993aac57088634c622f8f6e79fa33051982e865aa0` | `f568ad6d7d7644ab5fbc984379e57a1fd3892970279cb7c971a473773b0c3d97` | `b34fff8f4c7e7e28db2e0001b73b3efbcbf93c2ad661695c3057b589f4c09bba` | `d30bbf3655477c8ae632e92993c08196966a944cc6c5a04913f6852f6c2749b2` |

## Dec 13 checkpoint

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

The first preflight returned zero authored crossing rows. The Dec 13 pass saved **five
verified crossing rows at three sites**. Lombard–Laguna has two verified approaches and
Columbus–North Point has one. Embarcadero–Folsom has two verified bay-side carriageway spans.
Their local previews show 50 measured paint strokes combined. The rows describe historical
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
- The [SFMTA drawings library](https://www.sfmta.com/reports/striping-drawings) supplies
  potential striping or signal sheets for 27 of the 31 nodes in the initial title-based search.
  Sixteen had a striping sheet lead. The title and catalogue timestamp help locate a sheet. Use the sheet's title block,
  match lines and revision history to establish its extent and date. A design sheet can
  corroborate the layout for its own paint epoch. Tie both ends to measured evidence before
  using it for an Arrow row. The index screen matched no sheets at Marina–Broderick, Marina
  at Webster, Broadway–Steiner and Union–Webster. A later sheet-by-sheet check found plans
  covering both pending surveys. The indices, sheets and comparison receipts are on the
  LiDAR volume under `work/survey-registration-review-20261214/city-striping-review`.

For a save, pin the accepted Arrow pose, its registration receipt and the currently
served bundle. Separate the image alignment controls from the crossing used for validation.
Check stripes and both ends against the other source. Record gaps at approach edges. Use the
supported Street Painter editor or the guarded StreetUse API. For an existing feature,
carry its expected revision. For a new feature, check for an existing crossing in the same
location and use an idempotent request ID. Save the verified extent, then read it
independently through the native API and GeoJSON. Load the readback under the named survey
pose in a local browser.

The Marina replay provides the reference for the shared display treatment. The published
scenes and scoring use their pinned assets. Separate historic survey placement, observed
paint and the simplified display pattern when recording a review.

## Lane recovery and browser evidence on 1 January 2027

The [field checklist](survey-fieldwork.md) records the remaining physical measurements at all
31 named junctions. Use the approach ledger below for source context and saved revisions.

Native `ListStreetUse` and site-frame GeoJSON agreed on the 27 public sites. Against
`abc2b52586175d16d83d188249d0659842ff8d2c`, the readback found 132 of 137 public lane IDs
absent from Arrow. The recovery package retains each missing lane's published geometry,
placement identity and scope. The 80 scoped lanes carry 88 distinct feature intervals.
Every interval matches its part on fingerprint and start. Thirty-seven interval starts fall
300 or 330 ns before the named part's start. The recovery package preserves the original
bounds and leaves their interpretation tied to the original playback clock.

Thirty-six missing lane heads match ordered geometry and exported lane identity in native
save receipts from 3rd–Folsom, Columbus–Broadway, Columbus–North Point and Embarcadero–Broadway.
At Embarcadero–Broadway the original SQLite and WAL, read on a disposable copy, reproduce
all 12 source revisions for the 10 lanes against retained native responses. The recovered
rows agree on IDs, parents, vertices, tags, authors and timestamps. The 11 recorded edits
also agree on notes and expected revision. The source has 9,536 unrelated observed-feature
foreign-key findings. The edited lane table has none.

The 1 January Arrow pilot cell copied from the successful `20270101T122046Z` snapshot
matches its manifest (`b909fb945f71b99aef79652798b96cf9e98682b07f140fd3f0814a14b70ebcf8`).
SQLite integrity and foreign-key checks passed. The cell contains five surface history
rows at the pilot site and no lane history there. Native live readback returned the same
three current crossings. Eight original proposal IDs used by the lane heads are absent from the snapshot. Their
25 revisions refer to four lane fields. I recovered three from retained reducer inputs
with the offline Gerardus uploader, reproducing the immutable field IDs and keeping
the fourth from the Arrow snapshot. The two older recovered fields have 48,096 and
41,077 cells. The full field used by the current proposal heads has 65,733 cells.
The recovered fields and their input fingerprints are in the local evidence package.
The trial restore is held on four original proposal profile blobs that the source cell
references and the checked blob stores lack. Restore requires these exact profiles
and a selective import that retains the three current crossings and original lane IDs.

At Lombard–Laguna I checked all four saved spans in the public `2026-09-02T1758Z`
recording at 310 s, overhead at 90° and oblique at 42°. Google 3D scenery was on, with
normal occlusion. The north and east overlays were visible at both angles. The south
and west near ends were partly concealed obliquely. The eight JPEGs and their digests
are in the local `browser-evidence-20270102` review folder. The lane reconciliation,
source chain check and verified pilot snapshot are in the neighbouring `lane-recovery-20270102`
folder. Full export remains held where Arrow lacks the published lanes.

At Embarcadero–Bryant I repeated the two views at 533 s. The browser showed all four
northwest, eleven west and six southeast stripes with Google 3D scenery and normal
occlusion. The six images and their digests are in the same local browser evidence
folder. The two inland ends and the east waterfront access still need the measurements
in the field checklist.

## Approach screen

Directions indicate approach sides on the photo, with north up. **Visible** means paint
can be seen. **Partial** means an end, a divided span or its paint style remains uncertain.
**Unmarked in image** describes pavement at the date of the image. **Uncertain** includes
shadow, occlusion, ambiguous signals and imagery too coarse for a determination. Only the
explicitly saved approach and spans passed the two-source geometry review and readback.

| Survey and SFGIS node           | Approach screen                                                                                                                                | Clearance needed                                                                                                                                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1st–Mission · 24563000          | NE, NW, SE and SW uncertain. The tower obscures the NOAA view of the junction.                                                                 | Use another view or field returns. Review the manual pose.                                                                                                                                       |
| 3rd–Folsom · 24583000           | Visible paint on SE and SW. NE and NW are partial in deep shadow.                                                                              | The capture-level check did not corroborate the accepted manual pose. Recheck placement and shadowed edges.                                                                                      |
| Ashbury–Downey · 26215000       | NE Ashbury has continental stripes. One bar is visible at the Downey mouth. SW is uncertain in shadow.                                         | Check the [seven bands and recording shifts](#northeast-ashbury-at-downey) and resolve track `da` at the frontage.                                                                               |
| Broadway–Franklin · 26555000    | N, E and W visible. S is partial under shadow.                                                                                                 | Independently check the manual placement.                                                                                                                                                        |
| Broadway–Steiner · 26671000     | Summer imagery shows faint transverse lines on both Broadway approaches. The Steiner approaches and complete terminals remain uncertain.       | Neither tested start placed the Dec 9 recording reliably. Recover setup controls and check both street grades.                                                                                   |
| Bush–Powell · 24976000          | N, E, S and W show stripe groups. Some ends fall in shadow.                                                                                    | Check the shadowed limits and the accepted manual placement.                                                                                                                                     |
| California at Lyon · 26843000   | N, E, S and W visible. The W approach is partial under shadow.                                                                                 | Cross-source stripe comparisons are available. Check the [twelve east positions](#how-many-stripes-cross-the-east-side-at-lyon-and-baker) and add perpendicular control.                         |
| California at Baker · 26827000  | N, E, S and W visible.                                                                                                                         | N and S each match seven centres within 0.25 m. Check the [extra east stripe](#how-many-stripes-cross-the-east-side-at-lyon-and-baker) and the failed façade and separation checks.              |
| California–Steiner · 26633000   | N, E, S and W visible, with shadow at some ends.                                                                                               | South saved. Check the [other ends](#what-do-the-californiasteiner-drives-add) and low frontages.                                                                                                |
| Columbus–Broadway · 25321000    | E, W, NW and SE show paint. The northwest comparison resolves twelve shared stripes and leaves the terminal unresolved.                        | Match each component independently. Separate nearby junctions and partial 3DEP proposals.                                                                                                        |
| Columbus–North Point · 25573000 | **NW Columbus and east North Point reviewed extent saved.** SE Columbus and W North Point show partial groups.                                 | The east row keeps the documented gap open. Resolve the southeast junction terminal and the west approach. The seven-stripe comparison at Leavenworth belongs to a separate node.                |
| Embarcadero–Bay · 24881000      | NW Embarcadero group visible. The other Embarcadero side and Bay have partial groups near the rail and shoreline.                              | Distinguish street, rail and path spans. Review the manual pose.                                                                                                                                 |
| Embarcadero–Broadway · 24570000 | **SE bay-side Embarcadero, NW inland and west Broadway saved.** Street and waterfront-side continuations show partial groups.                  | Verify the remaining carriageway endpoints and rail boundaries.                                                                                                                                  |
| Embarcadero–Bryant · 23601000   | **NW and SE bay-side Embarcadero and west Bryant saved.** Inland spans and east waterfront access are unresolved.                              | Check measured ends and capture-window placement.                                                                                                                                                |
| Embarcadero–Folsom · 24545000   | **NW bay-side and inland, SE bay-side and southwest Folsom spans saved.**                                                                      | Check the [inland beam gap](#why-did-a-longer-recording-miss-the-inland-paint) and rail median independently. Keep the two carriageways separate when checking span boundaries.                  |
| Franklin–McAllister · 24467000  | N and E visible. W and S partial or shadowed.                                                                                                  | Verify endpoints and the manual placement.                                                                                                                                                       |
| Fulton–Divisadero · 26057000    | NAIP shows N, E and W. S is partial in shadow.                                                                                                 | Obtain ground evidence and verify manual placement.                                                                                                                                              |
| Haight–Divisadero · 26026000    | NAIP shows N, E, S and W.                                                                                                                      | Obtain finer evidence and verify the manual pose.                                                                                                                                                |
| Howard–6th · 23946000           | NE, NW, SE and SW show paint, with several ends in shadow.                                                                                     | Check both ends of the [northwest span](#northwest-howard-at-6th) and verify the manual placement.                                                                                               |
| Hyde–O’Farrell · 25145000       | **North Hyde, south Hyde and west O’Farrell verified and saved.** East shows paint.                                                            | Locate the [short southern terminal](#east-ofarrell-at-hyde) and check its relationship to the other seven stripes.                                                                              |
| Laguna–Eddy · 25964000          | [Two mobile passes](#what-did-the-mobile-passes-at-lagunaeddy-show) support 7 stripes on each of N, W, E and S. One southern stripe has a gap. | [Four exported with the shorter replay](survey-end-motion.md#what-did-the-regenerated-site-show).                                                                                                |
| Lombard–Broderick · 26976000    | **North Broderick saved.** South paint is visible. Vehicles obscure parts of the east and west groups.                                         | The broader pose evaluation and southern footprint miss the ground gate. Reconcile these before expanding coverage.                                                                              |
| Lombard–Laguna · 26722000       | **North, east, south and west verified and saved.**                                                                                            | All four spans cleared the full-rate footprint check.                                                                                                                                            |
| Marina–Broderick · 27014000     | **S Broderick and E Marina historical display saved.** W provisionally unmarked. North access unresolved.                                      | [West kerb and four approaches](marina-four-corner-registration.md#does-the-west-kerb-distinguish-the-placements). Verify both disputed ends.                                                    |
| Marina at Webster · 26795000    | SE and NW Marina spans and Webster mouth show paint. Tree and vehicle cover leave some ends partial.                                           | Check each road and access crossing against the in-view recording and manual placement.                                                                                                          |
| Marina at Beach · 26758000      | Paint visible at the Marina arms and across the Beach/Buchanan area. Lower Fort Mason and some divided ends uncertain.                         | Confirm which individual paths lie in the survey and bind their placement.                                                                                                                       |
| Pierce–Haight · 25999000        | NAIP shows N, E, S and W paint.                                                                                                                | Obtain finer evidence and verify the manual pose.                                                                                                                                                |
| Polk–Jackson · 25304000         | N, E, S and W show paint.                                                                                                                      | [East saved](polk-jackson-east-crossing.md). Check the [two frontages](#which-beams-reached-the-frontage), north gaps, short west bars and south limit.                                          |
| Scott–Clay · 26819000           | N, E, S and W show paint.                                                                                                                      | North saved, pre-bump only. [Check the east and south ends and western kerb](#what-do-the-four-approaches-show).                                                                                 |
| Union–Webster · 26666000        | The city sheet depicts four transverse pairs. Summer imagery shows E and W paint. N and S and the current endpoints remain uncertain.          | Confirm the Dec 9 location first. [Terrain favours Fillmore](bryant-lanes-and-frontage-review.md#independent-checks-on-the-five-recordings). Keep Webster’s markings separate from that capture. |
| Van Ness–Sacramento · 26536000  | N, E, S and W show markings. The divided Van Ness groups include separated spans.                                                              | Check the [three bundle versions and island ends](#three-placements-and-the-buildings-beside-them). Recover the public replay.                                                                   |

## Lombard–Laguna verified crossings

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

### East approach

The August 2022 NOAA image revealed the east crossing through the obstruction in the
February 2025 image. Fixed paint on the separate north crossing anchored the summer
image against April 2023 3DEP. Fourteen stripe centres agreed within 0.125 m. The curb
ramp produced a bright terminal response and was excluded from the paint. The canonical
placed scan contributed 362 returns in the measured footprint and had a 0.071 m p95
ground discrepancy, within the existing 0.20 m threshold. The accepted pose and served
bundle match the north crossing above. [August 2022 NOAA mosaic](https://www.fisheries.noaa.gov/inport/item/69582)

The checked outline includes a 0.329 m snap at one corner to the current curb reference.
Fresh readback matched the pinned snapped outline within 0.001 m in XY and reproduced
all fourteen strokes. The new feature is **gms:01M9SK8BM5904E8XR05D2Q18V8**, row
**gms:01M9SK8BMDXQKRMJC0Q48C0BN2**, request **0c5b9eba-2b16-515d-998a-31add924c706**.
The existing north row matched its earlier readback exactly. The combined local preview
showed 21 strokes once, with seven in the north-only baseline.

## Embarcadero–Folsom verified spans

The two saved polygons cover the bay-side portions of the northwest and southeast Embarcadero
approaches at city node **24545000**. The northwest inland crossing now has its
own saved polygon. The southwest Folsom group now has nine saved stripes.
The southeast inland and rail spans still need their own review.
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

### Northwest inland Embarcadero crossing at Folsom

The April 2023 3DEP intensity and the August 2022 and February 2025 NOAA images
agree on four bars. The initial Arrow placed-scan check inside the proposed footprint
gave a ground p95 discrepancy of 1.135 m across 70 returns. The span stayed in review
at that checkpoint.

Three later sections of the original recording, at 310, 860 and
1,090 s, measured ground p95 discrepancies of 0.120, 0.116 and 0.112 m across
53, 59 and 67 points within the polygon. They include between 12 and 17 pavement
returns within 1 m of each endpoint rail. The 580 s sample still contained
elevated returns and gave a whole-polygon p95 of 1.282 m. Class-2 3DEP ground
also supplied 12 to 19 samples at each photographed bar end, with p95
differences of 0.023–0.034 m against the Arrow surface.

The outline stops at the inland carriageway. Its uniform bars are 0.60 m wide
at 1.607 m perpendicular spacing. The fitted centres differ from the
corroborated ones by up to 0.030 m. The exact accepted record
`gms:01M629Z9NM9P4VS28V7FCWWY6S` scored 0.074 on the settled-background
fixed-edge comparison and at most 0.045 under the tested perturbations.
The reference bundle and the original bay-side rows stayed the same.

VelocityVisualiser saved feature `gms:01M9VT4VNJBQ6YHDXXD3K5PBEF`. A versioned
amendment set the measured outline and verified recipe on revision
`gms:01M9VT5WZMQFVF20QXDGA99M3V`. The canonical kerb snap moved one corner by
0.052 m as expected. Native and GeoJSON readback agree, with a maximum
difference of 0.000040 m from the predicted planar corners and 0.038 m in
draped height. The standard export contains all three spans and 20 stripes.
Its vectors SHA-256 is `88fb4de470b6b3cacfa6a78cd3914e4e038e667725899e103f0469998c20dd82`.
The matched oblique browser views show the inland bars on the carriageway
opposite the bay-side span, with the rail median between them. The full
original replay for the observed-vehicle building check is run
`fe14a1d7-4487-4a2d-ac08-e473da7308d9`.
Evidence is under `work/survey-registration-review-20261214/embarcadero-folsom`
on the LiDAR volume.

The public viewer's Google 3D tiles and the Arrow-backed local browser preview
were checked side by side at about 1:40 using the same camera angle. The
four inland bars fall on the short inland group, and the two bay-side groups
fall on separate carriageways on the corresponding sides of the junction.
Google's layer loaded on velocity.report. The loopback preview failed to
start a local imagery session. The visual check supports the span placement
and the reported counts come from the Arrow export. The tiles supply no
coordinates to the crossing recipe.
[Published reference](https://velocity.report/surveys/embarcadero-folsom/?recording=2026-09-03T2017Z#evidence)

The published building overlap `1t` was linked to the new recorder's trajectory
at 52.186 s by the exact sample time and sensor-frame posterior. The published
box centre projects 2.456 m inside the same Arrow footprint. All 198 observed
cluster centroids from the matching trajectory were outside the footprint. The
last observation at 49.886 s was 1.132 m outside. The predicted posterior first
entered at 51.087 s and reached 1.188 m inside at 52.286 s. The new replay
establishes coasted support for the published peak-overlap sample.

The full replay finished with 12,128 rotations and 41 background frames. The
stride-one web export retained all 12,128 rotations, with 49,929 observed and 20,795 coasted motor-vehicle
samples. The exact Arrow export supplied 15 usable building footprints. The
screen excluded 83 boxes without valid dimensions. Only `1t` at DataSF
footprint `201006.0000159` exceeded the 0.50 m boundary allowance. Thirty
coasted boxes exceeded it, peaking at 7.454 m² at 52.286 s. Fourteen observed
boxes exceeded it, peaking at 3.599 m² at 49.886 s. At the observed peak the
box centre was 0.327 m inside and its assigned filter measurement was about
1.13 m outside. Direct native VRLOG readback identified the same track in
all 44 flagged frames. None contained a retained foreground return within
the checked box and the part of the footprint beyond the boundary allowance.
The observed peak had 11 retained foreground returns in its box, all outside
that deeper part. This distinguishes the rendered box overlap from the
available evidence of the vehicle's extent. The visual overlap remains in
playback and stays in the release review. The exact preview reopened with the
three saved paint spans.

### Release comparison with the published replay

The release candidate preserves the published playback, placement, reference
features and seven lane features. It adds these three saved Arrow rows and
their uniform recipes.

| Span                           | Stripes | Width (m) | Pitch (m) | Arrow row                        |
| ------------------------------ | ------: | --------: | --------: | -------------------------------- |
| Northwest Embarcadero bay-side |       7 |    0.6875 |     1.634 | `gms:01M9TKR307N3PG1MVCZ1DT0AD5` |
| Southeast Embarcadero bay-side |       9 |    0.6875 |     1.688 | `gms:01M9TKR308BQ8WDXFRB3CCNFD9` |
| Northwest Embarcadero inland   |       4 |      0.60 |     1.607 | `gms:01M9VT5WZMQFVF20QXDGA99M3V` |

The widest spacing variation within each projected array is 0.001 m.
Every stripe corner is inside its crossing's footprint. The two-stage
readback verified the exact candidate vectors
`e4219b4be9168f6b37d44c90615254b51ab6da65fabc38273cf5d268abe5c211`.
The original scene vectors have SHA-256
`fe90317511f1f50cf0ac8e57f95b6c0505ef950781d69e8299a1b11ae2be0942`.

All 21 flagged boxes in the published stride-two scene match native stride-one
samples at the same time and frame, with the same posterior, dimensions,
orientation and box position. Fifteen match coasted predictions, including
the peak at 52.186 s after 23 missed associations. The six observed matches
have assigned centres 1.183–1.985 m outside the outline. None of their retained
foreground returns falls inside the deeper overlap. The same footprint appeared
in both geometry exports. The check attributes the observed overlap to the
box extent in these samples. The playback still displays the flagged boxes.

The screen ran again against the exact candidate and reproduced the two
`1t` cases, one for each support type. The candidate serves the same
three crossing geometries checked side by side with the published Google view.
The results and the native timestamps are under
**work/survey-registration-review-20261214/embarcadero-folsom/release-review-1t**
on the LiDAR volume.

The replay was `fe14a1d7-4487-4a2d-ac08-e473da7308d9`, with exported source
digest `05af1b62da2a93e41c05192bd2e46adb30ce829986ff9ae8df95120ed66524b3`
and vectors digest `88fb4de470b6b3cacfa6a78cd3914e4e038e667725899e103f0469998c20dd82`.
The numerical screen and per-file replay manifest are on the LiDAR volume
under `work/survey-registration-review-20261214/embarcadero-folsom`.

The replay was `fe14a1d7-4487-4a2d-ac08-e473da7308d9`, with exported source
digest `05af1b62da2a93e41c05192bd2e46adb30ce829986ff9ae8df95120ed66524b3`
and vectors digest `88fb4de470b6b3cacfa6a78cd3914e4e038e667725899e103f0469998c20dd82`.
The numerical screen and per-file replay manifest are on the LiDAR volume
under `work/survey-registration-review-20261214/embarcadero-folsom`.

### Southwest Folsom approach

The August 2022 and February 2025 NOAA orthophotos and the April 2023 USGS
intensity image show the same crossing across Folsom. Their half-contrast end
positions agree within 0.16 m. The September 2025 NOAA airborne survey corroborates
all nine centres within 0.072 m after the NAD83(2011) epoch correction. The shared
footprint keeps the stripe width at 0.64 m, the perpendicular pitch at 1.514 m and
the span at 3.36 m. The width and pitch are uniform across the nine stripes.
[NOAA airborne source](https://www.fisheries.noaa.gov/inport/item/80225)

Airborne ground at both ends of each stripe provided 9 to 19 samples per end
and per stripe. Their individual p95 differences from the Arrow surface were
0.103 to 0.140 m. In the original roadside capture, held-out windows at 79,
229 and 545 s had whole-footprint p95s of 0.098, 0.088 and 0.088 m. Both terminals
contain pavement returns in all three windows. Original roadside support is
sparse at some stripe ends. A group of overhead returns repeats 5.66 to 5.71 m
above the pavement at one terminal. The raw receipts retain those returns along
with the lower points and the isolated elevated pair at the other end at 545 s.
The crossing is historical display geometry.

The accepted pose remained `gms:01M629Z9NM9P4VS28V7FCWWY6S`. The footprint
follows the measured median width with the same small allowance at both outer
stripe edges. That fit stayed within 0.000006 m horizontally and 0.011 m
vertically through both the disposable check and the Arrow save. The existing
three crossing revisions matched before and after the edit. Arrow returned
feature `gms:01M9WMH2YBT39NP53N2CE9ZDKF` at revision
`gms:01M9WMH2YD4V4RBW8PB2WE2H0K` in independent RPC and GeoJSON reads.

The exact four-span export contains 29 stripes. Only crossing display data
differ from the previous published vector file. The same full-rate screen
rechecked 12,128 rotations, 49,929 observed vehicle samples and 20,795 coasted
samples. Its 15 building footprints and the source, times, depths and support
of the two previously reviewed case groups matched the prior screen.
The exact exported vectors SHA-256 is
`ddf8d2ac2decf4fb63873f1fed6cde96ac55672e217f9dcc1390b6b59ed1f173`.
The physical and browser receipts are under
`work/survey-registration-review-20261214/embarcadero-folsom` on the attached volume.

VelocityVisualiser reopened the original 79 s capture cut on the accepted pose
and displayed all four marks. The full survey replay supplied the separate
vehicle-footprint screen. The live viewer showed all 29 bars over Google imagery
at 00:01 once its cached vector file refreshed. Google imagery served as a visual
placement check. The deployed vector file matched the reviewed SHA-256.
[Live Folsom survey](https://velocity.report/surveys/embarcadero-folsom/?recording=2026-09-03T2017Z#evidence)

### Southeast inland Folsom approach and rail median

SFMTA's traffic striping sheet STR-7617.1, revision 17, depicts four bars on
the southeast inland carriageway. The May 2022 signal inventory shows four
there and draws the rail median hatching separately. The drawings support a
distinct inland crossing footprint. Their issue dates leave the current
stripe count and terminal visibility to the capture review.
[SFMTA striping sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/E_Streets/Embarcadero%2C%20The/The%20Embarcadero_str-7617.1%20%28Bryant%20to%20Washington%29.pdf),
[SFMTA signal inventory](https://safitwebapps.blob.core.windows.net/%24web/Signal_Inventory/Current_PDF/EMBARCADERO_FOLSOM.PDF)

April 2023 3DEP shows a continuous bright bar and several weaker stations.
Cars interrupt the available August 2022 view and shadow interrupts February 2025. September 2025 airborne ground confirms the dominant bar. The weaker
peaks shift across dates and across the measured width.
Two clear roadside windows at 229 and 545 s each place over 220 returns in
the candidate footprint with a ground p95 of 0.051 m. They give 36 and 15,
then 36 and 14, pavement returns near its two proposed ends. These counts
establish pavement beneath the footprint. Confirm each stripe and both paint
limits in a clear view to resolve the inland crossing; the rail median needs
its own evidence.

#### Why did a longer recording miss the inland paint?

At Embarcadero–Folsom the road falls between two laser channels across
part of the southeast inland span. Keep the four saved crossings and leave
the rail median separate. To check the inland paint, look for a clear,
dated view across the street. If another fixed scan is needed, retain the
original height and try a second, independently placed view about 10 cm
higher. Check both ends in the returns before leaving.

I reopened runs `b417f666` and `10715f01` in VelocityVisualiser at
`7de3a94a225d0681e48b94f79e9561d5ffdad9ef`. Both belonged to clip
`3a06421b-78de-4657-8a47-f49d77b5a7b9`. I selected its saved decision
`7FCWWY6S` in each run. Street Painter showed four marks with 7, 9, 4
and 9 stripes. **This recording** returned 81 tracks in 245 cells and
78 tracks in 493 cells respectively at the five-track floor. The runs
sample the same installation. The traffic layer cannot identify paint.
The published placement and compressed vectors matched Git byte for byte.
All four crossing objects matched the Arrow export, including the row IDs.

I searched all 2,183,019 packets from 3 September 2026. The six positions
below follow peaks in the April 2023 airborne intensity. They are search
bands. A stripe, a lane line and a pavement edge can all give a peak.
Only position 5 had a strong broad peak on both airborne dates and
roadside returns close to the mapped surface in both end bands.
Position 6 still gave a peak beyond the crossing.

The three roadside columns count individual returns within 6 cm vertically
of the Arrow ground grid. The final columns count **airborne ground points**
within 6 cm vertically of any nominal beam centre at the point’s horizontal
location, before checking for obstructions. The last column includes a
second hypothetical sensor position 10 cm higher. Count each airborne
point only once.

| Position | Station | First end | Interior | Second end | Ground points | Original height | Either height |
| -------- | ------: | --------: | -------: | ---------: | ------------: | --------------: | ------------: |
| 1        |    2.25 |         0 |        0 |          0 |           313 |               0 |           313 |
| 2        |    8.50 |         0 |        0 |          0 |           315 |               0 |           315 |
| 3        |   12.25 |         0 |        0 |          0 |           338 |               5 |           338 |
| 4        |   18.25 |    30,435 |    3,124 |          0 |           348 |             242 |           348 |
| 5        |   24.00 |     4,961 |  204,227 |     18,963 |           344 |             296 |           344 |
| 6        |   29.50 |        32 |      950 |          0 |           355 |             340 |           355 |

At the first three positions the median vertical distances to the nearest
beam were 10.3, 10.3 and 8.6 cm. All returns there within 18 cm came from
channels 20 and 21 (−2.372° and −2.712°). Increasing the 6 cm band to 10 cm
admits 132, 13 and 2,297 returns respectively. At 18 cm the counts reach
568, 1,587 and 5,368. The narrow band tests sampling sensitivity. These
counts cannot establish missing paint.

Raising the sensor **alone** would reduce the fifth position’s nominal
coverage from 296 to 105 points. The two heights together cover all 2,013
airborne test points in this calculation. The calculation omits beam
divergence, azimuth sampling, traffic, other obstructions and changes in
the road or the instrument. It gives no expected detection rate. At
[Bryant](#which-bryant-positions-need-a-side-view) the beams stopped well
short of the road of interest.

#### Repeating the Folsom beam check

Use the [Folsom pose and reference](#embarcaderofolsom-verified-spans)
with the published sensor-to-site matrix. SHA-256 fingerprints follow.

| Input                                                                | SHA-256                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Original Pandar40P capture, first packet at `1788466668154867000` ns | `b7a232e54c639e2fd79b886f8faf57ea578279fa09019123fd92873993296ce1` |
| Placement JSON                                                       | `a8fdd0a0eac5eef1e5e973740a428931ce7133f0394e167a1e515b0647747f4f` |
| Arrow ground JSON                                                    | `0f38932e75dbd555f0409b3fa369997830f2e3409f92e1889b0d0b451e76d5ae` |
| April 2023 3DEP site aerial binary                                   | `cc944c73d3c3bdcbeac4c5e446b1d00d5a20487b986a0d8f30fc5918dfc6c6a6` |
| September 2025 NOAA bounded cut, `20250927_01531148`                 | `c9c5e5e9ff29f8740e3a6220c720d8e6115e5ad80146a118ab2d6806f11533f3` |

Use the [Bryant packet corrections and grid convention](#repeating-the-bryant-sightline-check).
The last host timestamp came 1,212.737901 s after the first. In site east
and north metres start at (−62.407543575052, −88.709709690075). Add
(0.177992371009, 0.175682565591) per u and (0.192521588878, −0.159627974423)
per v. The station is u + 0.09 × (v − 14). Take absolute station differences
below 0.75, about 19 cm. The v intervals are [−1, 3), [4, 22) and [25, 29).
Keep fractional coordinates. Use single precision for roadside u, v and
vertical residuals, with strict height limits.

Use positive-intensity 3DEP class 2 points with flag mask 12 clear. For each
point find the site height of each beam at the same horizontal coordinates.
The dot product of the unit direction from the sensor with the sensor’s
up axis in site coordinates equals the sine of that channel’s elevation.
Solve for height, take the smallest absolute vertical difference from
the measured point and repeat after adding 0.10 m to the sensor height,
holding orientation fixed. Never apply this offset to the saved pose.

For a separate intensity check use the same 3DEP selection and unwithheld
class 2 [NOAA ground](#september-2025-airborne-reference-check). Convert
EPSG:6339 to the February crop grid from (553646.7943064085,
4182842.6987552284) m with 0.25 m columns east and rows south. The pixel
origin for (u, v) is (215, 316). The two pixel vectors are (0.70710678,
−0.70710678) and (0.77395730, 0.63323779). Add (−0.73, 1.81) to NOAA
(u, v) only. For a check away from the crossing, correlate the two mean
intensity grids over the rail refuges. At u between 32 and 82 and v between −74 and −43,
the best offset was (−0.73, 1.83). At u between 28 and 85 and v between
−32 and −4 it was (−0.72, 1.81). Both correlations exceeded 0.92. Use
half-unit grid spacing in u and v, smoothing the sums and counts separately
with a Gaussian of one cell standard deviation before dividing. Exclude
smoothed counts at or below 0.3 for 3DEP and 0.075 for NOAA. Interpolate
NOAA bilinearly and search within four units of zero on each axis.
The shift does not change the registration.

Keep points within 0.18 m of the grid. Take the median intensity within
half a station unit at quarter-unit steps from −3 to 37, using v from 3
inclusive to 25 exclusive. Use SciPy’s `find_peaks` with prominence 2,000,
distance 9 and width 2 in samples. Convert widths at 0.0625 m per sample.
At position 5 the April and September peaks were at
24.00 and 23.75 with widths at half prominence of 0.71 and 0.72 m.
The other five April peaks were 0.29–0.40 m wide. As a control, the four
saved northwest inland centres gave April widths of 0.70–0.76 m.
Use v from −99 inclusive to −80 exclusive there and station
u + 0.136 × (v + 89). At station 29.50 the April peak persisted across
v from 38 to 52. Widths describe the measured intensity profiles. The
evidence still cannot identify four painted stripes and both limits.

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
Marina site had no crossing rows at this checkpoint.

## Marina offline fixed-control follow-up

The public placement came from an isolated December review of the **same** scan and
capture as Arrow's current placement. Both accept records name capture
**02bd9343-7522-4131-8232-dfaba91f93ad**, scan
**sha256:faa926c078c96289ed256070a574d5a453176fafd99c150ea0ce74b080c97fbd**, and registration
**gms:01M65D1E071V2N3F69NYNXYWYQ**. The isolated review recorded the Arrow pose as its
expected prior revision, found the refinement on one early block, and scored seven
separate blocks before accepting it in the local review store. The public site still
serves the resulting local revision. The original Arrow and isolated review receipts
both name the 3DEP cut **sha256:4881cf62f0b0d8259e3816f4e5f2b19ac3a7904189c9f384a848359913e7b728**.
The cached aerial point file and its ground grid match the retained December hashes.
The current Arrow site serves bundle
**sha256:c1c083fcfcb2f8bfa9c93cdc5768d551c3c8fd41212f6faa63b0ab7d2fef8de6**, with a
different aerial source digest. The isolated result cannot be treated as a review of that
bundle.

The public transform moves the sensor 0.022 m east, 0.863 m south and 0.026 m up from
the live Arrow transform, with 0.925° of relative rotation. Both transforms were applied
as frozen candidates to the same original 60 s and 160 s LiDAR packet windows. There
were 33,360 recurring 0.16 m sensor-frame voxels before feature selection. Reference
lines came from the independently measured 3DEP returns at fixed rail, kerb and
frontage patches selected from the published aerial imagery and the height slices.
The west patches were controls and the east patches were spatial hold-outs. No paint
returns or pose re-fitting entered this comparison. Both poses used the same returning
samples for a patch. The table gives median absolute lateral distances in metres
at 60 s and 160 s.

| Fixed patch          | Role     | Arrow         | Published     |
| -------------------- | -------- | ------------- | ------------- |
| West seaward rail    | Control  | 1.155 / 1.170 | 0.290 / 0.290 |
| West frontage        | Control  | 1.646 / 1.623 | 0.079 / 0.088 |
| East seaward rail    | Hold-out | 0.231 / 0.233 | 0.193 / 0.192 |
| East waterfront kerb | Hold-out | 0.301 / 0.305 | 0.140 / 0.109 |
| East frontage        | Hold-out | 0.669 / 0.668 | 0.059 / 0.059 |

The east rail has a smaller median under the public pose and a larger p95. The p95s
are 0.447 and 0.449 m under Arrow and 0.660 and 0.646 m under the public pose. The
west kerb had too little independent reference support for a score. The attempted
nonparallel Broderick edge had no recurring sensor returns in its fixed patch. The two
frontages and the east kerb favour reviewing the public transform. These results leave
the perpendicular constraint and some tail residuals unresolved, and neither candidate
has a new full-pose acceptance result on the current bundle.

The next approval should use the exact scan and current Arrow bundle in a disposable
copy. Compare the frozen current pose with the recorded local candidate against the
same windows and independent fixed targets in both street directions. Require a usable
nonparallel held-out patch and the existing registration gates before a reviewer
uses the current row as the expected revision for a canonical review. Recover the
original draped crossing ends or measure the disputed ends independently after
placement review. Arrow now carries the two exact historical display recipes. The measured
paint ends still require this independent review.

The [four-corner comparison](marina-four-corner-registration.md) recovered the
exact scan. Its four groups of recurring returns miss the airborne centres by
0.042–0.101 m on the published placement and 0.978–1.262 m on Arrow. The east
rail still gives mixed results. Review the published placement first on the
complete current bundle. Keep the two historical patterns pending physical review.

The [west Broderick kerb](marina-four-corner-registration.md#does-the-west-kerb-distinguish-the-placements)
also favours the published placement at corresponding positions along the street.
The [other approach checks](marina-four-corner-registration.md#what-did-the-other-two-approaches-show)
found no repeated west pattern. Keep the north access open. On the east,
[the same beam in 55 windows](marina-four-corner-registration.md#which-marina-stripes-can-the-recording-distinguish)
favours moving stripe nine. The last two stripes still lack a reliable common fit.

### Marina paint and surveyed control leads

The [city's 2024 and 2025 aerial views][city-aerials] show the peninsula-side striping
across Broderick and the crossing east of the junction on Marina. On the **west approach**
on Marina, the city imagery shows a stop bar and clear pavement between it and the
junction. That approach is unmarked in those views. Its September 2026 condition remains
unverified. The 2024 image gives the clearest view of the two existing patterns. The city
viewer gives the image year. Flight date and layer reuse terms remain unconfirmed, so use the images for
visual corroboration. The two saved historic Arrow rows preserve the 19-stripe public
pattern. Its physical stripe ends and the translation between registrations remain open.
The [2013 West Harbor project material](https://sfrecpark.org/DocumentCenter/View/7204/Community-Meeting-1-Presentation-09-26-2013-PDF)
covers the correct corridor and supplies older photos and a planning layout. The
[2026 BCDC filing](https://www.bcdc.ca.gov/wp-content/uploads/sites/354/2025/12/Agenda-Item-8-Applicant-Presentation-1.pdf#page=18)
depicts proposed waterfront work. The pavement and façade comparison still needs
independently measured fixed controls in both directions.

At the Beach–Buchanan node of Marina–Webster–Beach, city striping sheets
[STR-6273][buchanan-striping] and [STR-6619][beach-striping] distinguish the divided
Beach spans, the south Buchanan span and the longer spans on Marina. The 2024 aerial
view corroborates those distinct groups, with vehicles partly covering some ends.
Signal sheet [E-2.0][beach-signal], revision 1 dated 2 April 2013, identifies the islands,
pedestrian signal poles and the underlying Bureau of Engineering field survey
**2011-82**, dated 9 February 2011. That survey is a lead for independent fixed control.
The signal sheet and striping sheets give different levels of detail and carry different
revision dates. Use the original surveyed controls and confirm they were present in the
2026 capture before rechecking the accepted placement. The existing airborne and
roadside comparison found seven visible curb-step sections out of 19 tested at this node,
with zero corroborating roadside steps, and held-out ground p95 of 0.359 m at 930 s
from 133 common samples. The crossing extents remain held for placement. The other
Marina–Webster node requires its own fixed controls.

The [drive past Beach and Buchanan](beach-buchanan-drive.md) subsequently
confirmed the seven kerb sections in the middle window and identified a
second three-bar span at the island. Both spans remain pending. The fixed
sensor missed both footprints and the measured paint ends vary with the
intensity threshold. Keep the two published lanes.

The four inspected drawings and their fingerprints are on the LiDAR volume under
`work/survey-registration-review-20261214/city-striping-review/ashbury-and-beach-20261215`.

[buchanan-striping]: https://safitwebapps.blob.core.windows.net/$web/Striping%20Drawings/B_Streets/Buchanan%20st/Buchanan%20st_Str-6273%20%28Bay%20st%20to%20Beach%20st%29.pdf
[beach-striping]: https://safitwebapps.blob.core.windows.net/$web/Striping%20Drawings/B_Streets/Beach%20st/Beach%20st_str-6619%20%28Baker%20St%20to%20Buchanan%20St%29.pdf
[beach-signal]: https://safitwebapps.blob.core.windows.net/$web/Signal_Inventory/Current_PDF/BEACH_BUCHANAN_MARINA.PDF

## 3rd–Folsom capture check

The 3DEP proposal and NOAA imagery both show the southeast crossing. Arrow's accepted
manual pose **gms:01M69HBF9Y6CS46MT2C3Y1YDZX** has no recorded numerical fit gates. Applying
it to the original 3 September 2026 PCAP gave reflectivity correlations of −0.052 and 0.033
against the 3DEP paint at offsets 60 s and 160 s. The strongest tested local offsets differed
between intervals and neither exceeded 0.20 correlation. The crossing footprint included
vehicle-height returns in both samples. The paint check used the same ground proximity filter
across offsets. This test leaves the capture placement unresolved and the approach unsaved.

The current Arrow bundle
`sha256:1307486da387b0a707ceb488318f6fc9183ca8d44f6bc3b05eb3f0402e27cdbc`
differs from the bundle named by the accepted record. The current bundle and model
were read before and after retrieving 3DEP controls. The pose and capture stayed
fixed. The comparison used returns present within 0.20 m in both original windows.
Ground samples were compared to a classified 3DEP ground return within 0.30 m
horizontally using direct nearest-point differences. Results are grouped by
sensor-relative direction.

| Ground sector | 60 s (m) | 160 s (m) | Matched returns at 60 / 160 s |
| ------------- | -------: | --------: | ----------------------------: |
| East          |    0.670 |     0.603 |                 1,259 / 1,286 |
| North         |    0.150 |     0.151 |                 4,441 / 4,706 |
| West          |    0.081 |     0.114 |                 8,256 / 8,789 |
| South         |    0.232 |     0.249 |                 7,766 / 7,932 |

The independent low vertical surface screen used 4,283 reference returns.
Its two best-sampled normal sectors had perpendicular p75 residuals of
0.140 and 0.136 m at 60 s, and 0.142 and 0.135 m at 160 s. Moving the pose
0.60 m north, south, east or west raised those two sector residuals above
0.39 m. The fixed pose has good support along those frontages, while the
east and south ground tails and the less sampled vertical surfaces remain
unresolved. The bounded reference, residuals and frozen pose perturbations
are under
**work/survey-registration-review-20261214/3rd-folsom**.

### Construction and capture-date follow-up

The city's STR-8015 sheet depicts three continental crossings at Third and
Folsom. The 2026 streetscape signal sheet ET-13.1 depicts the added fourth
crossing and records a 15 October 2026 signal switchover. The September 3
capture precedes that switchover. Public Works reported corridor resurfacing
complete in October, with island railing work still under way at Third.
Keep the plans attached to their construction periods. The October record
does not give the installation day for the individual stripes.
[SFMTA striping sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/02_Numbered_Street/3rd%20st/3rd%20St_Str-8015%20%28Market%20St%20to%20Folsom%20St%29.pdf),
[Public Works signal sheet](https://safitwebapps.blob.core.windows.net/%24web/Signal_Inventory/Current_PDF/03RD%20ST_FOLSOM.PDF#page=1),
[Public Works construction status](https://sfpublicworks.org/index.php/FolsomSOMA)

The independent 31 August 2025 airborne crop gives nine buffered southeast
stations with stronger central intensity on the April 2023 stripe line than
on the road beside it. The tenth station has lower central contrast, and the
near end also favours the adjacent band. The two ends of all tested stations
have ground p95 between 0.070 and 0.124 m in the aerial crop under the frozen
placement. The dated samples still leave the terminal and capture-epoch paint
in review. [NOAA airborne survey](https://www.fisheries.noaa.gov/inport/item/80225)

The same two original windows were also checked against the 2025 classified
ground, within 0.30 m horizontally after the reference epoch correction.
The west sector repeated the strongest fit, with p95s of 0.161 and 0.178 m.
East gave 1.461 and 1.329 m from 1,053 and 1,094 matches. North gave 0.292 and
0.283 m, and south gave 0.331 and 0.345 m. The city resurfacing and added
crossing make the dated surfaces important. The evidence still leaves
placement at the east and south approaches open.

Three further capture windows at 101, 196 and 375 s had no moving-track
obstruction flagged along the expected endpoint sightlines. The exact
footprint still gave whole-patch ground p95s of 1.593, 1.663 and 1.682 m.
The near-ground subsets supplied 1,136, 1,187 and 1,111 returns. Of the
19–20 stripe or end bands with at least three returns on and beside the
candidate stripe, only seven to eight had positive contrast. The two
outer stations' far bands lacked enough paired returns in all three windows.
Keep the southeast approach unsaved until its capture-era marking and ends
can be located on the independently checked road surface.

## Columbus–North Point east-approach follow-up

The two NOAA dates and 3DEP support nine east-approach stripes across their measured
ends. Two short capture windows provide additional paint evidence for the intervening
gap. The gap had median normalised intensity 0.316 and 0.278, with adjacent pavement at
0.141 in both windows. The Arrow placed-scan check on 457 returns within the full
crossing footprint still gave a 1.018 m p95 ground discrepancy against the 0.20 m
review threshold. One short field window was clear enough to give 0.101 m. The
other gave 1.521 m with returns above the road. Review the clear capture window and
the source of the elevated returns in the full placed scan before approving the span.
Seven later-reviewed original capture windows supplied an independent check of
the pavement. The test used the low height recurring across different windows in
0.4 m plan bins and scored it against the reference after selection. The recurring
surface gave 0.102–0.113 m ground p95. The original readback mixed elevated points
with the pavement. Two complete-window ground checks at 160 s and 360 s gave
0.103 m each before selection. The newer windows had sparse or missing
recurring ground returns near the first two optical stripes.

A 23 m query of class-2 USGS 3DEP ground returns supplied 10 to 16 samples at
each end of those first two stripes. The p95 difference from the Arrow ground
surface was 0.055–0.082 m across the four end patches. This checks the surveyed
surface at the historic painted ends. September 2026 paint evidence remains
sparse at the occluded ends. Arrow's exact accepted pose
`gms:01M678THXY2V5KK866E61J4353` had ground p95 0.081 m, façade p75 0.176 m and
hypothesis separation 1.251. The current export's fixed edge check scored 0.023
at that pose and at most 0.016 for the six tested perturbations.

The April 2023 3DEP intensity and August 2022 NOAA image resolve eight full
bars. The February 2025 NOAA image corroborates the gap and the visible bars
outside shadow and vehicles. The eight clear centres share a 1.684 m
perpendicular step with a maximum centre difference of 0.202 m. Each white bar
is 0.80 m wide and spans 6.105 m on plan. The third grid station is visibly
unpainted in the dated imagery. The fitted outline omits the last diagonal line
where the east span meets the adjoining southeast crossing. The last line's
ownership and terminal remain open.

The reviewed extent was drawn in VelocityVisualiser as feature
`gms:01M9VRB5BZ775KT8X7XVBTKJX8`. Its initial vertices differed by up to 0.961 m
from the measured corners. The disposable save verified the measured corners
and the eight-stripe pattern first. A versioned amendment then set the exact
measured corners and paint on Arrow. Native and GeoJSON readback agree on
revision `gms:01M9VRC3BBBBSGG32YXSZPQBRE`. The maximum residual was 0.000003 m in
plan and 0.059 m vertically after the server's drape. The northwest row
remained at `gms:01M9TKR1EAN33C7F4M81KDTDXH`.

VelocityVisualiser reopened both rows and displayed the east gap. The standard
export renders 13 northwest and eight east stripes, with vectors SHA-256
`99723e7876e38b79c1e251de9b4e691cff18ffe4217ab2f9e95786a8e4e8e828`.
The overhead and oblique browser comparisons used published Google 3D imagery
for visual context.

The North Point full-rate replay `ce3e0c3f-5c61-4f70-814a-52299cd8b85c` has
11,037 frames and VRLOG SHA-256
`370cdb0d4bd111f4ba9bfb076b352bc1683defa3825529adea48939548cce6d0`.
The screen tested 32,541 observed and 6,881 coasted vehicle samples against
140 usable Arrow building footprints at this placement. It excluded 16 boxes
without positive dimensions and two invalid polygons. All six observed cases
and all eight coasted cases beyond the 0.50 m boundary band involved the same
source footprint, `datasf:ynuv-fyni/201006.0004753`. These are overlaps with an
exported footprint. This part of the web release requires local wall and
track-support review.

| Observed track | Peak overlap time (s) | Samples | Peak overlap area (m²) | Deepest box centre (m) |
| -------------- | --------------------: | ------: | ---------------------: | ---------------------: |
| `3`            |                 2.775 |      54 |                  1.280 |                  0.000 |
| `4q`           |                58.275 |       6 |                  0.526 |                  0.000 |
| `9i`           |               117.374 |      12 |                  3.441 |                  0.000 |
| `fj`           |               239.575 |      10 |                  6.218 |                  0.474 |
| `11k`          |               652.974 |      13 |                  3.149 |                  0.000 |
| `1py`          |              1086.873 |      11 |                  4.468 |                  1.682 |

Each case was checked against the three closest original packet scans at
10 Hz. Within the buffered track box and footprint interior, rarely occupied
voxels contained 0–1 returns for `3`, 0–2 for `4q`, 56–59 for `9i`,
11–42 for `fj` and 27–42 for `11k`. For `1py` they contained 70, 35 and
zero returns in order. The boxes on `3` and `4q` mostly extend over the
footprint without corresponding returns on that side. Voxel differencing can
also retain scene edges, so the other cases need the actual low wall or
driveway geometry and the tracker’s measurement assignment. Arrow marks this
building as changed since the 2010 source. Its corresponding published
wall surfaces are inferred, and the current reference supplies no observed
wall plane identified with this building. Browser review at 240 s and 1,087 s
could not resolve that boundary. The North Point release check remains open.

A timestamp and position join against the same VRLOG's filter sidecar matched
both export IDs to unique recorded tracks in all 28 samples reviewed near the
two incidents. Every matched posterior position agreed with the web rows
within 7 mm. Direct native VRLOG reads corroborated the track IDs, sample
times and observed or coasted support for all 28 frames. Neither review
window retained the corresponding assigned cluster point list in the VRLOG.
For track `3`, all 14 observed cluster centroids lay 0.539–0.826 m
outside the exported outline. The large box occasionally extended over that
edge. For `1py`, eight consecutive observed cluster centroids lay 0.577–1.226 m
inside the outline from 1,086.173 to 1,086.873 s. At the deepest box sample the
cluster observation lay 0.986 m inside. The following six retained samples
coasted. This confirms an overlap in the observed cluster evidence itself.
The public Google tiles show the crossing locations from above near 18:07.
The ground-level wall or opening at the southeast frontage remains obscured.
Keep both cases in the release review.
[Published reference](https://velocity.report/surveys/columbus-north-point/?recording=2026-09-02T1853Z#evidence)

The planning packet identifies lot 0028/014 at 1255–1275 Columbus Avenue and
shows a proposed garage opening on Columbus Avenue. It gives a specific
frontage to compare with the capture. The filed sheet predates the survey and
its proposed opening requires capture-era verification.
[San Francisco Planning ground-floor submittal](https://default.sfplanning.org/meetingarchive/planning_dept/commissions.sfplanning.org/cpcpackets/2008.0723V.pdf#page=5)

On the frozen replay and placement, `1py` carries the pedestrian label at
1,085.674 s and the car label at 1,085.976 s. At 1,086.873 s the box is 5.61 m
long and 0.88 m wide, and its reported speed is 0.44 m/s. The measured returns inside the footprint are
real. The label change and loss of observations leave the physical object
and the garage hypothesis unresolved. Track `3` stays nearly stationary over
the inspected window and its centre stays outside the mapped footprint at
the peak box-overlap sample. Keep both cases in the release screen while
checking the frontage and original tracker assignment.

The City approved the Columbus Avenue curb-cut variance on 12 May 2011. DBI
marked demolition permit `201311071431` complete in September 2016 and the
replacement building with parking, permit `201306149565`, complete in February 2019. The flagged DataSF row cites 2010 LiDAR, which predates the demolition.
The permitted garage and the change in building explain why the old roofprint
needs a capture-era wall check.
[Planning Commission minutes](https://default.sfplanning.org/meetingarchive/planning_dept/sf-planning.org/index.aspx-page=2865.html),
[DBI demolition permit](https://data.sf.gov/resource/i98e-djp9.json?permit_number=201311071431),
[DBI replacement permit](https://data.sf.gov/resource/i98e-djp9.json?permit_number=201306149565)

Two September 2025 airborne passes returned no pavement or low façade samples
within the tested band at the `1py` assigned-measurement station. The nearby
upper returns leave the opening below unresolved. `1py` and track `3` also fall
in separate along-frontage bands, so track `3` cannot serve as ground evidence
for `1py`. Both retain their original case dispositions. A dated ground view
or surveyed low façade with the garage jambs, paired with the retained packet
returns, is still needed to resolve the release hold.
[NOAA airborne survey](https://www.fisheries.noaa.gov/inport/item/80225)

The original capture, measured controls, source hashes and readback evidence
are under `work/survey-registration-review-20261214/columbus-north-point` on the
LiDAR volume.

### Which North Point stripes repeat on the drive?

Keep the third position on the east crossing blank.
At station 4.30 m the mobile profile had bright ends at −3.05 to −2.58
and 2.63 to 2.89 m, with no continuous bright interior. The
[drive past the frontage](bryant-lanes-and-frontage-review.md#what-does-the-drive-past-north-point-show)
helps distinguish two other groups. Neither has verified ends for a new
save. The following stations locate tests in the two recordings.

Use the drive, pose and ground grid [identified here](bryant-lanes-and-frontage-review.md#frozen-inputs-for-the-north-point-drive).
Use 735–745 s in the corrected mobile frame. Keep returns within 0.18 m of
bilinear ground. For each approach write site XY in metres as the origin
plus u times the first vector and w times the second. These oblique axes
run across and along the stripes respectively.

| Approach           | Origin          | Across          | Along           |
| ------------------ | --------------- | --------------- | --------------- |
| West North Point   | (−80, −61)      | (0.765, −0.644) | (0.988, 0.154)  |
| Southeast Columbus | (−60, −74.5)    | (0.994, 0.090)  | (0.757, −0.653) |
| East North Point   | (−54.2, −57.13) | (0.765, −0.644) | (0.983, 0.188)  |

Use 0.05 m bins with intensity at least 68 for bright returns. Smooth
bright and total counts separately with Gaussian standard deviation
0.065 m across and 0.090 m along. Require more than one smoothed return,
a majority bright and at least 0.15 m of consecutive bins. Interpolate
the half-height crossings. Test centres at w = −1 ± 0.18 m, taking a single
band wider than 0.40 in u within 0.45 of each test station. For ends use
u within 0.32 of each station and scan w from −7 to 6 m. The across scan
starts at −3 m and ends at 24 m.

- **West.** Test u = 0.70, 2.68, 4.60, 6.98, 9.34, 11.50, 13.50, 15.45 and
  17.48 m. The first five seconds supported nine centres, the last five
  only positions 5–9. In the full pass the first three profiles broke into
  several parts. Positions 4–9 had continuous bright runs of 3.93–4.06 m.
  At threshold 78 only six centres survived the full pass. At 58 all nine
  survived but position 9 extended nearly a metre farther. Check both ends
  at the first four positions and the adjoining line at the ninth.
- **Southeast.** Test u = −1.20, 0.76, 2.76, 4.50, 6.76, 9.05, 11.34,
  13.60, 15.50, 17.62 and 19.69 m. All eleven centres repeated in both
  halves. The first bright run measured 4.42 m and the eleventh 7.71 m.
  The sixth profile broke between w = 0.31 and 1.01 m. Within 0.40–0.90 m
  only 15/187 returns were bright in the first half and 5/23 in the second.
  Thresholds 58 and 78 also left a break. At u = 21.80 m there were several
  bands near the shared end. Check that junction and the break before
  choosing the count and extent. A single equal-length group misses the
  ends.

Fit an intercept and equal pitch in u to minimise the largest perpendicular
centre error, keeping the along vector fixed. Convert errors in u to metres
by multiplying by the absolute determinant of the two vectors divided by
the length of the along vector. On the full pass the best maximum error
was about 0.21 m west and 0.23 m southeast. These are checks on one section.
The two halves share the same drive and alignment.

As a separate check, sample 54 stationary quarter-seconds at 20 s intervals
from 20 through 1,080 s after the first packet (24,290 packets). Use the
same ground band and station widths. On the west, for −2.90 < w < −0.50 m,
positions 1–4 had median intensities 67, 56, 51 and 30. Each sampled only
one or two laser channels. Position 5 gave 48 and positions 6–9 gave 81–92. On the
southeast, within |w| < 1.88 m, all eleven medians were 76–143. At the
shared end 82% of the returns were bright, but so were 43% at offsets
0.67–1.10 m either side in u. This supports the presence of paint without
settling which span owns it. No change to the two saved rows or public
export followed.

## Embarcadero–Bryant northwest bay-side span

The April 2023 3DEP ground-intensity raster and August 2022 NOAA imagery independently
show four stripes between the painted limits at node **23601000**. The February 2025
image corroborates three stripe centres and both ends. A vehicle obscures the fourth
comparison in that image. Seven control samples west of the target supplied the optical
shifts. The summer centres and limits agreed with the 3DEP references within 0.121 m.
The usable winter stripe centres were within 0.081 m and its limits within 0.124 m.
The footprint covered 45 placed scan returns with 0.103 m ground p95. The published
placement's wall and kerb check used 8,000 samples and scored 0.083 at the pose versus
a maximum of 0.037 under the tested shifts and turns. Gerardus's broader ground p95
was 0.122 m. Its façade p75 had insufficient support.

This historical display uses **0.75 m** wide stripes at **1.552 m** perpendicular spacing.
The fit passed in a disposable Street Use store. The canonical kerb snap moved one
corner by 0.489 m, as predicted from the current snap targets. Every rendered stripe
still fits inside the snapped outline. Fresh native and GeoJSON readback matched the
saved row. The standard browser rendered one four-stripe mesh.

- Arrow cell **80858070d** and pose **gms:01M684AR57ZPDAHJKC6ZTABDS8**.
- Served bundle `sha256:5df028544b06cb0e5e27545cfb480eddf50a4a61040d7f3f9425472e02117e8d`.
- The 3DEP reference cut was
  `sha256:d61eb535b6ad978f3d7c9e8bb27da3b16112b4154756bc167ba2db490416f7db`.
- NOAA crop fingerprints were
  `sha256:c3d6aa11eb4a21fe665b3771b8169f9aafff93b0dad59dc0aeb601665d695c11` for August 2022
  and `sha256:ef6de9fc047e8508970386a6710af76f9d2f573cbb9eb4a412ccf778f4c764a5` for February 2025.
- Feature **gms:01M9V42042T5C3CK28VNJ5Q987**, revision **gms:01M9V42057FWPFKE2C2QNRX2K2**.

### West Bryant crossing

April 2023 3DEP reflectivity and August 2022 and February 2025 NOAA imagery show
the same eleven-bar ladder with two painted rails. The optical alignment used
four bands and rails in the separate bay-side crossing. The complete west
crossing was held out of that alignment. The largest stripe-centre discrepancy
from 3DEP was 0.155 m in August and 0.214 m in February. Both painted rails
matched within 0.111 m in August and 0.018 m in February over the two checked
halves. The width is 0.75 m and the perpendicular pitch is 1.579 m.

The original September 2026 recording supplied four eight-second samples in
the same accepted pose. Over the entire west footprint, ground p95 was
0.073 m from 102 returns at 120 s, 0.063 m from 433 at 780 s and 0.088 m from
106 at 1,040 s. At 420 s the whole-footprint p95 was 1.263 m from 139
returns, and the 58 returns recurring across other windows had p95 0.084 m.
The sensor samples establish the local placement on the observed road. The
independent dated aerial sources carry the far paint ends, which this capture
did not reach.

The four corners were entered and saved in VelocityVisualiser under the
accepted pose `gms:01M684AR57ZPDAHJKC6ZTABDS8`. The native snap moved the
outline by at most 0.277 m from the measured candidate. The checked recipe
fits the snapped outline. The feature is `gms:01M9VJMPHK8CCAPMT9J074ZDG6`,
first saved as `gms:01M9VJMPHQJEWEM2DJTFQCY334` and now at revision
`gms:01M9VJQ5SA8VM1KA3PHVPWDPWK`. The Arrow registration and the older
northwest crossing matched the before readback.

VelocityVisualiser reopened both rows and showed the eleven even stripes inside
the selected west outline. The local web export reads both Arrow rows against
the same base recording and renders all fifteen stripes. The oblique browser
comparison with the published Google backdrop showed both spans in the expected
approaches. All distances above come from the original packet capture and the
independent dated sources. Local receipts are under
**work/survey-registration-review-20261214/embarcadero-bryant** on the attached
LiDAR volume.

### Bryant full-rate release check

Run `248883d2-d569-44f9-83f1-8ed74846f20d` replayed the original 3 September
capture under the pinned Bryant placement. The original PCAP SHA-256 is
`03e10c86b718f068c8733559b1020b56a4e7ae1ec0361529f4fb19e75090fdf3`.
The stride-one VRLOG SHA-256 is
`3730da50fd91b1d0724c5f71745d1c5cb80e19c9444fbd29127a3114de053d35`.
It exported 13,625 rotations, with 69,207 observed and 29,041 coasted vehicle
samples. The screen used 17 building footprints and excluded 310 boxes without
usable dimensions. No observed sample reached the 0.50 m interior allowance.

| Coasted track | Overlap frames | Peak area (m²) | Deepest box centre (m) | Peak frame time (s) |
| ------------- | -------------: | -------------: | ---------------------: | ------------------: |
| `30e`         |              3 |           1.42 |                  0.000 |             552.551 |
| `3lx`         |              3 |           1.89 |                  0.000 |             663.046 |
| `3tq`         |              5 |           1.52 |                  0.054 |             710.545 |

All 11 overlaps concern the same DataSF footprint `201006.0001722`. The
native frames show 20–24 consecutive missed associations. None has any
retained points inside the relevant box. The six overlaps in the existing
stride-two public playback match these native-rate cases at the same source
timestamp, centre, orientation, dimensions and speed. This identifies the
public samples as predictions in the matching rerun. The predicted boxes are
still present in the playback and the screen keeps their overlap counts.

The exact candidate uses the four northwest bay-side and eleven west Bryant
stripes from the two checked Arrow rows. The published replay and its three
reviewed lane features retain their existing decoded values. The candidate
vector SHA-256 is `43198cb3369562bc96e419c7607787e2aec35500011fc2205dc502d4e1ff224a`.
The exact vector reproduced the coasted cases, with zero observed overlaps.
The overhead local view and published Google imagery showed both groups in
the corresponding crossing corridors. The browser inspected through and turn
windows near 1:07, 3:49 and 8:39. The full-rate observed movement samples
included `d9`, `1e7` and `2u9` on the two Embarcadero sides and the Bryant
approach. Browser replay near 11:50 also exposed the edge around the last
predicted case. Those checks covered the two earlier crossing groups.

### Southeast Bryant bay-side crossing

The April 2023 USGS 3DEP returns locate six stripe centres between two painted
rails at node **23601000**. Independent comparisons with the August 2022 and
February 2025 NOAA orthoimages held out this crossing and used five controls on
the northwest bay-side span. The maximum stripe-centre differences were 0.097 m
and 0.070 m. Rail differences reached 0.116 m and 0.214 m. The August 2025 NOAA
Bay–Delta airborne returns corroborate the six central intensity peaks and give
0.142 m ground p95 across 553 samples. The dated evidence supports historical
display. The original roadside capture has sparse paint returns at the far end.
[City striping sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/E_Streets/Embarcadero%2C%20The/The%20Embarcadero_str-7617.1%20%28Bryant%20to%20Washington%29.pdf),
[NOAA airborne survey](https://www.fisheries.noaa.gov/inport/item/80225)

Four of six original 5.5-second packet windows supported the pavement at
accepted record `gms:01M684AR57ZPDAHJKC6ZTABDS8`.

| Window centre (s) | Returns | Ground p95 (m) |
| ----------------- | ------- | -------------- |
| 165               | 226     | 0.054          |
| 172               | 1,669   | 2.361          |
| 442               | 202     | 0.062          |
| 524               | 4,035   | 2.776          |
| 576               | 211     | 0.064          |
| 1,018             | 271     | 0.053          |

The two larger-error windows contain elevated returns. The fitted crossing
uses 0.588 m stripes, 1.550 m perpendicular spacing and a 6.431 m common span.
The disposable store and Arrow agreed at 1,743 pavement probes. The returned
outline moved less than 0.001 m horizontally and up to 0.025 m vertically after
draping. The footprint check passed after the save. Fresh gRPC and GeoJSON
reads returned feature `gms:01M9X9X2GD5YHB6JT3Q7W13CH4` at revision `gms:01M9X9X2GGGZ404HVP61NA6XEW`.

The export fingerprint is
`66808926014c7c422f93d85d02c506aa1f2614b308a223d4f74bf307d53aca22`.
A stride-one replay of 13,625 rotations and 69,207 observed vehicle samples
reproduced the earlier three coast-only footprint overlaps. Zero observed
boxes reached the 0.50 m interior allowance. The original two crossing
groups and the decoded non-crosswalk vectors compare equal.

## Lombard–Broderick north crossing

At city node **26976000**, the April 2023 3DEP intensity and February 2025 NOAA image
match all eight stripe centres within 0.125 m. The August 2022 NOAA view also shows
all eight bars and their ends. The 3DEP edge fits bound a skewed footprint.
The saved display uses **0.76 m** wide stripes at **1.518 m** perpendicular spacing.

The whole-site pose evaluation gave a ground p95 of 0.299 m. At the crossing, three
separate five-second capture samples at 160 s, 260 s and 360 s had 199, 196 and 210
placed returns. The ground p95 was 0.067 m in each window. The 60 s sample included
elevated returns and gave 1.520 m. The public wall and kerb comparison used
8,000 samples and scored 0.054 at the named pose versus a maximum of 0.039 at the
tested shifts and turns. These measurements support the north span at the existing
pose. The south and adjoining arms require independent placement checks.

Arrow retained pose **gms:01M65C8GPFW8M1PEW4F9M54TZY** and bundle
`sha256:104f88c95df19da2400567ee124de766644057da1eca173930b0f9a63425ec6e`
at cell **808580d49**. The saved feature is **gms:01M9V4NG31HF6AQNMYX2VQKZ20**, revision
**gms:01M9V4NG39DA6Q7J85HYVMX0NM**. Fresh native and GeoJSON readback matched.
The surface moved less than 0.001 m horizontally. The standard player rendered
one eight-stripe mesh.

### Did a clear interval expose both inland crossings at Bryant?

**Use a different sightline for the ends nearest west Bryant.** The first three
northwest and first two southeast search bands received no near-road points
in the whole 22 min 42 s recording. On adjacent beams the scanner could see
the far pavement. A longer sample from the same position cannot recover
points missing from this recording.

The test covers the two **inland** groups, separate from the three saved
crossings. Number positions from west Bryant towards the rail median.
Each cell counts individual returns in the search band. The last two
columns count distinct one-second intervals with a near-road return in
each end band. Repeated hits on one laser trace can leave most of a stripe
unsampled.

| Approach |  Position | Returns | Seconds at the first end | Seconds at the second end |
| -------- | --------: | ------: | -----------------------: | ------------------------: |
| NW       | 1–3, each |       0 |                        0 |                         0 |
| NW       |         4 |  36,456 |                       16 |                     1,113 |
| NW       |         5 |  40,199 |                      269 |                        47 |
| NW       |         6 |  66,327 |                    1,045 |                        38 |
| NW       |         7 |  69,581 |                      503 |                     1,136 |
| NW       |         8 |  44,049 |                        4 |                        16 |
| NW       |         9 |  54,927 |                       20 |                         4 |
| NW       |        10 |  36,914 |                      228 |                         7 |
| SE       | 1–2, each |       0 |                        0 |                         0 |
| SE       |         3 | 277,135 |                        0 |                     1,362 |
| SE       |         4 | 189,525 |                       24 |                        32 |
| SE       |         5 | 167,587 |                       23 |                     1,341 |
| SE       |         6 | 186,185 |                    1,336 |                        10 |

I checked what stopped the beams in 46 half-second windows, starting at
10 s and then every 30 s. For channels 22–25 at azimuths from 173° to
178°, all 21,940 nonzero ranges ended within 12.512 m. The median was
10.548 m. For channels 31–35 from 174° to 179°, all 28,643 nonzero ranges
ended within 11.416 m, with a 5.528 m median. The respective controls at
180–184° and 182–186° reached beyond 13 m in **every** window. Use corrected
sensor azimuths and exclude the upper bound. This supports persistent
occlusion. The ranges alone do not identify what blocked the view.

The airborne evidence helps identify where to look. At northwest positions
1–3 the April 2023 3DEP centre medians exceeded those of the adjacent gaps by
14,831, 18,471 and 15,748 intensity units. The two passes of the
[2025 airborne survey](#september-2025-airborne-reference-check)
each gave positive contrasts over 10,000 at all three. At southeast position
3 the differences were only 2,025, 506 and 2,472 respectively. This position
had pavement returns in every roadside second, with median intensity 37 of 255. Check whether a complete stripe remains here. Compare contrasts within
a source. The instruments have different scales.

Widening the bands to 0.375 m either side and including the adjoining ends
still left the first three northwest positions and the first southeast
one empty. The second southeast position gained 201 returns. Moving the
original bands 0.25 m towards the rail median instead gave two returns at
northwest position 3 and 42,722 at southeast position 2. Treat the southeast
edge as sensitive to placement. Verify both transverse limits, the join
to west Bryant and the rail-side terminals from a clear side view. Preserve
the intervening rail area. No inland paint was saved.

#### Repeating the Bryant sightline check

Use the [full capture and placement](#bryant-full-rate-release-check).
I read 2,452,453 Pandar40P packets from the first host timestamp
`1788471637854124000` ns. The last packet was 1,362.416740 s later.
Use the angle and firetime corrections from
`28c5a56776baef59ef48ff804607ef88d405aa92` and the RPM in each packet.
Store grid coordinates, residual heights and elapsed seconds from that
first timestamp in single precision before counting. Use the saved
sensor-to-site matrix from the placement file (SHA-256
`68d8c0e226f3e79a9e4bfd9bfe596ea892b9d96d62787f06ca07fc6e042fd5c0`).
Interpolate the 1 m ground grid bilinearly from its stated origin, with
no half-cell shift (SHA-256
`cb182461351e462386f885cec8285c86dee9ea9aa6b770cfc882cce038b86334`).
Keep returns within 0.15 m vertically. The wider check used less than 0.18 m.

Use the February crop grid at 0.25 m per pixel. Its corner is at
(553844.743511321, 4182430.166057896) m in EPSG:6339. In site east and
north metres the corner is (−45.087812862, 57.270849218). Add
(0.250085856, −0.001636940) per column and (−0.001636930, −0.250085867)
per row. Retain fractional pixels. Convert the two search frames below to
grid coordinates by adding u times the first vector and v times the second
to the stated origin. These are sampling positions only.

| Approach | Origin         | First vector | Second vector | u positions                                              |
| -------- | -------------- | ------------ | ------------- | -------------------------------------------------------- |
| NW       | (142, 183)     | (1, 0.03774) | (−0.077, 1)   | 0.25, 6.5, 12.75, 18.25, 25, 31.75, 39, 45.25, 51, 56.25 |
| SE       | (142.5, 271.3) | (1, 0.05)    | (−0.054, 1)   | 0.5, 6.25, 13, 20, 26.75, 32.5                           |

Use absolute u offsets below 0.92, with v between 2 and 25. The two ends
occupy the first and last 1.4 pixels. The wider check used v from −1 to 28.
For the airborne contrast test use the same centre bands and compare the
pooled adjacent strips with absolute u offset between 2.2 and 3.3. Use
positive-intensity 3DEP class 2 returns with flag mask 12 clear and
unwithheld class 2 returns from
`20250831_01531128`, sources 2247 and 2248 separately. The bounded cut has
SHA-256 `d088d2b47bd5427a6ce4e22455b334983631e628f1887621a038d752055d19b9`.
Correct the latter two by +0.280 m east and −0.427 m north in the site
frame, keeping NAVD88 heights. Use the same ground band throughout.

#### Which Bryant positions need a side view?

Check the three northwest positions nearest west Bryant and the first
southeast position from the side. A change in scanner height alone would
still leave an untested obstruction. The second southeast position needs
a clear view of the edge towards the rail median.

I narrowed the [46 sightline windows](#did-a-clear-interval-expose-both-inland-crossings-at-bryant)
to the bearings and channels for each position. The last two columns count
nonzero roadside ranges and give the longest. Every row had returns in all
46 windows. Each sector covers more than the search band at some ranges.

| Position | Bearing in sensor frame | Channels | Distance to ground points | Ranges | Longest range |
| -------- | ----------------------- | -------: | ------------------------: | -----: | ------------: |
| NW 1     | 173.01–174.21°          |    23–24 |             37.11–42.82 m |  2,633 |      11.456 m |
| NW 2     | 175.43–176.34°          |    23–24 |             37.07–42.80 m |  2,028 |      10.576 m |
| NW 3     | 177.81–178.49°          |    23–24 |             37.09–42.82 m |  1,376 |      12.424 m |
| SE 1     | 173.20–175.36°          |    31–33 |             15.13–20.80 m |  7,371 |      11.272 m |
| SE 2     | 178.16–180.29°          |    31–33 |             15.11–20.81 m |  7,189 |      20.620 m |

At SE 2, 364 ranges reached at least the nearest ground point’s distance,
all on channel 31. Of these, 352 fell within 0.15 m of the ground grid
and within the v limits. All lay towards the median beyond the u band.
The closest was 1.276 pixels from the centre. The original half-width
was 0.92 pixels. The nearest point missed the band by about 9 cm.
Do not extend the lane or move the crossing to match these returns.

Use the [Bryant inputs and search bands](#repeating-the-bryant-sightline-check)
and the 3DEP site aerial binary with SHA-256
`d61eb535b6ad978f3d7c9e8bb27da3b16112b4154756bc167ba2db490416f7db`.
For each band take 3DEP ground points within 0.15 m of the grid.
Use the transpose of the published rotation on each point relative to
the sensor. Take the minimum and maximum bearing clockwise from sensor
`+y`, inclusive, before rounding. Include each channel nearest in
[vertical distance](#repeating-the-folsom-beam-check) to at least one
of those points. Compare the measured ranges to the shortest 3D distance
in that band and project the longer returns back to the grid.

## Embarcadero–Broadway southeast bay-side span

Nine bars fill the bay-side southeast crossing at city node **24570000**. The
April 2023 3DEP intensity and both NOAA images resolve the stripe count. The
northwest crossing supplied independent optical shifts of (−3, −1) pixels for
August 2022 and (−1, −4) pixels for February 2025. The southeast stripe centres
then agreed within 0.2 m along their progression. The February image has weak
contrast over the first few endpoints. The August image supplies their
corresponding extent. The accepted scan contributed 362 returns at 0.105 m
ground p95 inside the whole fitted footprint. An initial northwest inland sample window gave 1.294 m. The narrower
optical footprint was checked separately below.

The common array uses **0.75 m** wide stripes and **1.507 m** perpendicular spacing.
Arrow saved **gms:01M9V50W99Y666PEPWZR1Z4GK0**, revision **gms:01M9V50W9FVKVHFN41JJEBRZ7E**
on cell **8085805e5** and pose **gms:01M67BVJCNT7A4DSBZKRX5GJEG**. The
regular array fit the independently predicted surface after a kerb snap of 0.425 m.
The current bundle is
`sha256:831f2cac6a8bac7f879d9525540efb30fce15edbb67aaafc0fc1ee05f345c96c`.
Native and GeoJSON readback matched. The standard browser rendered one nine-stripe mesh.

### West Broadway crossing

The August 2022 and February 2025 NOAA images and April 2023 3DEP intensity
resolve the full west Broadway group, including the last stripes in shadow.
The separate southeast group anchored the optical offsets. All twelve fitted
centres agreed within 0.125 m across the three sources. The regular array uses
**0.65 m** stripes at **1.517 m** perpendicular pitch. Its centre positions
differ from the median observed centres by at most 0.091 m. The shared span
fits within the narrowing at the southwest curb return.

The original capture SHA-256 is
`1dc7d4daf663fa882fc6d0247fba87c0e7a9e0fd89b8a9797aadff7f5ef8c718`.
Four five-second windows began at 120, 420, 780 and 1,040 s. At 420 and 780 s
the full footprint ground p95 was 0.048 and 0.050 m with 1,176 and 1,062 returns.
Across all four windows the low surface recurring independently in different
windows was at 0.048–0.055 m ground p95. The broader initial northwest inland
sample included returns over 1.5 m from the ground at one edge. The measured
footprint below excludes those returns.

The Visualiser-created feature **gms:01M9VPJ3QT895NDHVKCKRJP8T5** initially read
back with up to 1.079 m of planar offset from the measured corners. A guarded
amendment of that exact feature set the measured corners and paint recipe, and
the independent native and GeoJSON reads agreed on revision
**gms:01M9VPP1Z985NCPGGY0R6N3Z6D**. The southeast row and accepted placement
were verified again. Visualiser reopened both crossings and displayed the
twelve west stripes.

The dated published recording and local preview were compared from the same
oblique camera direction. The Google view showed the west and southeast paint
in the corresponding locations. The local overlay renders 12 and 9 stripes
with vectors SHA-256 `eb8389d0b0d49ed5ec7d80288063e7d847024dfb5f976c4797bc65b961cd5fc3`.
The preview keeps the previously published street-vector bundle and rebuilds
the crossing component from the current Arrow bundle. Both use the same
accepted registration and sensor transform.

A second preview rebuilt the complete current Arrow street vectors through the
standard exporter. It passed the settled-background placement check and
contained 3,415 features with the same two stripe groups. Its vectors SHA-256 is
`fe31bcfe774c7d9d635f7f867d864d309007cd8d9d8189d12f5f040f778c75df`.
The browser reopened the complete reference against the frozen capture export.
The current-building screen found zero cases beyond the boundary band among
44 valid footprints in that playback. The 45,946 vehicle samples have unknown
observation support, 89 boxes lack valid dimensions, and one building footprint
was invalid.

The original-capture analysis run `8338a7a1-bdc0-47a1-bd57-50c19d567852`
completed with 12,096 stride-one frames. The VRLOG SHA-256 is
`faa392070b76fd3ddd4d4e5d5d40fe216ff50b8285518c9a3bd63a36a066239f`.
The export records tracker misses and distinguishes 72,181 observed and
19,723 coasted motor-vehicle samples. Against the same current Arrow
vectors, 8,972 observed and 4,234 coasted samples had a building candidate
nearby. The check found zero cases beyond the 0.50 m boundary band.
It excluded 182 boxes without positive dimensions and one invalid polygon.
These counts test the exported boxes against the provided footprints and
heights. The browser reopened the full-rate export with both stripe groups
visible at 34 s. The overhead check inspected 77, 127, 359 and 448 s with the
same vectors. These windows cover west Broadway joining Embarcadero, travel
between the two Embarcadero sides and the waterfront turn. Native-rate
observed tracks `6e`, `6l`, `de`, `18g` and `1io` supplied the
movement candidates from the southwest, northwest, southeast and northeast
sides. The same north-up browser view on the public Google layer at 7:21
showed matching paint groups at west Broadway and the southeast bay-side
span. This was a visual cross-check of the independently measured overlays.
The remaining unmeasured crossing ends stay in the approach ledger.
The analysis previews retain the public page's static metadata. The served
part header verifies the full-rate replay fingerprint and frame count.
[Published reference](https://velocity.report/surveys/embarcadero-broadway/?recording=2026-09-02T2222Z#evidence)
The case report and run receipts are under
`work/survey-registration-review-20261214/embarcadero-broadway` on the LiDAR volume.

### Northwest inland Embarcadero span

Seven stripe centres recur in the August 2022 and February 2025 NOAA images and
April 2023 3DEP intensity at node **24570000**. The previously saved southeast
span anchored the independent optical alignment. [SFMTA sheet STR-7617.2, revision 15](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/E_Streets/Embarcadero%2C%20The/The%20Embarcadero_str-7617.2%20%28Washington%20St%20to%20Green%20St%29.pdf)
corroborates seven bars and the 20-foot stripe length on the inland carriageway.
The sheet's March 2026 revision concerns Green Street. Crossing placement came
from the dated federal sources and the registered roadside capture.

The regular display uses **0.75 m** widths, **1.523 m** perpendicular pitch and
**6.190 m** spans in one common footprint. Fitting all seven stations limits the
largest difference from a measured centre to 0.295 m. The uniform recipe keeps
the measured sources and the individual observed strokes with the saved row.
The earlier large window included 63 recurring returns over 1 m above the pinned
ground across four windows. All 63 lie beyond the measured stripe footprint.
The same fixed pose was used for both screens.

| Window start (s) | All returns | All ground p95 (m) | Recurring low returns | Recurring p95 (m) | Terminal p95 (m) |
| ---------------: | ----------: | -----------------: | --------------------: | ----------------: | ---------------: |
|              120 |         649 |              0.106 |                   596 |             0.099 |    0.122 / 0.079 |
|              420 |       1,785 |              1.454 |                   726 |             0.099 |    0.121 / 0.098 |
|              780 |         656 |              0.097 |                   621 |             0.097 |    0.121 / 0.096 |
|            1,040 |       2,634 |              1.414 |                   451 |             0.226 |    0.229 / 0.204 |

The terminal columns use the first and last 0.625 m of the proposed span.
The 420 and 1,040 s windows include above-road returns and the 1,040 s window
has the highest recurring p95. The 120 and 780 s all-return distributions
independently support the exposed pavement. The earlier accepted placement,
scan and reference bundle stayed pinned. Visualiser opened Street Painter on
that placement. Its canvas clicks failed, so the supported StreetUse API saved
the measured corners with an idempotent request. The new feature is
`gms:01M9W3MAF37SG6M10XGM3P6ADD`, revision `gms:01M9W3ZWQAH393YVYVHN5HA12P`.
A fresh StreetUse and GeoJSON read matched. Visualiser refreshed to three marks
on the accepted pose and redrew the new stripe group. The unchanged west and
southeast crossing rows matched their prior readbacks.

The standard exporter yielded three arrays with 7, 9 and 12 stripes. The release
asset SHA-256 is `23a000201243bddbde5fb4e03acad7ef724d5fb159d3a9b23311134caedea685`.
It retains the other decoded geometry, including the existing ten lane features.
The exact stride-one screen found no overlaps beyond the boundary rule among
72,181 observed and 19,723 coasted vehicle samples over 12,096 rotations. The
screen kept the same invalid polygon and box exclusions described above. The
north-up local preview and the published Google view showed the seven bars in
the same inland crossing corridor. The Google assessment was visual. The
northwest bay-side, southeast inland, rail and path boundaries still need review.

### Remaining Embarcadero–Broadway carriageways

The northwest bay-side comparison identifies four full-width stations plus a
narrow candidate at the outside edge. Across the three dated images the fifth
candidate is about 0.43–0.48 m wide, while the adjacent stripes are wider.
SFMTA sheet STR-7617.2 draws four bars here. Capture windows at 420 and 780 s
have 152 and 140 returns across the candidate footprint at ground p95 0.095 m
and 0.092 m. Only five to seven recurring on-ground returns per window fall
within 0.375 m across the narrow station. Each of its two terminal bands
has zero such returns in all four windows. A near-ground view of the narrow
mark and its junction with the approach marking would resolve the count and
span. The footprint remains open.

The southeast inland comparison identifies seven bright stations in 3DEP and
both NOAA dates. The held-out February view has shadow and mixed returns near
some ends. The 120, 420 and 780 s placement windows each have 651–690 returns
and ground p95 0.086–0.087 m over the comparison area. The returning road
surface reaches portions of each terminal, but the two stations closest to the
rail median have no recurring ground returns in either terminal band. Additional
views of that edge are needed to fix the terminal extents for the shared
footprint and distinguish the adjoining rail markings.

Three further original windows at 22, 229 and 367 s were selected from the
full-rate replay for low moving-vehicle obstruction. At the same accepted
pose they contain 628, 648 and 466 returns across the southeast candidate
footprint, with ground p95s of 0.087, 0.096 and 0.087 m. In these windows and the
three earlier clear windows there are 26–38 pavement returns in the middle
of each of the two rail-side stations per window and zero at either end.
The September 2025 airborne pass found pavement at both proposed ends of
those stations. One end of the outermost station has weak reflectivity
contrast against adjacent pavement. The clear roadside views leave the
same terminal gaps. The northwest bay-side span also remains open
pending a measured check at the ends of the earlier four-bar layout and
at the narrow outside marking. Keep both carriageways in review.
[NOAA September airborne survey](https://www.fisheries.noaa.gov/inport/item/80225)

#### What did the full Broadway recording add?

**Keep the three published spans.** At the two missing spans we can now
separate a choice of stripe count from a limit of the scanner. At the
northwest bay-side crossing the four broad bars fit the city drawing. At
the southeast inland crossing, two proposed ends beside the rail median
sit below even the lowest beam. Waiting for traffic to clear cannot
supply those two observations.

In VelocityVisualiser at `7de3a94a225d0681e48b94f79e9561d5ffdad9ef` I
opened run `ddf262a9-2e0b-4802-8a4a-b13d191f3694`, loaded decision
`gms:01M67BVJCNT7A4DSBZKRX5GJEG` in Align and selected **This recording**
in Paint streets. The run supplied 66 tracks in 7,950 cells. Selecting each
saved mark showed 7 stripes at 0.75 m northwest inland, 9 at 0.75 m
southeast bay-side and 12 at 0.65 m on west Broadway. The local server
ran at `2568f8ac67227d41d468ef09fc135a04a7fa769b`. The original
registration clip has 900 frames, first and last timestamps
`1788387829667434330` and `1788387919585954300` ns, and VRLOG SHA-256
`8d5c03b3cf5153c69f7301fb64ae50e209146c72e1de209e82be076ee5280353`.
The following measurements use the full [original capture](#west-broadway-crossing).

**The change of reference preserved the drawn surfaces.** On 31 December
2026, the deployed placement and vectors matched that commit. The
published bundle starts `3dbf3281` and the Arrow bundle starts `831f2cac`.
Both name the same pose. The translations differ by 0.055 mm and the
rotations agree within 0.000001°. I ran `scene-vectors.py`'s
`build_collection` in memory against Arrow with the published background
and that decision. The pose scored 0.036 against at most 0.024 for the six
translated or rotated alternatives on 8,000 samples. This coarse test
cannot locate a paint edge.

The entire ground mesh agreed, including 78,972 vertices and 156,527
triangles. The three crossing arrays agreed exactly, including source rows.
Comparing geometry by layer, kind and multiplicity matched 45 building
footprints, 2,974 wall surfaces, 378 roof planes, seven roads, six trees
and five observed kerbs. **A full refresh would drop all ten travel lanes.**
Keep the published vectors. The [earlier browser views](../../ui/google-3d-scenery.md#live-crossing-views-on-30-december-2026)
show the three groups with Google scenery. Imagery served only as a visual check.

##### Which ends could the scanner see?

I read all 2,177,315 Pandar40P packets. The first packet arrived at
`1788387769667000000` ns on the capture host. Over 1,209.615043 s the
largest interval was 16.348 ms and time never went backwards. I used
4 mm range units and corrected each block azimuth by the channel offset
and firing time at the recorded rotation rate. A check with no beam
range prefilter matched all six stored fields for 1,980 northwest and
43,265 southeast returns. It used 248 ms starting 1 ms after each of
22, 120, 229, 367, 420, 780, 1,040 and 1,209 s. The fields were the two
local coordinates, intensity, signed height above the surface, channel
and elapsed time.

For the earlier low road samples I reproduced the stored residuals by
interpolating half a metre southwest of each point. The grid's first
position already lies at the centre of the first metre cell. Sampling
at the point itself changed the absolute ground p95 from 0.091 to 0.061 m
on the same 464 northwest points, and from 0.086 to 0.095 m on 2,351
southeast points. Those numbers describe the retained subset across
the four windows. The full pass used the corrected origin throughout.

Use site east and north in metres. Subtract the origin in the table,
then take the dot product with each row to obtain `u` across the bars
and `v` along them. One unit is about 0.25 m. Both axes belong to the
earlier search areas and stayed fixed.

| Area      | Origin                  | Row for u            | Row for v             |
| --------- | ----------------------- | -------------------- | --------------------- |
| Northwest | (17.034481, −17.571304) | (3.217783, 2.374145) | (2.334705, −3.246513) |
| Southeast | (9.546794, −54.037173)  | (3.239798, 2.343646) | (2.322867, −3.254728) |

The southeast search used the seven earlier centres and ends at
`v = 9.5` and `32.5`. Each band covers less than 1.5 units either
side of the centre and two units either side of its end, lower bound
included and upper bound excluded along v. Count returns within 0.15 m
of the bilinear surface. Parentheses give distinct whole seconds.
Repeated samples of one patch establish neither paint nor its end.

| Centre u |          At 9.5 |         At 32.5 | Smallest absolute beam offset at 32.5 on separate 3DEP points |
| -------: | --------------: | --------------: | ------------------------------------------------------------: |
|     0.75 | 197,887 (1,187) | 299,470 (1,204) |                                                       0.024 m |
|     6.25 | 124,605 (1,187) | 324,292 (1,203) |                                                       0.001 m |
|    13.75 | 285,426 (1,208) |               0 |                                                       0.199 m |
|    20.25 | 322,158 (1,209) |      1,549 (83) |                                                       0.008 m |
|    26.25 |      1,392 (62) | 299,782 (1,209) |                                                       0.001 m |
|    32.88 |        442 (49) |               0 |                                                       0.488 m |
|    38.38 |        378 (82) |               0 |                                                       0.902 m |

At each fixed horizontal position solve for the height at which the
dot product of the unit sightline with the sensor's vertical axis equals
the sine of each calibrated elevation. Compare all 40 heights with the
road. This allows every azimuth and ignores intervening objects. Actual
visibility can be worse. At `u = 13.75`, 70 airborne road samples fell
between channels 38 and 39. At the final two stations all 67 and 68
airborne samples were below channel 40 (−24.569°). Those points come
from the 3DEP source of the grid and check the interpolation only.

A 61 by 81 lattice including each band's edges gave minimum clearances
of 0.475 and 0.881 m at the last two stations. Widening the half sizes
to two and three units still gave 0.369 and 0.763 m. The sparser hits
at the other end of those stripes had median intensities 31 and 28
out of 255. Neither band had a 3DEP point within 0.06 m of a beam.

##### Does the narrow mark belong to the crossing?

The northwest mark is consistently narrow. Over `6 ≤ v < 21` the
centre was at `u = 0.87–1.04` across four dates. In the same coordinates
the approaching line at `27 ≤ v < 33` lay at `−1.02 to −0.81`. A
straight continuation would miss by about half a metre. In the full
recording at `24 ≤ v < 26`, the strip within 0.25 units of `u = −0.5`
gave 534 returns in 305 seconds with median intensity 117. At `u = 1`
the figures were 71 in 59 seconds and 43. At the opposite end, within
0.8 units of `u = 1` and one unit of `v = 5`, only three returns met
the height test. A bright return anywhere in the wider band would
give a misleading impression of coverage.

I fitted both interpretations with the [standard fitter](../../../tools/s2-archive/crosswalk_pattern.py).
At the southeast span I also removed the narrow rail-side mark as a
sensitivity test. A closer fit after removing a station cannot justify
discarding a visible mark. SFMTA STR-7617.2 shows four and seven
respectively. The [signal inventory](https://safitwebapps.blob.core.windows.net/%24web/Signal_Inventory/Current_PDF/BROADWAY_EMBARCADERO.pdf)
has symbols over the crossing and supplies no independent edge measurement.

| Span and stations     |   Width |   Pitch | Largest centre shift | Common length at 40%, 50%, 60% contrast |
| --------------------- | ------: | ------: | -------------------: | --------------------------------------: |
| Northwest, four broad | 0.696 m | 1.546 m |              0.102 m |                 5.535 / 4.922 / 4.599 m |
| Northwest, all five   | 0.686 m | 1.437 m |              0.332 m |                 6.142 / 5.153 / 4.964 m |
| Southeast, six broad  | 0.649 m | 1.561 m |              0.130 m |                 3.935 / 5.418 / 5.355 m |
| Southeast, all seven  | 0.640 m | 1.528 m |              0.269 m |                 5.972 / 5.402 / 5.407 m |

For this comparison I sampled every quarter unit in both directions.
I aligned the August 2022 and February 2025 NOAA images on the
separate southeast bay-side group against April 2023 3DEP intensity.
The sampling offsets in image columns and rows were (−3.60, −1.74)
and (−0.74, −3.95) pixels. I kept the site pose fixed. For each image
I took the median profile over `6 ≤ v < 21` northwest or `12 ≤ v < 30`
southeast. I measured the centre and width at half the local prominence
in a 25-sample window. I bilinearly interpolated the mean RGB value
of the optical pixels. For the airborne profiles I divided the smoothed
intensity sum by the smoothed point count, omitting bins at or below
0.02 count. Gaussian smoothing used one sample for 3DEP and 1.52 for
September. The September 2025 airborne check used ground
returns shifted 0.26 m east and 0.51 m south from the same control.
Its sparse samples served only to check the transverse profile.

For the ends I used centres 1, 6.1, 11.9, 18.25 and 24.75 northwest
and 1, 6.8, 13.4, 20.1, 26.6, 32.6 and 38.2 southeast. Subtract the
mean of the two neighbouring profiles 2.75 units away, taking medians
within half a unit of each profile. At each fraction of the median
interior contrast, keep the continuous interval with the most interior
samples. Fit the median centres, widths and ends across the three
earlier dates to the convex hull of the stroke corners at zero height.
Changing the threshold moves that hull too. These lengths measure
sensitivity to shadows and joining lines. They do not fix a common end.

**Next observation.** At the northwest crossing obtain a side view of the
narrow mark at the island and its junction with the approaching line,
including both limits of the four broad bars. Southeast, use an offset
view that reaches all three gaps in the table, especially the two
closest to the median at horizontal ranges of 2.61 and 1.59 m. Include
the adjacent rail markings and both ends. A dated measured plan showing
those limits could also settle the question. Leave the rail and path
areas separate.

##### Broadway input fingerprints

All digests are SHA-256. The published placement and current grid are
in the same `site/8085805e5` frame. The recording and saved revisions
are listed above.

| Input                                                         | Digest                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------ |
| Published placement                                           | `2efc5918430f1e5a0946b60ed44086e48b53614b2028dc1375009b8d9aeab66c` |
| Published compressed vectors                                  | `23a000201243bddbde5fb4e03acad7ef724d5fb159d3a9b23311134caedea685` |
| Arrow ground                                                  | `f8e3458af91411326f73e51a607a342c5c1831b4f948f37f603f710ff5f77b3c` |
| Pandar40P angles                                              | `d0f15c636fa70ebe5217e7f8ff96e75eefc0ff7b9b4e8f41f3cb085ec6c3084f` |
| Pandar40P firing times                                        | `72e01a3fa27fef59e237d3717f167d822700045d957976860123d8531e91fa1d` |
| 3DEP B23 aerial                                               | `6f8448ab26bff8ec4a93f28f7be15cafdb4f271041e0583d69d665ee1ce6d7ab` |
| NOAA August 2022 crop                                         | `a917ef22088f3b222266a04c242ddf4653cc87be568b78ad29edfd71a6895493` |
| NOAA February 2025 crop                                       | `62c9fbb861e7151491b621943111ff8a0ef7cc7251ed420aef9777a08462f282` |
| NOAA 14673, 27 September 2025, 01331188 bounded ground source | `eb47032c703e76b3114719b96a8ac4f2f26ea1e85bfea883635896725a9b1737` |
| SFMTA signal sheet                                            | `28f4f1c800ee79b4507965d0ceb24a08fd6af49ae8d7a32d639394d70d30191a` |

## Hyde–O’Farrell west crossing

The April 2023 3DEP reflectivity image and the August 2022 and February 2025 NOAA
imagery show eight full markings and a shorter northern terminal. Four five-second
samples of the original 3 September 2026 capture, starting at 25, 60, 160 and
260 seconds, independently show the terminal in the same place. Each has 17–18
on-ground returns on the terminal, with median reflectivity 0.388–0.396 compared
with 0.184 on the adjacent road. The accepted scan has 432 returns in the complete
footprint and a ground p95 discrepancy of 0.056 m. The clearest full sample, at
260 seconds, gives 0.077 m. The other windows include above-road returns.

VelocityVisualiser **0.5.1-pre53**, built directly from upstream
`caa4b62dc2e64b50ee936a5b78a371aaca729594`, opened run
`d40c419e-b5cc-4c0b-844a-f9b02bd9249f` at the accepted Arrow pose
`gms:01M680DBY7PV1RD7FVESY922EM` for cell `808580911` and node **25145000**.
The served bundle was
`sha256:1e9ffbb09dd53e90b86e2b4ff9889ca4a982acf463fcbf8db37ec52565ab4b89`.
The native edit created the crossing surface. After correcting a 1.18 m offset
through Street Painter, its corners were within 0.37 m of the measured outline.
A guarded revision pinned those measured corners and saved the Marina display
recipe. Its nine stripes span 4.50 m each with 0.71 m width and 1.50 m pitch.
The observed shorter terminal is also kept in the measured paint tag.

The canonical feature is `gms:01M9VAGTJZXFF0CJFT3679CFPK` and its verified row
is `gms:01M9VAKXGAK27RERGQZHXRPQMT`. Request
`6904ad8b-3d00-5ff2-b424-9ffa4fb9ac6c` matched the independent StreetUse and
GeoJSON readbacks. Drape changed Z by at most 0.036 m and XY by less than
0.001 m. The unchanged scan and bundle stayed pinned. Native Street Painter
reopened the same feature. The standard local viewer displayed nine uniform
stripes in one mesh, against zero in the baseline. The scope is historical
display at this west approach.

### North and south Hyde approaches

Street Painter on the same replay and accepted pose saved both outlines in one
transaction. The north outline needed a corner correction after snapping to the
displayed reference. A second guarded transaction saved the regular Marina-style
recipes against the two exact Visualiser revisions. The west feature and accepted
pose matched their previous readbacks.

| Approach   | Stripes | Width (m) | Pitch (m) | Full historical footprint ground p95 in clear windows  | Feature                          | Final revision                   |
| ---------- | ------: | --------: | --------: | ------------------------------------------------------ | -------------------------------- | -------------------------------- |
| North Hyde |       8 |      0.71 |     1.483 | 0.094 m at 160 and 260 s, 833 and 836 returns          | `gms:01M9VDGJCH6N0D7BW63GPJ9QR5` | `gms:01M9VDMW01RJ4SXFWSBHPR6FYW` |
| South Hyde |       9 |      0.70 |     1.485 | 0.082 and 0.086 m at 25 and 260 s, 472 and 492 returns | `gms:01M9VDGJD2NMEQBAC44SW7QMBG` | `gms:01M9VDMW0BJZESJRV75ZE9KMQ7` |

April 2023 3DEP and original September 2026 capture returns support the north's
eighth stripe at the western terminal. The south's first stripe has two measured
fragments. Both sets of measured strokes are preserved alongside the uniform
display recipes. Arrow's drape matched the pinned snapped XY within 0.001 m.
Maximum vertical change was 0.053 m north and 0.050 m south. Request
`85e6178a-dc4b-50b5-a9ca-16748bc7a75a` matched fresh StreetUse and GeoJSON.
The standard exporter and the local browser drew the three crossings with 26
stripes combined. Visualiser reopened all three under the accepted pose.

The browser also showed the corresponding Hyde approaches in Google's live
imagery. The live survey and local Arrow preview were viewed separately.
Occlusion and the camera crop limit what can be seen at the ends. The Google
view is visual context. The measured 3DEP, NOAA and original replay carry the
fit check. At Marina, toggling the published overlay in the live overhead view
showed the two saved patterns in the expected crossing corridors. That check
leaves Marina's disputed physical endpoints open.

The [east approach](#east-ofarrell-at-hyde) shows a short southern terminal in
the airborne returns. Its pitch is within the range of the other stripes. The
common footprint failed at three contrast levels. Keep this approach open.

### Hyde web release check

The exact candidate adds the three saved spans and preserves the published
placement, street geometry, lanes and playback. Its vector SHA-256 is
`f0021173131b89122bd039a434782f8b39bddf417accf9a5c18695389ef8cae6`.
The candidate rendered all 26 stripes together in its survey-only view. The overhead candidate and the published
survey with Google imagery show the corresponding spans at 01:40 at the
same zoom. The playback shows the eastbound movement at 00:13, the southbound
movement at 00:53 and the southbound-to-eastbound turn at 02:08.

The stride-one export from run `e8c3467a-4626-430b-ac27-6610a054c991`
retained 12,009 frames. The replay digest is
`aa01496d9ca5ef46c785a844541150e1a11e135c37d89a21b1b5be0b0d725d4e`.
The screen tested 29,625 observed and 7,392 coasted motor-vehicle samples
against 172 usable footprints. It excluded ten self-intersecting polygons and
172 boxes with invalid dimensions. No measured box entered the buffered
footprint interior. Eleven coasted samples from the same track `pv` did.
The coasted box reached 10.29 m² of overlap at 531.808 s, while its centre
stayed outside. The six flagged published samples match the native coasted
samples at exact timestamps and frames, with the same motion state and box
geometry. These samples remain visible in playback, including around 08:52.

The two vector digests, case results and exact replay matches are on the
LiDAR volume under **work/survey-registration-review-20261214/hyde-ofarrell**.

#### What does the published scene show with Google scenery?

On 1 January 2027 I reopened the original `d40c419e` recording in
VelocityVisualiser at build `9eb392c2a863db883b29813e09d9eacb55c7e727`.
The saved Arrow pose was drawn in comparison mode because the isolated
replay server had no matching run record. Street Painter showed three
saved crossings, with 9, 8 and 9 stripes. No geometry was edited.

Fresh Arrow crossing readback matched the three `crosswalks` entries in
the published vector, including feature IDs, row IDs, outlines and paint.
The live vector SHA-256 remained
`f0021173131b89122bd039a434782f8b39bddf417accf9a5c18695389ef8cae6`.

In the live player I selected each saved crossing at 01:40, with Google 3D
imagery enabled and the camera at 90° and 42°. Under normal occlusion,
parts of the west, north and south stripes disappeared behind the scenery.
The **Show paint through scenery** diagnostic marked hidden portions amber
at all three crossings. In the north overhead view most of the sixth stripe
from the left was amber. The diagnostic was switched off after checking. The
Google view is contextual and does not determine physical stripe position.
The screenshots were not retained. Repeat both views when fixing the display.

The [west view](https://velocity.report/surveys/hyde-ofarrell/?debug=true&replay-source=published&replay-paused=1&replay-time=100&crosswalk=gms%3A01M9VAGTJZXFF0CJFT3679CFPK&crosswalk-view=overhead#evidence),
[north view](https://velocity.report/surveys/hyde-ofarrell/?debug=true&replay-source=published&replay-paused=1&replay-time=100&crosswalk=gms%3A01M9VDGJCH6N0D7BW63GPJ9QR5&crosswalk-view=overhead#evidence) and
[south view](https://velocity.report/surveys/hyde-ofarrell/?debug=true&replay-source=published&replay-paused=1&replay-time=100&crosswalk=gms%3A01M9VDGJD2NMEQBAC44SW7QMBG&crosswalk-view=overhead#evidence)
provide the same entry points. Use `crosswalk-view=oblique` for the other angle.

The lane-source preflight against Arrow reported all four published lane IDs
missing, including one with review windows. Preserve the current export and
recover or reconcile those records before regenerating it. The east crossing
remains open for the [short terminal check](#east-ofarrell-at-hyde). This
display check does not settle that physical evidence.

## Ashbury–Downey full-rate footprint review

The original capture was replayed at stride one under the accepted pose
`gms:01M637XHPEK6ANSKE5PZKWQG6B`. The exact Arrow vector digest was
`c4ac574f64d965432a4da27d61fd06a9d3390f97dfe1a08b1c79f46bcb19657d`.
Run `9070a6e4-cb62-48a4-a8a3-bf0e410fcb99` recorded 12,273 rotations and
exported 10,883 observed and 2,769 coasted vehicle samples. Two track IDs
crossed the 0.50 m allowance on the same DataSF footprint
`201006.0158912`. The [public footprint dataset](https://data.sf.gov/d/ynuv-fyni)
links it to parcel `SF2629033`.

| Track | Observed cases | Coasted cases | Peak observed area (m²) | Largest observed box-centre depth (m) | Peak observed frame time (s) |
| ----- | -------------: | ------------: | ----------------------: | ------------------------------------: | ---------------------------: |
| `da`  |            114 |            24 |                    6.32 |                                  1.96 |                      614.983 |
| `h1`  |             40 |             0 |                    0.48 |                                  1.27 |                      697.979 |

The Go replay reader and an independent decoder using the recorded protobuf
schema agreed on all 178 case frames. Track `h1` measured only 0.11–0.12 m wide and moved at
0.01–0.14 m/s. Independent fixed-return windows at 110 and 410 s located the
street-facing surface 1.19–1.24 m inside the projected footprint. Held-out
returns at 760 s gave a 0.174–0.195 m p95 residual by frontage segment. All
40 `h1` measurements fell within 0.20 m of the measured surface. Their signed
5th and 95th percentiles relative to the surface were −0.004 m and 0.005 m.
The narrow track follows the static façade returns under a car label.

For `da`, 58 assigned observations were on the street side of the measured
frontage by over 0.20 m, eight were within 0.20 m, and 48 were on the building
side by over 0.20 m. Ninety-six observed frames had retained foreground points
within both the box and the interior part of the mapped footprint. Its 24
coasted overlap frames had zero such points. The retained points show recorded
support in the overlap. The matching recorder frames lacked the cluster links
needed to establish which points belonged to the same vehicle. Distinguishing
association drift from an actual vehicle entering at ground level still needs
frame-by-frame review of the disputed segment and the opening. Keep the case
visible in review and hold the release.

The native VRLOG fingerprint is
`ed8224085b02cc8a03ad7a77e7101bb8dab320c98eeece77b5396d8aa0a26bdc`.
The source run and measured case details are on the LiDAR volume under
`work/survey-registration-review-20261214/ashbury-downey`.

### Ashbury paint and the disputed frontage

The [2012 traffic-calming report](https://www.sfmta.com/vi/media/1834/download?inline=#page=9)
proposed continental markings. [SFMTA sheet STR-8001][ashbury-striping], revision 2,
shows one staggered continental crossing across Ashbury immediately northeast of Downey.
The September 2014 entry introduced it. The [city's 2025 aerial viewer][city-aerials] shows
that crossing and a single white bar at the Downey mouth. The 2024 public-domain NAIP
image confirms paint northeast of the junction. The April 2023 3DEP proposal
`gms:01M63835XNXXJP3YR23FPZ2EEN` describes two transverse lines over an 8.265 m span.
Treat it as a reflectivity candidate. The measured ground at 110, 410 and 760 s had
p95 residuals of 0.056, 0.057 and 0.029 m within the proposal. Those ground samples
leave the continental stripe count and both physical ends unresolved. The 2013
[survey at 1055 Ashbury][ashbury-site-survey] shows the opposite frontage. It predates
the continental treatment and concerns a different parcel from the flagged building.

The original 20:27 recording opened in Velocity Visualiser on a loopback replay server.
The October 29 record matched the pinned pose by ID and creation time. Loading the stored
Arrow reference with **Place from hint** before choosing the record supplied the site and
sensor frame IDs. Street Painter reported 11 lanes and zero crossing rows. The native
observed track labelled `f686` during scrubbing around 10:15 is the source behind web ID
`da`. The review used the existing pose and an isolated database and annotation folder.

A separate comparison checked whether static geometry explains the disputed foreground
returns. It held the recorded pose, measurement boxes, 0.50 m roof footprint allowance
and measured frontage fixed. Each retained foreground return was compared with the nearest
three-dimensional return in each of three separate five-second packet windows at 110, 410
and 760 s, using a 0.25 m tolerance. The local static reference contained 2,603,
2,607 and 2,622 returns respectively. A match in two windows corroborates a repeated
surface. The static façade track `h1` is the control.

| Recorded group                             | Frames | Returns | Matched in two windows | Matched in at least one |
| ------------------------------------------ | -----: | ------: | ---------------------: | ----------------------: |
| `h1`, beneath the projected roof outline   |     40 |   4,835 |                  4,835 |                   4,835 |
| `da`, beneath the projected roof outline   |     96 |   3,749 |                    935 |                     967 |
| `da`, also over 0.20 m behind the frontage |     83 |   2,267 |                    239 |                     259 |

Of the 83 frames with `da` returns behind the frontage between 613.282 and 621.482 s,
81 contain unmatched returns. Returns can be repeated across frames. The comparison
distinguishes this case from the static façade control. The [packet check](#which-ashbury-returns-did-the-tracker-assign)
below recovers the tracker assignments. The physical cause of the overlap and a
ground-level opening at the flagged parcel remain unverified. Keep the release on hold.
The exact replay, native run receipt and counts are on the LiDAR volume under
`work/survey-registration-review-20261214/ashbury-downey/native-opening-review-20261215`.

### Which Ashbury returns did the tracker assign?

**The tracker assigned points inside the footprint to both tracks.** The
two groups behave differently. All 4,861 such members of `h1` recur in
separate windows. Of the 3,779 members of `da`, 3,037 lack that support at
0.20 m. Check the ground-level frontage at parcel `SF2629033` against the
recording around 616.982 s. The crossing review and publication hold remain
in place.

I used the [same packet check](#assigned-returns-at-the-north-point-and-lombard-frontages)
on the 114 observed `da` frames and 40 observed `h1` frames in the earlier
overlap screen. Exclude the 24 coasted `da` frames. Join the exact observation
by native ID and rotation timestamp in the filter record. Recover the cluster
by its recorded ID and require a unique centroid within 1 mm of the recorded
XY measurement. Each of the three stored unassociated clusters also matched
on count, centre and extent. All 154 assignments reproduced. The 127,952
foreground identities came from 4,172 packets. The largest packet-to-recorded
coordinate difference was below 0.005 mm.

Use the same exported height bounds and the footprint inset by 0.50 m.
Count a cluster member once per observation. These counts differ from the
earlier foreground points selected by box. The final columns count members
near a settled return in at least two of the three 110, 410 and 760 s windows
using nearest neighbours in sensor XYZ.

| ID   | All members | Inside inset | Frames inside | Maximum depth (m) | Within 0.20 m | Within 0.25 m |
| ---- | ----------: | -----------: | ------------: | ----------------: | ------------: | ------------: |
| `da` |      13,786 |        3,779 |            96 |             2.343 |           742 |           938 |
| `h1` |       4,861 |        4,861 |            40 |             1.333 |         4,861 |         4,861 |

All 96 `da` frames from 611.982 to 621.482 s included a member more than
0.25 m from every settled sample. Eighty members in 26 frames lay over 2 m
inside the mapped outline. None of those 80 had a sightline within 0.30 m
continuing another 1 to 35 m in at least two windows, using the
[frontage ray test](bryant-lanes-and-frontage-review.md#can-a-vehicle-clear-either-frontage).
An obstruction can also hide an opening.

#### Checking the packets around the disputed observations

For [the same beam comparison](bryant-lanes-and-frontage-review.md#which-surfaces-return),
use the **measurement** nanoseconds in the filter record. The first check using
the rotation time found just 116 of the 3,779 `da` members within 50 ms.
The observations occurred 78–83 ms after the rotation timestamps. Retaining
the 50 ms limit and using the measurement times recovered all 3,779 `da` and
4,861 `h1` members at the same channel, within 0.0001° and 0.0001 m. Maximum
time offsets were below 9.13 ms and 4.46 ms respectively.

Take the 13 seconds ending one second before the first measurement and the
13 starting one second after the last. For the subset over 2 m deep, use
its own first and last measurements, 616.262 and 618.962 s from the first
packet. Count each distinct sampled beam once per rotation. Require all
associated ranges to agree within 0.20 m for a repeat.

| Group                | Earlier beams | Earlier repeats | Later beams | Later repeats |
| -------------------- | ------------: | --------------: | ----------: | ------------: |
| `da`                 |        13,107 |              84 |      13,147 |           140 |
| `da` over 2 m inside |         1,948 |               0 |       1,912 |             0 |
| `h1`                 |        23,460 |          15,215 |      23,193 |        23,189 |

The later view repeats almost the entire `h1` surface. The deepest `da`
returns are transient at this resolution. The measurements identify what
the tracker used. They cannot distinguish a vehicle in a recess from a
mixed cluster or a ranging artefact. Do not move the survey or remove the
conflict on that basis.

#### Inputs for the assignment check

Use run `9070a6e4-cb62-48a4-a8a3-bf0e410fcb99`, the
[native replay fingerprint](#ashburydowney-full-rate-footprint-review)
and the [recording and placement](#repeating-the-three-crossing-checks).
The recorder was built at `caa4b62dc2e64b50ee936a5b78a371aaca729594`
with configuration SHA-256
`247a4a648fa76ddd120d8a0a09a53bf5562571afb7c7777f133cc2121e9bd90b`.
Use the full-rate preview for that run. The published replay has a different
fingerprint.

| Input                      | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| Compressed preview vectors | `c4ac574f64d965432a4da27d61fd06a9d3390f97dfe1a08b1c79f46bcb19657d` |
| Packet probe               | `146245a31a18c7ea8e04799ce12e9edf8fcb7a0a2ea97c434e477f2d7a552e50` |
| Assignment readback        | `72412c95586ad0582d46df6128134d0f5934d7e2ee3dd46164d2c91556d0f56d` |
| Beam comparison            | `43d9670cd1673cc8a635e7a38f045b52527a4d6c4892cb995be45c19b8c548e4` |
| Measurement-time selection | `0c94cb853ce42e22e57346eaab240b96bac583b7ef195608a5ab04f1f36bdf44` |

The 48-file private evidence copy includes the
[five native reopens](bryant-lanes-and-frontage-review.md#reopening-the-five-runs-on-30-december).
All checksums passed on readback. The manifest SHA-256 is
`1c431609fe90df8b9c995eedc19d14dc8f133903f6819fb9bf0732a59ac6c7ef`.

[ashbury-striping]: https://safitwebapps.blob.core.windows.net/$web/Striping%20Drawings/D_Streets/Downey%20St/Downey%20St_Str-8001%20%28Ashbury%20St%20to%20Waller%20St%29.pdf
[ashbury-site-survey]: https://default.sfplanning.org/meetingarchive/planning_dept/commissions.sfplanning.org/cpcpackets/2013.0771DV.pdf#page=68
[city-aerials]: https://sfplanninggis.org/1938/

## First registration batch

The original 9 December Broadway–Steiner and Union–Webster capture hashes matched
their recorded receipts. Both have prepared Arrow bundles and still need an
accepted registration. Exact copies of both bundles were placed on the attached
LiDAR volume and their model and bundle fingerprints matched Arrow. The standard
Gerardus solver ran offline against those copies with the first fitting window
at 90 seconds. The solver build was `07ba6ee39561`. Arrow served `8ba93b3a3425`
at review time. All candidate registrations stayed in the disposable store.

| Site             | Offline registration             | Ground p95 (m) |              Façade p75 (m) | Separation | Seed agreement | Main-built replay run                  |
| ---------------- | -------------------------------- | -------------: | --------------------------: | ---------: | -------------: | -------------------------------------- |
| Broadway–Steiner | `gms:01M9VEP1CKRF656DPE7XAY666Z` |          0.287 | Insufficient façade support |      1.005 |           0.50 | `c6b6178e-0cb2-4d6a-bd36-95c64b42c92a` |
| Union–Webster    | `gms:01M9VEP1Y5CXM4P76T5F2DJ0WV` |          0.278 |                       0.506 |      1.004 |           0.00 | `4626e162-12f6-4999-9f85-26e6399ff387` |

The project gates call for ground p95 at or below 0.20 m, façade p75 at or
below 0.20 m when supported, at least 1.25 separation, and at least 0.80 seed
agreement. Both fits failed. A second fit used returns present within 0.20 m
across the 90 s and 190 s fitting windows. This retained 96,565 of 112,910 returns
at Broadway–Steiner and 73,124 of 139,081 at Union–Webster. Ground p95 fell to
0.236 m and 0.235 m respectively. The seed agreement at Broadway–Steiner reached
0.85, with separation still at 1.002. Union–Webster had façade p75 0.415 m,
separation 1.028 and seed agreement 0.10.

The same solver scored the two best frozen poses per site against original
480 s and 960 s windows kept out of both fits. These windows are a temporal
holdout against the same reference bundle. Field accuracy requires independent
survey control and a checkpoint uncertainty budget.
[ASPRS positional accuracy standards](https://www.asprs.org/ItemDetail?Category=PUB&WebsiteKey=e8e7bedc-f8a0-4a72-9989-95fd785baf8a&iProductCode=PAS2024)

| Site             | Frozen pose                           | Ground p95 at 480 / 960 s (m) | Façade p75 at 480 / 960 s (m) | Points used at 480 / 960 s |
| ---------------- | ------------------------------------- | ----------------------------: | ----------------------------: | -------------------------: |
| Broadway–Steiner | `gms:01M9VF2AZ46GV3Z3TFWAWBJPS8` · h1 |                 0.269 / 0.284 |     unavailable / unavailable |              5,807 / 5,281 |
| Broadway–Steiner | same registration · h5                |                 0.275 / 0.286 |           unavailable / 0.675 |              5,662 / 5,217 |
| Union–Webster    | `gms:01M9VF32RVABCAWRABA9W48P05` · h5 |                 0.275 / 0.262 |                 0.506 / 0.392 |              7,969 / 7,445 |
| Union–Webster    | same registration · h4                |                 0.108 / 0.257 |                 0.699 / 0.660 |              7,475 / 7,008 |

Every candidate failed at least one required check in each held-out window. The
Broadway–Steiner result still has a weak translation direction close to the
street axis. Union–Webster also has a weak cross-axis direction. The capture
receipts contain site coordinates and no recorded heading. The next fit needs
identifiable nonparallel kerb and façade controls with measured coordinates on
both roads. Retain independent controls on separate frontages for the check.
The current Gerardus service exposes the tie-point method as unimplemented.

A third solver run bounded the search to 8 m around each capture hint, keeping
the earlier wide-search candidates in evidence. Broadway–Steiner
`gms:01M9VGWE2ZZDFR3E66YZ8J5AMC` failed with ground p95 0.242 m, façade p75
0.634 m, separation 1.036 and seed agreement zero. Union–Webster
`gms:01M9VGWE2GR5RH8YYN6RE5CHZ4` returned the earlier ground and façade errors,
with separation 1.000 and seed agreement 0.10.

The complete original-capture replays use separate databases on the same main
build. The sites remain out of the release batch until their registrations,
observed-vehicle building checks and browser checks clear. Local evidence and
replay receipts are under **work/survey-registration-review-20261214** on the
LiDAR volume.

### Full priority replays and Scott–Clay pre-bump acceptance

Broadway–Steiner's main-built run `c6b6178e-0cb2-4d6a-bd36-95c64b42c92a`
completed. Its VRLOG has 14,945 rotations and 50 background frames. The
stride-one track export fingerprint is
`38549dcaf3fbdb23ab8552bb59ce6ea45a10acf3ce9140c96297ea0bde25d3f2`.
The 44,326-point settled background still failed the standard offline solver.
Registration `gms:01M9VJ05SH71YZ6APVWHVZSRHK` gave ground p95 0.228 m,
separation 1.007 and seed agreement 0.30, with full rank and insufficient
façade support. Current-main VelocityVisualiser opened that run after its original
operator location was attached to an isolated review database. Using the native Register button
against the copied bundle produced failed fit `gms:01M9VKPXG3JNHKTE4VX46YMB4J`.
Ground p95 was 0.241 m, hypothesis separation 1.018, seed agreement zero
out of twenty and façade p75 unavailable. Broadway–Steiner still needs stronger fixed
controls or another survey reference.

Union–Webster's complete run `4626e162-12f6-4999-9f85-26e6399ff387` has 16,606
rotations and 56 background frames. All 28 VRLOG files were hashed. The stride-one
export fingerprint is
`a558e91347816d9bc026353ff4e392e99d67e21dae6e36c7877e4c90b29fbb47`.
Registration `gms:01M9VM089YRGK50N3RY54TCAEQ` fitted the 43,887-point settled
background against the copied Arrow bundle. Ground p95 was 0.201 m, façade p75
0.412 m and hypothesis separation 1.080, all outside their gates. The rank was six
and seed agreement 0.90. The candidate remains unaccepted.

### Independent city control search

Public Works identifies HPND station 346 at the north-east kerb return of
Union–Webster. The published coordinate list uses NAD83(2011), epoch 2010.00,
with CCSF-VD13 heights. The station is 23.93 m from the recorded sensor hint
and has a published orthometric elevation of 77.6 US survey feet. The 2015 field
sketch locates a quarter-inch anchor screw relative to the two kerb tangents.
The feature geometry in the city map index is 3.15 m from the coordinate-list
position. Use the coordinate list and field ties when checking the control.
[CCSF Geodetic Network](https://sfpublicworks.org/services/ccsf-geodetic-network)
[Station 346 field sketch](https://sfpublicworks.org/sites/default/files/201%20-%20393%20-%20%28No%20obs%20diagram%29.compressed.pdf#page=147)

All six frozen settled-scan hypotheses were compared against station 346 using
the settled background and the unchanged 480 s and 960 s holdouts. The leading
fit h1 had nearest-return distances of 0.216, 0.677 and 0.288 m. Its nearby
same-heading alternative h2 gave 2.125, 1.276 and 0.826 m. Hypothesis h4, at
165.9° compared with h1's 259.7°, had a closer return in all three windows
(0.170, 0.181 and 0.187 m). Its near-station returns follow a ground scan line
and supply no identifiable anchor. The local road surfaces make a
nearest-point comparison ambiguous. The reference terrain at the station
was 0.063 m below its listed elevation. A second surveyed point, station
345, is 167.98 m away at Union–Buchanan. The Union–Webster replay supplied
no confirmed correspondence to either monument.

The city's [Corner Records index](https://maps.sfdpw.org/arcgis/rest/services/MapViewer/MapViewerLayers2/MapServer/39)
returned project 6442 near Broadway–Steiner. It was filed on 17 June 2011
for block 0563 lot 033. Its map marker is 92.24 m from the sensor hint.
The signed 14 March 2011 survey ties crosses and frontage marks at
Vallejo–Fillmore for block 0563 lots 33 and 34. Its coordinate and elevation
datum fields are blank. The closest LiDAR return to the indexed location was
7.251 m across six frozen Broadway–Steiner hypotheses and five scan windows.
The filed ties are for a different intersection and cannot constrain the
Broadway–Steiner fit.
[Filed corner record](https://bsm.sfdpw.org/subdmap/subd/CORNER_REC/AB0563_LOT033_C-00001.pdf)

The station 346 field description also places a catch basin 1.341 m south-west
of the screw. The two nearby entries in the SFPUC inlet inventory are 16.42 m
and 22.34 m from the screw. Neither matches the field tie. The mapped kerb arc
is 0.227 m from the screw, compared with a 0.427 m radial field tie. The three
possible Union poses do not supply a repeatable return identifiable as either
the radial tie or the basin. The coordinates of the nearby stormwater inlets
give search locations for independent field control.
[SFPUC stormwater inlet inventory](https://data.sf.gov/d/jtgq-b7c5)

The current Union Street paving award covers both blocks
adjoining Webster. The public project and award pages give the work limits.
The existing-condition control sheets still need to be located.
[City award report](https://sfpublicworks.org/sites/default/files/Commissions/September%2024%2C%202026/Item%205c_PWC%20Union%20Street%20Pave%20award%202026-9-24%20v922b.pdf#page=2)

Both registrations still require identifiable fixed features in the source
captures with measured positions on separated frontages. Match the controls
against the frozen fits and reserve an independent check on each street
before accepting a pose. The coordinate list, map query and six-hypothesis
comparison are on the LiDAR volume under
**work/survey-registration-review-20261214/city-survey-controls**.

### Broadway–Steiner and Union–Webster curb-ramp check

The April 2026 entries in the [Public Works curb-ramp inventory](https://data.sf.gov/d/ch9w-7kih)
give eight distinct State Plane XY positions at each intersection. The
latitude and longitude fields repeat the node and do not distinguish the ramps.
The [catalogue](https://catalog.data.gov/dataset/curb-ramps) lists PDDL-1.0 and
provides no accuracy guarantee. Interpreting the XY columns as California State
Plane Zone III in US survey feet placed the entries within 0.84 m of the city's
mapped kerb lines. The records do not name the point on each ramp that was
surveyed. The separate field slope layer returned no entries at either node.

To screen the frozen fits, count entries with at least ten returns within
1.2 m horizontally and 0.25 m of the reference pavement height. Use the
original 480 s and 960 s windows, which were kept out of both fits. At
Broadway–Steiner the best bounded coverage was seven and six of eight.
The leading native settled hypothesis `h1` had zero in both windows. At
Union–Webster the leading native settled hypothesis `h1` had eight of eight in
each window, and `h5` had eight and seven. These counts locate pavement in
each neighbourhood. Acceptance still requires an identifiable feature at a
measured position. The Union settled fit still has façade p75 of 0.412 m
and hypothesis separation of 1.080, outside the required gates.

The searchable striping titles missed two sheets that span the sites.
Broadway sheet STR-8220.1 shows continental stripes explicitly at Pierce and
Fillmore, with no stripe array drawn at Steiner. The faint transverse lines
in the older imagery still need a capture-era check. Union sheet STR-1574,
sheet 1 revision 9, depicts four conventional transverse pairs at Webster.
The drawing gives a 12-foot width on each approach. The sheet's
Webster revision is historical. It clarifies the intended pattern and leaves
its current pavement extent and the survey registration unverified. The
March 2026 library timestamp dates the scan, and the drawing's revision
table dates its recorded changes. Both Arrow registrations remain pending.
[SFMTA Broadway sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/B_Streets/Broadway/Broadway%20St_STR-8220.1%20%28Pierce%20St%20to%20Octavia%20St%29.pdf),
[Public Works Union sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/U_Streets/Union%20st/Union%20St_Str-1574%20%28Lyon%20St%20to%20Buchannan%20St%29%20See%20Kristen%20Nugent%202026-03-20.pdf)

### Competing Union and Broadway locations

The [five-recording follow-up](bryant-lanes-and-frontage-review.md#five-recordings-checked-on-29-december-2026)
favours Union–Fillmore. The later ground checks and independent kerb test
leave the placement open. Neither Broadway start passed.

The [parked-sweep study](route-intersections-2026-12.md#aerial-and-parked-checks)
tested the Union recording at Fillmore and Webster. Three Fillmore sweeps
passed the 25 cm configuration with separation 1.364, 1.372 and 1.271.
All three Webster sweeps failed. The Broadway–Steiner sweeps still missed the
ground or separation gates, and shifting the location hint to Broadway–Fillmore
did not produce a passing fit. The Union receipt's name and coordinates come
from clip authoring. Keep them as source provenance while location is in review.

A separate check compared the four frozen coarse candidates with the Public
Works street-tree inventory. Use three existing scans per capture, the settled
background and the 480 s and 960 s windows. In 0.35 m plan cells, count vertical
return columns spanning at least 1.30 m over the local height baseline, with
support in at least four height bins. Compare mapped tree points 6–42 m from the
sensor with those columns. Require proximity in at least two of the three scans.
Keep the published fit rotation and translation fixed. Shift the tree points
by 4 m and 7 m in each cardinal direction to measure the chance proximity in
the same street. Columns may be poles, walls or foliage. The inventory's
coordinate precision varies.
[Public Works street-tree inventory](https://data.sf.gov/City-Infrastructure/San-Francisco-Street-Tree-Inventory/tkzw-k3nq)

| Candidate         | Tree points in range | Repeated at 1.0 m | Repeated at 1.5 m | Repeated at 2.0 m | Shifted at 1.5 m |
| ----------------- | -------------------: | ----------------: | ----------------: | ----------------: | ---------------: |
| Union–Fillmore    |                    9 |                 1 |                 4 |                 4 |              0–5 |
| Union–Webster     |                   16 |                 1 |                 2 |                 3 |              0–4 |
| Broadway–Steiner  |                   13 |                 0 |                 3 |                 4 |              0–2 |
| Broadway–Fillmore |                   13 |                 0 |                 1 |                 1 |              0–2 |

The Union fits are within their shifted control ranges. Broadway–Steiner has
the higher count of the Broadway candidates and too few repeated columns to
establish a placement. This screen corroborates neither a wall plane nor a
road edge. Hold both placements until separated fixed controls discriminate
the alternatives. Fresh Arrow readback returned zero accepted scans and zero
crossing rows at Broadway–Steiner and Union–Webster.

#### Frozen inputs for the street-tree comparison

The DataSF extract came from [Public Works Street Tree Inventory](https://data.sf.gov/City-Infrastructure/San-Francisco-Street-Tree-Inventory/tkzw-k3nq),
dataset `tkzw-k3nq`, retrieved on 25 December 2026 UTC. The API selected
`treeid,latitude,longitude,mapdbh,siteinfo,planteddate` with a limit of 4,000.
The filter was latitude 37.7935 through 37.7980 and longitude −122.4374 through
−122.4328, inclusive. The saved 466-row JSON response has SHA-256
`eb89c69f356351121769813841a45cbb4b39c031b9884c9a022960cb09d7b231`.
The screen skipped rows without coordinates and rows whose `siteinfo`
contained “stump”, ignoring case.

| Original capture label | Clip ID                                | Source PCAP SHA-256                                                | First LiDAR packet arrival UTC |
| ---------------------- | -------------------------------------- | ------------------------------------------------------------------ | ------------------------------ |
| Union–Webster          | `4c457c8d-6982-44b8-851c-f01f3bc019f1` | `adc5ccab04e97786700cb516cb8055ab9a5f06e03c9991a2a98158caca3199ea` | 2026-12-10 01:48:53.872853     |
| Broadway–Steiner       | `0968289a-a5ce-44c3-917a-bc24486f5998` | `348432b8b3022270a657385103fc07ee585d1b61c36e19c20aa9036e0d861f90` | 2026-12-10 01:21:20.862182     |

The held-out packet windows were 480.0–490.3 s and 960.0–970.3 s, inclusive,
on the PCAP arrival clock measured from the first packet matching UDP port 2369.
The static scan input uses the first 10.0 s of the extractor’s decoded-point
scan clock for each window and a 0.10 m voxel. The 0.3 s
loop contributes no points to the static inputs. The extraction logs
preserve these settings. The settled inputs use the background exporter’s
first nonempty settled snapshot rule and 0.09 m voxels. The exporter falls
back to the first nonempty background if the replay has no settled snapshot.
The export records the full source rotation interval and does not carry the
selected snapshot timestamp.

| Original capture | Settled replay run                     | Source VRLOG SHA-256                                               | Source rotation interval (Unix ns)          |
| ---------------- | -------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------- |
| Union–Webster    | `4626e162-12f6-4999-9f85-26e6399ff387` | `a558e91347816d9bc026353ff4e392e99d67e21dae6e36c7877e4c90b29fbb47` | `1796867333872798330`–`1796868994679403330` |
| Broadway–Steiner | `c6b6178e-0cb2-4d6a-bd36-95c64b42c92a` | `38549dcaf3fbdb23ab8552bb59ce6ea45a10acf3ce9140c96297ea0bde25d3f2` | `1796865680862127330`–`1796867175770344330` |

The exact comparison inputs were ASCII sensor-frame XYZ points in metres.

| Original capture | Scan input         |  Points | ASCII input SHA-256                                                |
| ---------------- | ------------------ | ------: | ------------------------------------------------------------------ |
| Union–Webster    | Settled background |  43,887 | `39dd1c0848fd8eb51a8dde2e24f942aa8d53cb0b8fab03a33ecdf0c213e1dc4d` |
| Union–Webster    | Held-out 480 s     | 161,373 | `bdf4987aa78efd65385ee95a2b960115246626e55740e0ecf687a876ea668a35` |
| Union–Webster    | Held-out 960 s     | 141,289 | `babcd2109c547b19af807fe8c0e636bacc17d0a297e38fba3aea395a88ba6459` |
| Broadway–Steiner | Settled background |  44,326 | `6b3554a1e4b5e1dacf3de941c7b0300bb8ffb5e2374d128f234c2f141c57dd29` |
| Broadway–Steiner | Held-out 480 s     | 148,248 | `b92cd02fe935e4fac502bdc274eb7254c1ec41ee04d5fb76c644c0427634192c` |
| Broadway–Steiner | Held-out 960 s     | 143,941 | `f98a8b20f92d84031968080defca4994909c8832961ac92eb3792a01ec5d30e5` |

Each receipt supplies one `coarse` result. The comparison transforms sensor XY
with that result’s yaw and horizontal translation into its local WGS84 tangent
plane. Translation is east and north in metres. Yaw is the angle of the sensor’s
positive X axis, measured counterclockwise from east toward north in degrees.
The transform hashes use ASCII bytes of the Python 3.12 JSON array
`[origin_lat_deg, origin_lon_deg, east_m, north_m, yaw_deg]` with compact
separators and no trailing newline. The values come from
`direct.origin`, the first two entries of `direct.best.xyz` and `direct.best.yaw`.
The comparison uses sensor Z for column selection.

| Candidate         | Coarse fit receipt SHA-256                                         | Applied 2D transform SHA-256                                       |
| ----------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Union–Fillmore    | `9208edefe84b440cf41bd70186ea72b10d580ee0f8f83b112155a0a255dc6169` | `ea1f02a93fb150e0493e6baff7d752b83c858ac39c16b252067e015f9104af74` |
| Union–Webster     | `33f22e8abf4639ad681a4fd02261af27e1c24dd7ad1ceebab6df42085897b152` | `77b502f1e0812a5a6a0bb2cb49581361fefcefb99db24bfc26a784b857d1e0c3` |
| Broadway–Steiner  | `1c40b03895d8761b22fa436dbd390103b5f16c26b59b710d9d81d8641f33c3ef` | `e6f3f96359520e6ae0c78911326577e5bb9d268fd8f6f9bb57788d2d934134d0` |
| Broadway–Fillmore | `3f411419c336ab2f639212c3acc190dcf8becaa08e9df539d77e7b87b3db2918` | `69edb8ad26d272be903bc73e037c4fb0e5ba6bc479280aeb86bccd41652b51c9` |

The comparison script SHA-256 is
`5d4c1dd7eb8cf6647146df824e19599977a655e07c93cbe531f39c71c31bec0d`.
It ran with Python 3.12.13, NumPy 2.4.6 and SciPy 1.17.1, with comparison
settings defined in the script. The four fit receipts share configuration SHA-256
`e9578a1859fab72b830b14d304fcf6b91bc5cee34d781a7ed6013dcb8ef632a8`.
The settled VRLOG build commit was
`caa4b62dc2e64b50ee936a5b78a371aaca729594` and the effective configuration SHA-256
was `247a4a648fa76ddd120d8a0a09a53bf5562571afb7c7777f133cc2121e9bd90b`
for both captures. The held-out logs do not identify the extractor binary.
The raw inputs and receipts are retained offline.

### Scott–Clay pre-bump check

Scott–Clay's documented `scott-win.pcapng` matched SHA-256
`dd5eb90c12f418280d65be961861cc98b983fc7473c40cf1f9e121054fc66f93`.
The two fit windows started 30 s and 95 s into this cut. The held-out
windows at 175 s and 255 s also ended before the 320.226 s bump offset.
The prepared reference matched Arrow bundle
`sha256:8ba425790c03a85b46b491a96172ac8378e3161a60ce280ca15febe82c2c6a50`.

| Scott–Clay placement                                 | Ground p95 at 175 / 255 s (m) | Façade p75 at 175 / 255 s (m) |
| ---------------------------------------------------- | ----------------------------: | ----------------------------: |
| Published `gms:01M9HBR7PTWF80WHKJEA93T6Y9`           |                 0.107 / 0.099 |                 0.102 / 0.104 |
| Native candidate `gms:01M9VJN84548TGD3B3RXQJVDQ2` h2 |                 0.258 / 0.266 |                 0.589 / 0.591 |
| Same native fit, h1                                  |                 0.236 / 0.228 |                 0.662 / 0.614 |

The frozen published pose had full rank and used 6,776 and 8,503 points in the
held-out windows. A further test shifted the pose 0.75 m in each cardinal direction
or turned it by 2.5 degrees either way. Every variant had a higher façade p75 on
both windows, ranging from 0.201 to 0.759 m. The fit and comparison used stationary
background and measured reference surfaces, with separate windows for validation.

The original packet cut used for the new replay has SHA-256
`5652df50b3e98173c3d1811b9da22713494a003b9f7e758d5333473fc18b96ba`.
After settling, main build `caa4b62dc2e64b50ee936a5b78a371aaca729594` retained
2,409 rotations across 240.9 s. The source VRLOG fingerprint is
`e04d7c08e8a40ace4be1d2fcbc3118c03244a21af0571c1a837d564c2f87cfa6`.
Its last frame is more than 9 s before the documented bump. The screen tested
observed vehicle box footprints against 182 vertically bounded building polygons.
There were 4,883 observed samples from 29 tracks, including 370 within spatial
tiles shared with buildings, and zero overlapping samples. A conservative
axis-aligned check put the seven invalid footprints at least 9.597 m from observed
vehicle boxes. The 564 coasted rows were counted separately. The screen used the
frozen building export and its corresponding sensor transform.

The approach screen found at least one observed entry from each side. The
local browser replay showed representative west arrival near 6 s, north to south
near 13 s, south to north near 19 s, east to south near 24 s and east to west near
30 s. The published view's Google tiles showed the junction and visible paint
for visual context. The exact review replay reused the published page and its
existing survey summary. The main-built Visualiser also opened the exact four-minute
replay alongside the accepted placement after its verified operator location
was copied onto the isolated replay worker.

The disposable save and readback passed before the versioned Arrow write.
Arrow returned `gms:01M9VMKJEPG659Z4FRDS764AE6` for accumulated scan
`sha256:c79332f6126f14822d1221e664a6ecd8add5776af24a164d25f1d5c7c7f35548`,
with the prior record explicitly empty. Its new model is
`sha256:a22335ad5be7fb17c8af382ab1b8cd197df6505abb34d0a8fd96491962508891`.
The reviewed transform matched the published transform, the site bundle ID
matched the preflight, and the returned scope covers the pre-bump capture.
The reopened record showed one accepted scan and zero crossing marks in
VelocityVisualiser. The published web export still refers to the earlier record.

#### Scott–Clay approach paint

The August 2022 NOAA image and April 2023 3DEP intensity show paired lines around
the four arms. Continental stripes appear in the public-domain May 2024 NAIP
views and February 2025 NOAA image. The NAIP quadrants use 0.60 m pixels, with
acquisition dates of 20 May and 29 May in their tile metadata. The initial
independent fixed-patch comparison gave different offsets across the retained
controls. The park-side paths did not give a unique match, and the two quadrant
crops gave the same offsets where they overlap. They independently date the
restriping and leave a local placement uncertainty.

The NOAA north stripe centres fit a seven-stripe sequence with a 1.509 m
spacing and a maximum centre residual of 0.054 m. Both halves have higher
intensity where the 2025 photo shows paint in all four December 2026 roadside
windows. The correlation ranges from 0.477 to 0.716. The south, east and west
search patches do not show that agreement. A direct end check found no usable
near-rail returns and at most two beyond-rail returns for the three westernmost
north stripes. The eastern half has stronger returns beyond the optical far
rail, so the available returns do not settle its endpoints. All four footprints
remain pending. The north approach needs separately aligned imagery, a dated
marking drawing or additional observations of both rails. The other three also
need stripe and end correspondence before a shared pattern can be saved.

SFMTA sheet STR-7848.1 revision 12 records the upgrade to staggered
continental stripes on 15 December 2023 and depicts all four approaches.
The Scott north sketch shows seven bars, consistent with the fit to the
February 2025 image. The 1974 Scott sheet depicts the earlier layout.
Neither sheet fixes the present pavement ends to independently measured local
control. The September 2025 NOAA airborne index has no tile at Scott–Clay.
These sources alone left all four approaches open. The two drives below
provide the missing northern measurements.
[SFMTA current Clay sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/C_Streets/Clay%20st/Clay%20St_Str-7848.1%20%28Walnut%20St%20to%20Pierce%20St%29.pdf),
[Public Works historical Scott sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/S_Streets/Scott%20st/Scott%20st_Str-5317%20%28Clay%20St%20and%20Jackson%20St%29.pdf)

#### Which Scott crossing can we save?

**North only.** On 30 December 2026 I saved seven stripes for historical
display at DataSF node `26819000`. Two moving surveys located both ends of
each stripe. The earlier [stationary intensity check](survey-crosswalk-display.md#can-the-original-returns-locate-both-ends)
alone could not do that. Leave the other three approaches open.

##### Does the registered cut belong to the replay?

Yes. The [longer capture and public VRLOG](survey-crosswalk-display.md#what-the-two-recordings-settle)
cover the same street before the scanner moved. The registration uses a
311 s extract from `scott-win.pcapng`. The extract and the longer capture
have different file hashes and clocks in microseconds and nanoseconds.
Multiply each packet time in the extract by 1,000. Starting at zero-based
packet 1,653,973 in the longer capture, **all 559,799 timestamps and all
1,266-byte LiDAR payloads matched in order**. The concatenated payloads
have SHA-256 `be5efa4016a6b010becab4d771b713c2a475ec4fbcfaf294de4ffc6b12ffc586`.

Keep the public interval [`1796693870120191330`, `1796695064226558330`) ns,
ending five seconds before the bump. The two registration records have
identical sensor-to-site matrices. Neither the comparison nor a later drive
extends the stationary placement beyond the bump.

##### Which moving measurements agree?

Use the [December drive method](#what-do-the-californiasteiner-drives-add)
and `config/experiments/route-slam/december.json` (SHA-256
`4edd6e73d192afb6744e1a0eafb743ddad0a09331fcb361d9336fac754bb72fa`).
The observations are
first-party Pandar40P returns from 7 December local time. Take seconds from
`2026-12-08T01:28:09Z`, including the start and excluding the end. Pass A
ends at Scott. Pass B starts there after the bump and uses its own moving
trajectory. Each has a separate anchor and a forward trajectory.

| Input                                | A                                                                  | B                                                                  |
| ------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Leg and seconds                      | `to-scott`, 500–510                                                | `scott-california`, 1,813–1,822                                    |
| Anchor                               | End                                                                | Start                                                              |
| Matched rotations / motion-corrected | 90 / 80                                                            | 70 / 58                                                            |
| Packets SHA-256                      | `cb9c35bfca4667abc495281d9d9a9b7b2cb48d7c1a530c537f36a9d6c0d76a3a` | `a07155b111bad8db1fc8abedf51bb896331b2b545746072a960441fd52ea241e` |
| Trajectory SHA-256                   | `518a5857e5232f4063de8e4b5035cd53b66ac91928dcf0bb09cc5c8afeddfb29` | `64cf05be13580410efe09d41af30e76ee03eb531a879db82cc43dce3599c053d` |
| Anchor SHA-256                       | `7ba10c4647cf207e0927ae3f8b89444d446e8184c74e32834b870de13abc75e6` | `ca2064e6f4231b1a596efb8b78bf9486a97927a0133abc11f5eb2d4eed792e90` |

Take 60 stationary quarter-second windows at 10, 30, …, 1,190 s from
the first complete packet, 54,670 ns after the first public frame.
Use the [Laguna controls](#which-recording-fixes-the-position) about
(−17, −48, 69) m east, north and up in the site frame, within 40 m on
each horizontal axis. Of 7,496 centres, fit on 136 east-facing wall,
58 north-facing wall and 4,725 ground controls. Hold out 190, 181 and
2,206 respectively. The stationary point sample has SHA-256
`b866017b292b3ab3e64e7893e2d14715457c4b34f584bcb9544b12b0141ef181`
and the ground grid `2bcf78dd927c9e31c95ae8e0f167f833ac208e4047738ed52b980d6cd6946950`.
The fit uses neither road paint nor traffic.

| Pass | Best of eight starts / best ending over 1 m away | Translation (m)        | Rotation vector (°)    | Held-out p95 east / north / ground (m) |
| ---- | -----------------------------------------------: | ---------------------- | ---------------------- | -------------------------------------- |
| A    |                                  0.7044 / 0.3428 | +0.040, −0.014, −0.005 | +0.034, −0.003, +0.109 | 0.069 / 0.084 / 0.066                  |
| B    |                                  0.7277 / 0.3967 | +0.018, −0.314, +0.059 | −0.231, −0.247, −0.293 | 0.070 / 0.123 / 0.081                  |

The whole-pass errors hid a problem. In B from 1,818 to 1,820 s the
north wall p95 reached 0.232 m. Later rotations lacked a matched north
wall. Refit each rotation from its pass solution. Take every third return
before 0.18 m voxel sampling instead of every ninth. Require at least
20, 20 and 100 held-out matches within 0.36 m and p95 normal errors
below 0.20 m for all three groups on both fit and holdout sets.
Apply this screen before inspecting intensity. It tests repeatability
against the shared reference and cannot establish absolute survey accuracy.

| Pass |    Kept | Minimum held-out counts | Worst retained p95 (m) | SHA-256 of retained start seconds, ordered little-endian float32   |
| ---- | ------: | ----------------------- | ---------------------- | ------------------------------------------------------------------ |
| A    | 79 / 80 | 74 / 29 / 1,232         | 0.100 / 0.173 / 0.083  | `a4d68ca0175d83015e9c36efe42f677856d386b7e13470add29d14526450bd83` |
| B    | 43 / 58 | 105 / 90 / 726          | 0.105 / 0.112 / 0.171  | `32f92f1aef5045ef2c2a14d4f84c0f4f444882e70c4da24c5292587f4bfe83c6` |

##### What do the four approaches show?

Use February 2025 NOAA imagery only to choose the search area. In site
metres take (−23.815920, −38.093239) as origin. Use (0.989031, 0.150190)
across and (0.150190, −0.989032) along the northern and southern stripes.
Swap axes for east and west. The table gives the first station and the
search interval along the stripe. Test seven stations 1.524 m apart on
each side. Compare the two drives first with a single fit per pass, then
with the individual rotations above.

| Side  | First station (m) | Interval (m)   | Largest end difference, pass / rotation (m) | Largest error from common pattern, A / B (m) | Clear windows out of 60 |
| ----- | ----------------: | -------------- | ------------------------------------------: | -------------------------------------------: | ----------------------: |
| North |             −0.15 | −1.10 to 3.45  |                               0.287 / 0.129 |                                0.131 / 0.152 |                      40 |
| East  |              4.55 | 10.20 to 14.65 |                               0.132 / 0.052 |                                0.171 / 0.137 |                       0 |
| South |             −0.18 | 15.00 to 19.40 |                               0.478 / 0.213 |                                0.131 / 0.161 |                       0 |
| West  |              4.55 | −6.00 to −1.62 |                               0.093 / 0.081 |                                0.065 / 0.061 |                      54 |

Use the [Laguna intensity profiles](#where-did-the-paint-end) with a
brightness threshold of 105 out of 255. Start 0.55 m into each interval.
Take sections every 0.30 m until 0.45 m before its far end. Allow 0.17 m
either side of the section and 0.76 m either side of the station. Require
at least four sections with a single bright run 0.35–0.90 m wide. Fit a
Theil–Sen line through their centres. Search within 0.215 m of that line
and up to 1 m beyond the interval for the two ends.

North gave 11–12 usable sections per stripe per pass. For every end take
two bands 0.33 m long centred 0.20 m inside and outside. Each band had
at least 29 returns from three or more rotations. The inside medians
were 121–200 and the outside medians 53–74. Moving the threshold from 95
to 115 in steps of five moved the ends by at most 0.017 m. No interior
break repeated. The common width is **0.597 m**, perpendicular spacing
**1.513 m** and length **4.446 m**.

A clear stationary window needs four or more returns in each 0.45 m
end band inside the outline. The p95 absolute height error must be at
most 0.20 m in both bands and across the footprint. North passed from
50 to 1,190 s in 40 windows. The nearest mapped kerb and building were
0.487 and 5.304 m away.

- **East** had no clear far end. Four cells there repeatedly showed
  returns 0.20–1.50 m above ground. Check that terminal at road level.
- **South** had no clear far end either. Fourteen cells reached
  1.50–4.95 m above ground. The 0.213 m difference between passes also
  exceeds 0.20 m. Locate the end independently before fitting a pattern.
- **West** had good agreement and 54 clear windows. The predicted kerb
  snap to DataSF `emxt-b6yg/2054` moves a corner 0.376 m inwards, leaving
  paint outside the outline. Check the [change in level](#where-does-the-surface-rise-on-the-west-approach)
  there. Keep both the measured width and the containment check.

The conflict is at the **northwestern end of the northernmost stripe
on the west approach**. Its trial footprint overlaps the mapped kerb
polygon by 0.574 m². The disputed corner of the shared outline is at
(−29.035, −43.344) m east and north in the site frame. To repeat the
test, take the final station of the seven-stripe fit from the south.
Use its rectangular footprint, 0.61353 m wide and 4.49423 m long in
plan. Keep returns less than 0.14 m from the terrain with intensity at
least 105. Count points strictly inside the mapped kerb polygon and
measure their shortest horizontal distance to its boundary.

| Sample     | Bright | Inside | Rotations or stationary windows with hits | Over 0.20 m inside | Over 0.20 m inside after tightening |
| ---------- | -----: | -----: | ----------------------------------------: | -----------------: | ----------------------------------: |
| A          | 10,249 |  1,877 |                                   79 / 79 |                630 |                                 344 |
| B          |  4,178 |    875 |                                   41 / 43 |                279 |                                 154 |
| Stationary | 16,099 |  3,166 |                                   60 / 60 |                748 |                                 112 |

The last column raises the threshold to 115 and excludes the outer
0.05 m on all four sides of the stripe. Median heights inside the
polygon in the first test were 0.025, 0.029 and 0.031 m below the
terrain. The conflict repeats in all three samples. They share the same
reference and include repeated beams. These counts cannot identify a
kerb face or determine whether a dropped kerb, a mapping error or a
placement error explains the overlap. The height profiles below test where the
surface rises.

##### Where does the surface rise on the west approach?

The mapped kerb cuts through measured paint on the west approach. At the
disputed corner the surface **falls** towards the inside of the polygon
in all four samples.
A rise of about 16 cm occurs farther in. It fades towards the west.
This makes the mapped line a poor place to end the stripe.

Project the disputed corner onto the closest segment of DataSF
`emxt-b6yg/2054`. This gives (−28.975906, −43.714915) m. Measure distance
along the boundary from there, increasing eastwards. Call this distance
the station. Across the line measure signed distance to the nearest
segment, positive inside the polygon. Take 3DEP points
within 12 m on each horizontal axis of (−29, −43) m and ground recordings
within 5 m on each axis of the same point. The corner is **+0.376 m**.
Take sections within 0.25 m of each station. Use site heights within
0.35 m of the ground grid, regardless of intensity.

Compare the median height in [−0.45, −0.10) m with [+0.10, +0.45) m.
Then compare [+0.70, +1.05) m with [+1.35, +1.70) m. The second pair
brackets the rise seen in the original height profiles. Take inside minus
outside for each pair. Pair returns within each rotation or stationary
window and take the median of those differences. Require ten contributing
rotations or windows per pair. For April 2023 3DEP take class 2 with flag
bit 0x04 clear and at least three points per band. Compare the two band
medians directly. A dash means insufficient support.

| Station (m) | Pair       | 3DEP (cm) | Stationary (cm) | Drive A (cm) | Drive B (cm) |
| ----------: | ---------- | --------: | --------------: | -----------: | -----------: |
|       −2.50 | Map line   |      −1.0 |            −2.2 |         −1.8 |         −1.8 |
|       −2.50 | Farther in |      +4.0 |            +1.2 |         +0.9 |         +1.3 |
|        0.00 | Map line   |      −3.0 |            −1.7 |         −2.7 |         −2.7 |
|        0.00 | Farther in |     +16.5 |               — |        +15.6 |        +16.0 |
|       +0.50 | Map line   |      −1.5 |            −2.2 |         −2.8 |         −2.4 |
|       +0.50 | Farther in |     +15.0 |           +14.5 |        +14.8 |        +14.9 |
|       +1.50 | Map line   |      −5.0 |            −4.7 |         −4.7 |         −3.9 |
|       +1.50 | Farther in |     +14.0 |           +14.2 |        +14.0 |        +13.7 |

At station zero, **none** of 60 stationary windows, 48 rotations in A
or 16 in B showed a rise over 10 cm across the map line. Farther in,
30 of 31 rotations in A and all 19 in B did. The stationary beams missed
one of those bands. Half a metre east, 60 of 60 stationary windows,
41 of 41 rotations in A and 20 of 21 in B exceeded 10 cm farther in.
At station −2.50 m none of 58 windows, 40 rotations in A or 15 in B did.
Between stations −1.00 and −0.50 m, the median rise farther in increased
from 3.4 to 14.5 cm in A, 3.8 to 15.0 cm in B and 6 to 15 cm in 3DEP.

For a narrower check, move a section centre from +0.55 to +1.70 m into
the polygon in 0.05 m steps. Take 0.20 m bands on either side with a
0.05 m gap from the centre to each band. At station +0.50 m the largest
median rise occurs at **+1.15 m** in all three ground recordings.
At station zero only B has a narrow pair with ten or more contributing
rotations and a median rise of at least 10 cm. Its maximum is at +1.20 m.
The step size describes sampling. It cannot establish 5 cm accuracy.

These checks use the same [two drives](#which-scott-crossing-can-we-save),
stationary sample, accepted pose, terrain and
[airborne array](#would-a-different-placement-explain-the-discrepancy).
The fixed feature collection has SHA-256
`71e728e32e949c3b48fec17097995d4140849f698b80a4d799b2963a7347d33a`.
Start each whole-pass fit at identity and refit each rotation as above.
Both retained time hashes match. In B the whole-pass north translation
rounds to −0.313 m here and the held-out north and ground p95 to 0.124
and 0.082 m. These differ by 1 mm from the earlier rounded results.
The passes share a reference. Their agreement cannot remove common error.

**Keep west pending.** At this corner Gerardus would snap the outline
0.376 m onto the mapped boundary, cutting off paint. Moving the entire
kerb by 1.15 m would ignore the change west of the corner. Check the
local kerb face and the transition between stations −1.00 and −0.50 m
against an independent survey or a close transverse profile. If confirmed,
correct the local kerb reference, repeat the snap and containment checks
and reopen the saved result before export. Keep the measured bar width
and the accepted recording position.

##### Can one rotation locate the western kerb?

**The rise repeats. Its exact position remains uncertain.** At the
disputed corner the closest ordered pairs in a single rotation
were 0.49 m apart in A and 0.43 m in B. Neither drive locates
the face closely enough to settle where the striped outline should end.

On 31 December 2026 I reprocessed recordings from the [two drives](#which-moving-measurements-agree)
and matched both retained time hashes. I used the [same station and distance axes](#where-does-the-surface-rise-on-the-west-approach)
and compared one rotation at a time. For the stationary sample I used
one quarter-second window at a time. For April 2023 3DEP I pooled the
ground points within each section. The airborne array has SHA-256
`1152cd526f5558e9929490be16199f102a8ba9186b144153f05edf50ebbe5af3`.
Keep the same class and flag filters for 3DEP and the same height limit
for all four samples. Use points within 3.8 m east or west of −29 m
and between −45 and −40 m north.

1. Centre eleven sections at stations −1.25 to +1.25 m, every 0.25 m.
   Use points less than 0.125 m along the boundary from the centre.
2. Take the median site height in each of two bands inside the polygon,
   [0.50, 0.85) and [1.50, 1.85) m. Count a pair when both bands have
   at least one point in the same section and sample. Subtract the first
   median from the second.
3. For rises of 0.10 to 0.21 m inclusive, look between 0.65 m inclusive
   and 1.65 m exclusive. Take the greatest distance within 0.035 m in
   height of the lower median and the least distance within 0.035 m of
   the upper median. Count an ordered pair only when both returns exist
   and the second lies farther inside. The difference is the gap.

| Source     | Pairs | Ordered | Gap ≤ 0.20 m | Gap ≤ 0.35 m | Median ordered gap (m) |
| ---------- | ----: | ------: | -----------: | -----------: | ---------------------: |
| A          |   293 |      72 |            0 |            2 |                   0.54 |
| B          |   111 |      45 |            0 |            0 |                   0.52 |
| Stationary |   178 |      58 |            0 |            0 |                   0.55 |
| 3DEP       |    11 |       9 |            2 |            8 |                   0.25 |

Each rotation can contribute to several sections. The counts describe
sampling, and the two gap limits illustrate its sensitivity. Neither
limit gives a position error bound. At station zero A supplied 27 pairs
with a median rise of 0.152 m and B supplied 11 with 0.160 m. Seven and
six respectively were ordered. Even the intersection of those gaps
extends from +0.888 to +1.187 m for A and +0.956 to +1.234 m for B.
The stationary sample missed a band. The 3DEP gap ran from +1.120 to
+1.370 m. A sloping transition can also give ordered returns.

Changing the height tolerance to 0.025 or 0.045 m left all three
ground recordings without a gap of 0.20 m or less on the original
grid. Centring ten sections at −1.125 to +1.125 m instead, with the
original tolerance, gave **one** such gap in A at −0.625 m. It was
0.1995 m wide and at least one band had only one point. B had three ordered
pairs there. Its smallest gap was 0.60 m. The short gap did not recur.

Measure a transverse profile from +0.50 to +1.85 m at station zero and
across the transition from −1.00 to −0.50 m. Tie the kerb face, dropped
section if present and paint end to a fixed control. Keep west pending.

I also reopened the pre-bump VRLOG in VelocityVisualiser
at `854026c1ccb14423fa79ac5ffaec07c5de67b7e2` with the existing server
at `2568f8ac67227d41d468ef09fc135a04a7fa769b`. I selected the saved
pose for comparison. Street Painter showed four vertices and seven
0.60 m stripes on the **north** crossing. The [saved revision and both
array hashes](#what-survived-saving-and-export) still matched the public
vectors when I read Arrow again. Both reviewed lane windows remain.

##### What survived saving and export?

The northern road crown put the pattern inferred from four corner heights
up to 0.230 m from the surface. Fit a plane by least squares to the ground
grid sampled at 21 by 11 evenly spaced positions across and along the
outline, including its corners. Update only the heights of the first
endpoint, step and span. Keep the draped outline and all horizontal
coordinates. The largest discrepancy fell to 0.132 m at 25 points per
stripe and was 0.155 m over a 201 by 101 check across the whole footprint.

After a disposable trial, recheck the empty street-use layer and the
[pre-bump decision and bundle](#scottclay-pre-bump-check) on `808580ced`.
One `EditStreetUse` added the north crossing. `ListStreetUse` and site-frame
GeoJSON agreed on its ID, revision, tags and outline. No coordinate moved
by more than 0.001 mm horizontally or 0.29 mm vertically. The site model,
fixed features, ground, placement and proposal list stayed unchanged.

| Record                 | Identifier                                                         |
| ---------------------- | ------------------------------------------------------------------ |
| Scan SHA-256           | `c79332f6126f14822d1221e664a6ecd8add5776af24a164d25f1d5c7c7f35548` |
| Model SHA-256          | `a22335ad5be7fb17c8af382ab1b8cd197df6505abb34d0a8fd96491962508891` |
| Feature                | `gms:01MB4Q58RVZNBG28QPVZNSTVBZ`                                   |
| Revision               | `gms:01MB4Q58SDFZGD1S2HNB7EQ7Q2`                                   |
| Crossing array SHA-256 | `3815819c4def64c9d4171023f17ce1a28c06479a117739354d0d4bcc797170fc` |
| Paint array SHA-256    | `58518ae4ae9b00338b994a46f0c46be3e5787eb7d173957070d4ecc221f52062` |

Hash compact JSON in Python with sorted keys, ASCII escaping and no
non-finite numbers. VelocityVisualiser at
`a2d4594436a196a639a09d1918988520a3df2df1` reopened that feature at
04:04 and 17:35, with four vertices and seven 0.60 m stripes. Street
Painter showed a saved-pose comparison. The direct VRLOG had no run
binding. No placement was accepted from that view.

The full export and `scene-vectors.py scott-clay --crosswalks-only` with
the scan above agreed exactly. The pose scored 0.021 on 8,000 background
samples against 0.012 for the best translation of 2 m or rotation of 5°.
On all 11,939 frames the [vehicle check](survey-crosswalk-display.md#what-the-two-recordings-settle)
found **zero building intersections** among 26,773 car and bus samples on
184 tracks. Test the reported boxes, displayed boxes and trail points
in plan before any inset or vertical exclusion. Include bounds for
uncertain buildings. The full export had 166 usable and 23 uncertain
footprints, the public scene 163 and 26, and the Arrow reference 344 and
zero. The source matches had zero consecutive misses. The check covers
these vehicle classes and the retained interval only.

**Preserve both reviewed lanes.** Replacing all vectors would drop the
northbound and southbound Scott Street lanes. The crossing-only preview
added just the checked array to the public vectors. Both lane windows
still name the original VRLOG and exact pre-bump interval. Using
`createCrosswalkHeight` in sensor axes and the [triangle check](#does-any-paint-go-under-the-survey-surface)
on each export gave 84 supported vertices, 70 paint triangles and 286
intersections. Display clearance was 54–68 mm on both surfaces.

I checked the full preview at 244.8 s and the crossing-only preview at
1,055.2 s at 90° and 42°. The latter showed both lane directions and a
vehicle over the seven stripes. The [public scene](https://velocity.report/surveys/scott-clay/?debug=true&replay-source=published&replay-paused=1&replay-time=1055.2#evidence)
loaded Google imagery without the new paint. Google returned HTTP 403
on both the temporary origin and `localhost:8090`. Check the combined
view on an authorised origin before publication. No public asset changed.

##### Does the rendered north crossing fit the recording?

**Release the seven northern stripes for historical display.** The independent
[mobile measurements](#which-moving-measurements-agree) locate both ends.
The stationary recording supports the stripe interiors and the southern
ends. Keep the apparent offset against the [road texture](#did-the-local-height-explain-the-offset)
visible for review. Use the ground and return checks below to assess position. The texture
provides context only.

On 30 December 2026 I reopened the [pre-bump recording](../../ui/december-survey-scene-review.md#scott-replay-scope)
in VelocityVisualiser on Hydra. The app was built at `a2d4594436a196a639a09d1918988520a3df2df1`.
Its Visualiser source tree `2034151584c02e810588800b8bbdab6fc7f93964` matched
main at `73b36633b102fc82082e5d8134d4a1300f7d3eee`. In **Align** I opened
decision `DS764AE6` on `808580ced` as a comparison. In **Paint streets**
the [saved feature](#what-survived-saving-and-export) showed four vertices
and seven 0.60 m stripes. Cars `a288` at 17:35 and `a997` at 04:04 crossed
the selected mark. Refresh returned one mark. This replay contains
foreground points only. The separate packet check below uses road returns.

Generate the mesh with `createCrosswalkHeight` and `createCrosswalkPaint`
on the public ground and the fresh Arrow crossing. Convert the vertices
back to sensor axes and apply the published sensor-to-site matrix, including
the 60 mm display lift. Take the midpoint of each pair of vertices at
each end. The greatest horizontal difference from the 14 saved end centres
was **26.1 mm**. All 84 vertices lay inside the saved quadrilateral, with
5.2 mm minimum clearance. The rendered widths in plan were 595–603 mm.
The stored pattern has one width. The small differences come from draping
in the tilted sensor frame.

###### Can the stationary returns detect a shift?

Use the [60 packet windows](survey-crosswalk-display.md#can-the-original-returns-locate-both-ends)
at 10, 30, …, 1,190 s, each 0.25 s long. Keep returns less than 0.14 m
from the terrain. Treat intensity of at least 105 as bright. For each
stripe use the chord between rendered end centres as the longitudinal
axis. Interpolate centre and half-width between the six mesh sections.
Compare bright returns inside and dark returns outside, keeping the same
points for every displacement.

For the sides, use the central length after removing 0.45 m at each end
and take points up to 0.72 m either side of the centre. For each end
use points within 0.75 m along the stripe and 0.215 m either side of
the centre. Move the test boundary only. Positive side shifts run
towards the next stripe. Positive end shifts shorten the stripe.

Within each stripe, half of the recording and brightness class, average
the fraction correctly sided in each contributing window. Require at
least three windows per class per half. Give each class, half and
qualifying stripe equal weight. The figures are percentages of agreement
with this intensity test. Adjacent returns and repeated beams are correlated.

| Test         | Stripes | −40 cm | −20 cm |    −10 cm |     Saved | +10 cm | +20 cm | +40 cm |
| ------------ | ------: | -----: | -----: | --------: | --------: | -----: | -----: | -----: |
| Across       |       7 |  42.68 |  71.20 |     85.33 | **97.63** |  85.60 |  71.95 |  43.83 |
| Southern end |       7 |  67.63 |  81.77 |     88.48 | **99.86** |  96.25 |  92.47 |  70.34 |
| Northern end |       1 |  50.00 |  68.87 | **92.29** |     73.77 |  50.00 |  50.00 |  50.00 |

Individual side scores ranged from 95.8% to 98.9% at the saved position.
Only stripe six from the west supported the northern test. It favoured
a 10 cm extension. Some southern ends gave the same score over several
offsets. The beams leave gaps. Using thresholds 95 and 115 or a 0.10 m
height tolerance gave 97.45–97.65% across and 99.84–99.89% at the southern
end. Retain the shared fit from the two drives. The stationary samples
alone cannot determine seven lengths.

###### Would a different placement explain the discrepancy?

I compared the accepted pose with fixed translations, keeping paint
and traffic out of the placement test. Screening the February 2025 NOAA
image at grey level 225 placed the seven southern ends 1.04–1.11 m
farther north along the stripes. This is within the imagery's stated
1.5 m circular error. As a stress test I included a move of 0.10 m
across and −1.08 m along the approach. It fails the ground check.
No coordinates came from Google imagery.

Use the [continuous ground test](bryant-lanes-and-frontage-review.md#where-does-the-ground-disagree)
on the 175 and 255 s held-out scans of the short capture. Of 1,537 patches,
1,534 were within 0.20 m at the accepted pose. For vertical surfaces take
one stationary return per 0.17 m site voxel per window, relative to the
sensor position. Use the mean in voxels present in at least five windows.
Keep heights 0.35–5 m above terrain and horizontal ranges under 55 m.
Compare with April 2023 3DEP classes 1 and 2, flag bit 0x04 clear, within
60 m on each horizontal axis and 0.35–5.6 m above terrain.

For each centre use the nearest 14 points including itself. Divide the
centred scatter matrix by 14. Require the smallest eigenvalue below
0.0016 m² and below 5.5% of the second, with the second above 0.012 m².
Use the eigenvector of the smallest eigenvalue as normal. Require the last
neighbour within 0.90 m and absolute vertical normal component below 0.20. Split the 3,548 stationary centres
at absolute east normal component 0.65. Of the ten nearest aerial centres
take the nearest within 0.45 m whose normal agrees within 15° up to sign.
Count matches within 0.20 m along the aerial normal over all matched
centres. A dash means no match. The second group at the accepted pose
covers a single patch just 1.21 m wide from east to west. Its 16 centres do not
constitute 16 independent landmarks.

| Shift in the [approach axes](#what-do-the-four-approaches-show) | Ground p95 (m) | East component ≥ 0.65 | East component < 0.65 |
| --------------------------------------------------------------- | -------------: | --------------------: | --------------------: |
| None                                                            |          0.095 |             520 / 522 |               16 / 16 |
| Along −0.40 m                                                   |          0.136 |             465 / 492 |                 3 / 8 |
| Along +0.40 m                                                   |          0.145 |             485 / 516 |                 1 / 7 |
| Across −0.40 m                                                  |          0.143 |                0 / 96 |                4 / 11 |
| Across +0.40 m                                                  |          0.106 |               6 / 247 |                 0 / 6 |
| Across +0.10 m, along −1.08 m                                   |          0.249 |             325 / 339 |                     — |

The [registration bundle](#scottclay-pre-bump-check), source recordings,
[feature and revision](#what-survived-saving-and-export) remain unchanged.
The following SHA-256 values identify the comparison inputs and export.

| Input or export                                                                                          | SHA-256                                                            |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 3DEP site array                                                                                          | `1152cd526f5558e9929490be16199f102a8ba9186b144153f05edf50ebbe5af3` |
| NOAA crop PNG                                                                                            | `0676b01f4abac38ee4eaa689340d85c01ac4b19d2b6ad95b0176da6ac1811925` |
| 175 s XYZ                                                                                                | `371a490a7b62f4f7c7d7213e2c237bbd208c6dc7f3ef64315d40b43b400ba2b8` |
| 255 s XYZ                                                                                                | `c1617d9105b365b4e7d5d8dc32953557d0d7ddaa53b999c3ef399829b80e7774` |
| Sixty windows, site east, north, height residual, intensity, channel and second as little-endian float32 | `b866017b292b3ab3e64e7893e2d14715457c4b34f584bcb9544b12b0141ef181` |
| Original compressed vectors                                                                              | `d54da2de1e8171280f1af9a36ae45790b40de20b3596616fea226d38baf2f2c1` |
| Compressed vectors with north crossing                                                                   | `ab689f22a4e8e3854ca3d86a59e7f27664371ec2adc35ed07b14ef8282b8ba29` |

The only decoded change is the `crosswalks` array from the accepted Arrow
scan. Both reviewed lane IDs, both time windows, the ground, the placement,
the 11,939 frames and the speed summaries remain as published. The crossing
is for historical display only. The [west kerb](#where-does-the-surface-rise-on-the-west-approach)
and the other two approaches still need verification.

###### What did the public replay show?

On 30 December 2026 the [deployment of #1585](https://github.com/banshee-data/velocity.report/actions/runs/52883861761)
served the compressed vectors above. The manifest, placement, part header,
index and timeline also matched commit
`f4de568e5502feb05ee48c4c878c8445a8a85ca0` byte for byte. A fresh export
from the same scan matched the public crossing array.

Open [04:04](https://velocity.report/surveys/scott-clay/?debug=true&replay-source=published&replay-paused=1&replay-time=244.8#evidence)
or [17:35](https://velocity.report/surveys/scott-clay/?debug=true&replay-source=published&replay-paused=1&replay-time=1055.2#evidence).
Use **Frame a saved crossing** in the camera controls. At both times,
**Overhead** (90°) and **Oblique** (42°) showed seven parallel stripes
between the kerbs, both lane directions and a vehicle over the crossing.
The road texture looked offset with Google 3D imagery on. At 17:35,
turning off **Crosswalks** removed the white overlay and left the texture.
**Show paint through scenery** revealed no missing stripe in either view.
The [return and ground checks](#does-the-rendered-north-crossing-fit-the-recording)
still govern position and height.

The two local 830 × 410 JPEGs at 17:35 show the survey with Google 3D
imagery switched off. Their SHA-256 digests identify this inspection only.

| View     | SHA-256                                                            |
| -------- | ------------------------------------------------------------------ |
| Overhead | `3af6cd3f5ee9fb181f52793ba4a2a2a171e9d8f272a3783d794706943a64204e` |
| Oblique  | `ca81070b850c79cb0f0e6758e9b705365dcce51379bc7a2b8ee62fef5343864f` |

### California–Steiner and Polk–Jackson placement differences

Both captured files matched their receipts and the Arrow registration capture IDs.
The local copies matched the exact prepared bundle IDs named by Arrow and the
public placements. Frozen poses were evaluated without refinement on original
120 s and 560 s windows. The test used the prepared references in a disposable
store, without the canonical accepted-scan layer.

| Site and pose                                               | Ground p95 at 120 / 560 s (m) | Façade p75 at 120 / 560 s (m) |
| ----------------------------------------------------------- | ----------------------------: | ----------------------------: |
| California–Steiner, Arrow `gms:01M9E0B4NY2YT39D6DM2T8ZZY3`  |                 0.173 / 0.176 |                 0.112 / 0.107 |
| California–Steiner, public `gms:01M9HB92B5DASFQ3HY2WND0QR5` |                 0.189 / 0.177 |                 0.113 / 0.107 |
| Polk–Jackson, Arrow `gms:01M9DYG129VWF6GDPQEZ92VP7X`        |                 0.207 / 0.299 |                 0.096 / 0.085 |
| Polk–Jackson, public `gms:01M9HB2GCTYN2MW2FRFJ2DTG9P`       |                 0.287 / 0.301 |                 0.114 / 0.106 |

The two California–Steiner poses differ by 0.013 m and 0.020°. Both meet these
residual thresholds. Review still requires independent controls in each street
direction and the exact Arrow-backed observed-vehicle check. The two Polk–Jackson
poses fail the ground threshold; both stay in review.

### California–Steiner paint dates and endpoints

The accepted California–Steiner registration reopened in Visualiser on its archived
21-minute run. Drawing the saved pose immediately after switching sites initially reused
the previous site frame. Loading the prepared reference allowed Visualiser to reselect
the accepted Arrow record and open Street Painter. It showed zero saved marks. The
published Google view was checked overhead for context.

April 2023 3DEP put the stripe centres about 1.20 to 1.23 m apart. The February 2025
NOAA image shows a newer spacing of about 1.52 to 1.55 m. The original capture confirms
all seven north stripe centres at 80, 315 and 560 s. Five sampled windows cover the north
footprint with full-patch ground p95 of 1.503 to 2.122 m. None had enough measured paint
and adjacent gap returns to confirm a stripe at the far terminal. The opposing terminal
had evidence for at most three stripes per window. The paint phase is corroborated and
the full extent is still open.

The city sheets STR-7760.5 and STR-7897.2 depict the north crossing with a nominal 22 ft
stripe span. Their July 2024 revisions depict nine and eight north bars respectively.
The adjacent STR-7897.3 begins beyond the intersection. [Public Works' paving record](https://sfpublicworks.org/VL60)
shows the California section between Steiner and Pierce was resurfaced. Obtain a dated
post-paving view or a field measurement that establishes the far terminal and the
full span of the seven-bar layout before saving it. The five capture windows and four
source-sheet receipts are on the LiDAR volume under
`work/survey-registration-review-20261214/california-steiner`.

### What do the California–Steiner drives add?

**Both drives show all seven southern stripes.** On 30 December 2026 I saved the
south crossing for historical display. The other three approaches still need
evidence. The [last 14 public frames](survey-end-motion.md#did-the-scanner-move-at-californiasteiner)
show why the scene needs a separate recording review.

| Side  | Evidence from the moving sensor                                                                                                                               | Decision                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| South | Seven stripes in each pass. All 14 ends agree within 0.071 m.                                                                                                 | Saved. Check the combined imagery and replay before release.                                                            |
| North | Seven centres repeat. On stripes four and seven from the west, the northern ends of the bright runs differ by about 0.33 and 0.44 m.                          | [The original returns](#does-a-second-test-settle-the-northern-ends) leave stripe two and a possible break on six open. |
| West  | Eleven centre lines repeat. A painted line joins the fourth stripe from the north. The trial pattern departs from the terrain by up to 0.275 m.               | Separate the adjoining line and verify the road profile before fitting the ends.                                        |
| East  | The arrival pass resolves nine consecutive centre lines in the middle and south of the marking. It misses the first two northern positions seen on departure. | Check the northern edge and distinguish the separate bright band to the east before counting the whole crossing.        |

#### Which controls locate the south crossing?

Use the [California inputs](#inputs-for-the-three-comparisons) for the
7 December survey, Arrow site `808580c89`, DataSF node `26633000` and
decision `gms:01M9E0B4NY2YT39D6DM2T8ZZY3`. The two passes used the
same first-party Pandar40P session. Times below are seconds from
`2026-12-08T01:28:09Z`, including the start and excluding the end.

| Pass         | Window (s) | Matched rotations / used | Packet file SHA-256                                                |
| ------------ | ---------- | -----------------------: | ------------------------------------------------------------------ |
| A, arrival   | 1950–1958  |                  73 / 66 | `a07155b111bad8db1fc8abedf51bb896331b2b545746072a960441fd52ea241e` |
| B, departure | 3336–3342  |                  56 / 52 | `873e41f2e91aa6893e58dd111c53cc96315858782617241ee48db4b2c3e691af` |

Use the forward trajectories from `config/experiments/route-slam/december.json`
(SHA-256 `4edd6e73d192afb6744e1a0eafb743ddad0a09331fcb361d9336fac754bb72fa`).
Anchor the end of `scott-california` and the start of `after-california` to
the accepted scan. Check the packet sequence, rotation start and period.
Keep 2.5–38 m ranges. Interpolate the transformed return between consecutive
poses by its time within the rotation. Skip intervals over 0.15 s.

| SHA-256    | A                                                                  | B                                                                  |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Trajectory | `64cf05be13580410efe09d41af30e76ee03eb531a879db82cc43dce3599c053d` | `61121c99686f4ccc6195e43b5bda2e47fe4cd37ed5476b600a6d21c01d8ac072` |
| Anchor     | `9980df4e8d5ae34c9876823a4ae5ccefe87bac435013f56eb29b019ee3374371` | `519c3d0ea7fe5ca7f4202e8c97967f3c18c2ec306f5cfa42845951888412d313` |

Use the [Laguna surface controls](#which-recording-fixes-the-position)
about (54, −31, 51) m in site east, north and up. The 65 fixed windows
gave 3,432 centres for fitting and 1,410 held out. Within 40 m on each horizontal axis, keep returns from 0.9 m below to
5 m above the terrain. Take every ninth, retain heights within 0.48 m of
terrain or above 1.75 m and take the first return per 0.18 m voxel. Fit every fifth remaining centre from eight starts.
Use identity, ±1.5 m east, ±1.5 m north, +0.65 m north and ±2.5° yaw.
Score on all fitting centres, then refine the winner on that set.
No paint intensity or traffic path entered the fit.

| Pass | Best / best start ending over 1 m away | Translation (m)        | Rotation vector (°)    | East wall      | North wall     | Ground         |
| ---- | -------------------------------------: | ---------------------- | ---------------------- | -------------- | -------------- | -------------- |
| A    |                          0.494 / 0.284 | −0.011, +0.007, −0.012 | −0.007, +0.022, +0.007 | 257/395, 0.099 | 159/314, 0.071 | 489/701, 0.078 |
| B    |                          0.496 / 0.295 | +0.100, +0.364, +0.068 | +0.132, −0.197, +0.737 | 331/395, 0.080 | 186/314, 0.065 | 547/701, 0.173 |

Wall groups follow their normals. Each of the last three columns gives matches within
0.36 m over all held-out controls and p95 absolute normal error in metres
among matches. Another B start ended about 0.10 m away with score 0.432.
The drives share a reference. The scores separate metre-scale alternatives
and leave absolute position uncertain. Keep the site pose unchanged.

#### How well does the southern paint fit?

Use the [same intensity and endpoint checks](#where-did-the-paint-end)
on both passes. In the south search frame, take east and north coordinates
in metres from (50.605116, −43.205542) along (0.989471, 0.147263) across
the stripes and (0.156904, −0.987988) along them. The February 2025 NOAA
image guided the search. The measurements come from the December packets.
Sample sections of half-width 0.17 m at 0.30 m intervals from 0.26 to
2.96 m along each stripe. Fit a Theil–Sen line to section centres with
one bright run 0.35–0.90 m wide. Search within 0.80 m of each station
starting at 0.80 m and advancing 1.523 m. Require at least four sections.
Keep runs of at least 0.15 m with a smoothed count above one. The outer half-bright edges locate the ends. In the middle of stripes six and seven from the west, pass A had
weak returns. In the same 1.75–2.36 m band, pass B had 245 and 248
returns, 98% and 74% bright. Neither break repeated.

The common pattern has **0.671 m width, 1.517 m perpendicular pitch and
3.641 m span**. Maximum endpoint errors are 0.088 and 0.120 m. The
largest departure from the terrain at 25 samples per stripe is 0.162 m.
Of 65 fixed windows, 32 passed the footprint and both end checks, from
70 to 1,290 s. The nearest mapped kerb is 0.988 m from the outline and
the nearest mapped building 10.375 m. These checks apply to the crossing
alone.

#### How was the saved row checked?

The offline trial had the same ground grid and corner clearances as Arrow,
with a different model ID. Neither store had any marks. The tested feature
had SHA-256 `6af68cdb45b442f6637d32574c07c5316ba75d3cb15511d1d8d35d2f3d644dee`
over compact key-sorted JSON using Python's default ASCII escaping.
Arrow accepted one new surface through `EditStreetUse` request
`a338396b-2ab8-5d7b-b9df-cc8cd9d234de`.

| Record                                 | Identifier                                                         |
| -------------------------------------- | ------------------------------------------------------------------ |
| Scan SHA-256                           | `8b6af9094fbc398663fab7a7192d1dc83a7358b1ac8e783a9aa61d49a81b2341` |
| Model SHA-256                          | `17596eae9ce67fe0dadea82dbec7ab8fbf66ca61a55d39348888d59ea326636a` |
| Feature                                | `gms:01MB4N7KSR9MANBFF9E8C88AE6`                                   |
| Revision                               | `gms:01MB4N7KT6ZS054P4SY05MS0GG`                                   |
| Crossing export SHA-256, same encoding | `6a6cad3716a460237a3d22f3e686f474c481a612704eefafb93784502712f512` |

`ListStreetUse` and site-frame GeoJSON agreed on the revision and tags.
No corner moved more than 0.003 mm horizontally or 0.40 mm vertically.
The site model, ground, fixed features, registration history and 13 lane
proposals were unchanged. VelocityVisualiser at
`0514a25ccafeeadf4f928dc01e281779cb61aad2` reopened the feature at
09:20 with four vertices and seven 0.67 m stripes. I checked it again
with the site traffic field visible. The direct replay had no run binding.

The full scene build and `scene-vectors.py california-steiner --crosswalks-only`
gave the same crossing. The accepted pose scored 0.038 on 8,000 background
samples against 0.025 for the best displaced alternative. That weak relative
win leaves the [frontage conflicts](#which-beams-reached-the-frontage) open.
The local player showed seven stripes at 90° and 42° at public time 520.005 s.
The public Google view still has the earlier placement and no crossing.
The local preview had no Google tiles. Check the two together on an authorised
origin before releasing the scene. No lanes, tracker settings or public assets
changed.

#### Does a second test settle the northern ends?

**Keep the north crossing open.** I checked the original returns around all
14 ends on the two California passes above. In site metres take
(46.686871, −21.098347) as origin, (0.983896, 0.180799) across and
(0.147263, −0.989471) along the stripes. Use points within 0.215 m of each
centre line and 0.65 m of the two nominal ends at −2.60 and 4.10 m.
Sort by distance into the stripe. Count intensity of at least 68 as bright.
Choose the split with the fewest bright returns outside and dark returns
inside. For ties, take the middle split, rounding the index up. Use the
midpoint between its two neighbouring observations.

The northern differences on stripes four and seven from the west fell to
0.026 and 0.139 m, but stripe two now differed by 0.214 m. That exceeds the
0.20 m limit even though the common pattern fits the two passes within
0.143 and 0.127 m. The largest height discrepancy was 0.157 m.

On stripe six neither pass found a bright return from 0.80 to 1.30 m along
the stripe, out of 14 and 25 returns. From 0.10 to 0.60 m A had no returns.
B had nine bright returns out of ten from 0.50 to 0.60 m. Extending the
arrival check to 1,963 s gave no returns from 0.30 to 0.50 m, then two
dark ones from 0.50 to 0.60 m. The later 1,966–1,974 s check did not
locate the missing edge. Check the second northern end and both edges
of the possible break on stripe six. A continuous bar and a measured gap
both need more evidence. The southern revision is unchanged.

### Hyde–O’Farrell building overlap screen

The local Hyde preview uses the accepted pose `gms:01M680DBY7PV1RD7FVESY922EM`
and the original published track export. A footprint screen examined 6,005
retained frames and 87,785 track samples, including 18,507 motor-vehicle samples.
There were 172 usable building polygons and ten with invalid geometry. The
published build `8443b7f80a6e` omits the coasted flag, so all 18,507
motor-vehicle samples have unknown observation support.

Overlaps were screened in the same placement with vertical bounds and a 0.50 m
inward buffer on the building polygon. Seven candidate pairs reached a building
footprint. One remained within the 0.50 m boundary band. The other six were
consecutive retained samples of export track `pv` against the DataSF footprint
`datasf:ynuv-fyni/201006.0007419`. At 531.808 s, frame 17328, the box overlapped
10.29 m² of the buffered footprint while its centre remained outside. The
stride-two export reports the same box dimensions, yaw and speed throughout
that run. The case needs the native-rate returns and tracker support at the
same source times, plus a check of the measured wall against the reference
polygon. The original VRLOG fingerprint in the export is
`9c902d5442de4eb38914c403b80b0a0c7ba93f38ae1c8ec20463e581ad36c385`.
A six-second extract from the original packet recording retained all 60 scan
windows at 10 Hz. A background-voxel difference found no above-base candidate
returns in the box around 530.004 s and 530.204 s. At 531.808 s, across the
three nearby scan windows, it found 9–14 such returns and only 1–2 inside the
buffered footprint. Voxel differencing can retain static edges and cannot
identify which returns supported the original tracker. The case remains open.

### Published vehicle footprints

The same screen was run against other locally cached published assets. A case
groups one track and building across the retained frames. Centre depth is the
largest planar distance inside the original building footprint. The common
0.50 m boundary band is a review allowance. The screen uses the exported
building polygons and heights, so the cases still require measured walls,
track support and inspection of the exact placement.

| Survey               | Retained frames | Vehicle samples with unknown support | Cases past boundary band | Deepest centre in a case |
| -------------------- | --------------: | -----------------------------------: | -----------------------: | ------------------------ |
| Ashbury–Downey       |           6,137 |                                6,830 |                        2 | 1.957 m, track `d9`      |
| Columbus–Broadway    |          10,165 |                               76,522 |                       13 | 1.953 m, track `1h`      |
| Columbus–North Point |           5,519 |                               19,709 |                        8 | 2.312 m, track `fl`      |
| 3rd–Folsom           |           6,008 |                               38,059 |                        9 | 4.692 m, track `4w`      |
| Embarcadero–Folsom   |           6,064 |                               35,356 |                        1 | 2.454 m, track `1t`      |
| Embarcadero–Broadway |           6,048 |                               45,946 |                        0 | —                        |
| Embarcadero–Bryant   |           6,813 |                               49,120 |                        3 | 0.054 m, track `3tq`     |
| Lombard–Broderick    |           6,009 |                               72,042 |                       11 | 3.282 m, track `4`       |
| Lombard–Laguna       |          11,638 |                               91,601 |                        8 | 1.431 m, track `4y7`     |

The 3rd–Folsom case `4w` has 36 retained overlap samples against
`datasf:ynuv-fyni/201006.0000693`. The browser was paused at 49 s, near the peak
overlap sample at 49.391 s. Google 3D imagery was on. The crop and visible
selection did not establish support for `4w`. The original packets supplied
87–105 returns per scan within the box and the buffered footprint across the
three closest native-rate windows. These returns occupied voxels that rarely
appeared elsewhere in the extracted window. The finding merits a check against
the actual low façade and openings. A footprint inferred by projecting the roof to ground can
cover a legitimate vehicle access. The official footprint matches parcel 3751/175 at 300 Third Street, Museum Parc.
The city exhibit and the Museum Parc comments in the planning record identify
the complex and reference garage access on Third and Folsom. The case moves
from Third Street towards the inside of the outline at 49.391 s, near
37.783320° N, 122.398629° W at approximately 8.15 m NAVD88 along the box base.
The route is consistent with a possible below-roof driveway. The actual
capture-era opening and the independent registration check are still needed.
[DataSF building footprint](https://data.sf.gov/resource/ynuv-fyni.json?sf16_bldgid=201006.0000693),
[City intersection exhibit](https://media.api.sf.gov/documents/Item_7_Appeal_No._26-006_at_311_3rd_Street.pdf#page=26),
[Museum Parc garage access in the city record](https://commissions.sfplanning.org/cpcpackets/2011.1356ENV_041218.pdf#page=171)

The owner's 2026 property gallery shows the signed public garage opening
beside the 350 Third Street entrance. The operating entry instructions locate
it on the west side of Third between Folsom and Harrison. The owner plan
shows the context and carries an illustrative-scale note. The original
packets place the case's moving surface behind the mapped front roof edge
while the side of the opening retains returns. This narrows the leading
explanation to garage access beneath the footprint. A surveyed threshold or
replay registration tied to the visible jambs would fix the entry line.
The other site placement checks and the capture-date marking ends remain open.
[Property owner's frontage photograph](https://dpiretail.com/wp-content/uploads/2026/08/Museum-Parc-3-1440.jpg),
[Property owner's site plan](https://dpiretail.com/wp-content/uploads/2026/08/Museum-Parc-Site-Plan-resized.jpg),
[Garage entrance description](https://www.way.com/parkingdetails/14252383/350-3rd-St-Museum-Parc-Garage)

At Lombard–Broderick track `4` had its largest overlap area at 0.407 s.
The three closest scans contain 6–10 above-base returns inside its box and
the buffered footprint. Only 2–3 per scan are in rarely occupied voxels.
Track `f` produced the larger overlap area at that site, 19.339 m² at
1.808 s. Its 5.21 m wide box contains 60–65 above-base returns per scan.
All are outside the buffered footprint. The evidence points to an oversized
box in that case. The [native cross-check](#lombardbroderick-full-rate-web-release-check)
below reports the current tracker support and remaining wall question.

Marina's published export records missed observations. Its 6,011 retained
frames contained 19,392 observed and 4,086 coasted motor-vehicle samples.
There were zero cases against 114 usable building polygons, with one invalid
polygon excluded. Applying the frozen canonical Arrow pose to the same tracks
against those same fixed published polygons also yielded zero cases. This
comparison cannot resolve the difference between the two poses. Review still
needs the independent nonparallel controls against Arrow's current bundle.

## Further checks

| Approach                             | Observation                                                                                                                                                                                                                                | To clear                                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Embarcadero–Bryant, southeast inland | The placed scan's p95 is 0.189 m from 169 returns. The sources do not independently resolve all stripe ends.                                                                                                                               | Confirm the rail-side boundary and stripe count from a clearer view.                                   |
| Embarcadero–Folsom, northwest inland | Source imagery supports four bars. At 60 s and 160 s, five seconds each, the original capture's complete span gives p95s of 3.064 m and 2.520 m.                                                                                           | Find a clear window that covers both carriageway limits.                                               |
| Columbus–North Point, east           | Two further five-second samples gave 2.091 m at 260 s and 0.102 m at 360 s. Another clear sample at 160 s gave 0.101 m. The gap appears in all three aerial sources and the saved eight-stripe extent preserves it.                        | Resolve the southeast diagonal and the adjoining crossing with closer dated imagery or a field survey. |
| Laguna–Eddy, north and south         | Both NOAA dates show some yellow stripes. April 2023 intensity mainly shows the transverse limits. The clear 160 s north window is at 0.076 m p95. Its bright bands fall between the assumed stripe centres. The south windows exceed 1 m. | Register independent optical controls for the northern stripe phase and find a clear south window.     |
| California at Baker and Lyon         | Three of Baker's four proposal footprints had zero placed returns and the fourth had seven. Lyon's best covered geometrically plausible candidate had 19 returns at 0.147 m p95.                                                           | Confirm capture visibility and fit with an independent scan.                                           |
| Lombard–Broderick, south             | The named placed scan gives 0.461 m ground p95. The original capture gave 0.458–0.470 m over three windows with returns.                                                                                                                   | Verify local height and placement independently.                                                       |
| Bush–Powell and Franklin–McAllister  | Several short proposals meet a placement or optical check. The surrounding images show longer continuous groups or earlier paint changes.                                                                                                  | Measure each full approach and its ends before saving.                                                 |

At **Howard–6th**, the short northwest proposal has acceptable local ground fit,
but both dated NOAA images show markings beyond the proposal. Three samples from the
original capture at 60, 160 and 260 seconds gave whole-patch ground p95 discrepancies
of 1.427 m, 1.605 m and 1.452 m. None supplied ground returns at the outer optical
terminal. The [full recording](#northwest-howard-at-6th) adds intermittent samples
there. A dated ground-level view or a marking survey should show both ends.

At **Columbus–Broadway**, the accepted site fit is 0.108 m ground p95 and 0.178 m
façade p75. The original capture gives 3.231 m, 1.554 m and 3.027 m ground p95 in the
northwest candidate patch at the same three sample starts. The terminal beside the
island lacks consistent on-road stripe contrast across the crossing. A dated
kerb-to-kerb view or marking survey must resolve that terminal and its limits.

A four-approach screen used the same pose and the original 60 s, 160 s and
260 s windows. These are p95 distances to the Arrow ground model across each
proposed patch, including any occluding returns. The earlier northwest screen
used a slightly different footprint.

| Columbus–Broadway patch | 60 s (m) | 160 s (m) | 260 s (m) |
| ----------------------- | -------: | --------: | --------: |
| Northwest Columbus      |    3.027 |     1.560 |     3.244 |
| East Broadway           |    0.093 |     1.371 |     1.627 |
| Southeast Columbus      |    1.829 |     1.638 |     1.555 |
| West Broadway           |    1.422 |     1.257 |     2.093 |

East Broadway's recurring low surface gave p95 0.071–0.092 m across the
three windows. Its 11 bar centres appear in the April 2023 3DEP and August
2022 NOAA profiles. The February 2025 image has shadow across the south-east
end. Across the three sources the measured stripe lengths range from 5.08 to
8.76 m, and perpendicular centre gaps range from 1.07 to 1.78 m.
The existing uniform fitter limits all 11 bars to a 4.35 m span inside the
candidate footprint and shifts some centres by up to 0.64 m. Placement of the
road surface alone leaves this fit unresolved. The east approach remains
unsaved pending a clear, closer view of the tapered footprint and its
terminal markings. Independent window, profile and fit receipts are under
**work/survey-registration-review-20261214/columbus-broadway**.

A September 2025 airborne pass independently sampled the eleven East Broadway
stations. Every central stripe band had higher median reflectivity than its
flanking pavement. At the near end, five stations had lower median intensity
than the adjacent band and one lacked nearby gap returns. At the far end,
five had fewer than two gap returns. The extra date corroborates eleven
central bars and leaves the tapered ends and the common display fit open.
[NOAA airborne survey](https://www.fisheries.noaa.gov/inport/item/80225)

Four further original-capture windows, at 325, 725, 1,260 and 1,760 s, were
checked with expanded patches that include the terminals. Across the seven
windows the complete east patch gave whole-patch p95 discrepancies of
1.517–5.345 m. The recurring low surface reached about 0.110 m p95 in two of
the added windows. For the expanded southeast patch it remained
0.697–1.237 m p95 across all seven. The southeast terminal's extent and the
east fit remain unresolved after this check.

The first two pending bundles now serve from Arrow under **808580cf9** for Broadway–Steiner
and **808580dab** for Union–Webster. The Dec 9 capture files are available locally. Each site still
needs an accepted, independently checked scan and confirmation of the faint transverse
markings. Scott–Clay already had a bundle. Use the stable interval before the sensor bump
for its registration.

### Laguna–Eddy marking dates and ends

Arrow's accepted pose `gms:01M65714J5XHHJPWBYM3WPZ3D1` and bundle
`sha256:0afe920a0dca4e48c378c49399e668891525cb71361ccdc0ef3008456fb72084`
place the September 1 capture at SFGIS node **25964000**. The placed scan's
ground p95 is 0.080 m and façade p75 is 0.158 m. VelocityVisualiser reopened that
registration and reported zero saved street marks. The published Google view
shows markings on all four approaches. The February 2025 NOAA imagery and
the recorded returns supply the geometry evidence.

The two NOAA dates show yellow paint. April 2023 3DEP intensity resolves the kerb
returns and transverse lines. The optical record dates the visible paint before
the latest road work. Public Works lists Eddy from Scott to Laguna as complete
and scheduled the Laguna to Webster block for grinding and repaving on May 22, 2025. The western footprint therefore requires capture-era evidence for the
stripe ends. [Public Works project and schedule](https://sfpublicworks.org/VL60)

Six five-second original-capture windows started at 60, 160, 260, 500, 760 and
1,000 s. The capture SHA-256 is
`9d98d8873d40a56b1aaac13ac23a07b29727453de4de5b202aa8dee958e3d4ba`.
In each window, the seven-position north and west grids each had paired ground
returns on the candidate stripes and adjacent pavement. The median reflectivity
contrast across the seven positions was 0.137–0.160 north and 0.102–0.143 west
after shifting the optical progression by 0.38 m and 0.25 m respectively in the
direction opposite the stripe progression. The shifts selected from the first
four windows retained comparable contrast at 760 and 1,000 s. The result
supports the spacing and phase. Individual end profiles leave the outer west
stripes and the early part of the north span incompletely observed.

West ground p95 was 0.063 and 0.073 m in the clear 60 and 760 s windows.
East showed paint contrast at six or seven positions and had ground p95 of
0.061 and 0.058 m at 60 and 1,000 s. Tree cover obscures some east ends in the
newer photo. The south window at 500 s gave 0.082 m ground p95, with only two
candidate positions having usable stripe and adjacent-road pairs at the optical
phase. All four approaches remain open. The north and west need evidence that
covers both ends of the full marking array. East needs independent coverage of
the shaded ends. South needs paint correspondence across the whole approach.

The image comparisons, window hashes, stripe contrast and endpoint returns live
under **work/survey-registration-review-20261214/laguna-eddy** on the LiDAR volume.

### What did the mobile passes at Laguna–Eddy show?

On 30 December 2026 we checked whether the existing recordings covered the
ends missed by the fixed sensor. **All four approaches have seven stripes.**
The sixth stripe from the west on the south crossing has a 1.23 m gap.
This resolves the open question above about the visible paint at capture time.
Arrow now includes [all four](#saving-the-four-crossings-on-arrow). The public viewer still omits them.

#### Which recording fixes the position?

Keep the accepted pose, bundle and September stationary capture identified
[above](#lagunaeddy-marking-dates-and-ends). The scan digest is
`a4aad02822db80869081b3e028f22c74bd90d83dbaee9deb7f0203ff2fa33402`
and the reference model digest is
`0cb2163851aa6cfc7cd264d3f3b4ad607dba8e7422ccc5064a68d05a783e1964`.
All digests in this section use SHA-256.

Use the first-party `broadway-franklin--laguna-eddy` mobile route. Its
`velocity.report/motion-segment/v0` export at
`790eece8ac6514f75d7ba3f2a6efe8218856cdec` has run manifest
`e595dd62e606e19314cd680d86ff8d7a224554173f85a49db102ba594a521f77`.
The provisional trajectory
`51779fc3f7cf5722b51a8c821cdca10f3de27e796b7189c0c3df3305cf575673`
uses the same Arrow scan as its end anchor. Times are seconds since
`2026-09-01T22:28:39Z`, including the start and excluding the end.

| Pass             | Window (s) | Packet capture                                                     |
| ---------------- | ---------: | ------------------------------------------------------------------ |
| A, westbound     |    526–538 | `536d1e981610cc76133ff161ceb517a5eeb57a89c4a756ceb7d8cc02a76b0336` |
| B, turning north |    663–679 | `35e9fbf86d62e69fea0201a52de16f4ce991d57330396cd06e116bc79fe61f30` |

Correct each Pandar40P return for motion using packet arrival time, block
and channel offsets, and linear interpolation between successive 10 Hz poses.
Use the 65 stationary quarter-second samples starting 10 to 1,290 s after
the first packet, every 20 s. Retain 0.17 m voxels present in at least five
windows. Estimate normals with 14 neighbours on surfaces above 2.1 m and
within 0.16 m of terrain. Hold out 6 m cells where
`(floor(E/6) + 2 floor(N/6)) mod 3 = 0` in site metres. This leaves 6,574
centres for fitting and 3,297 for checking.

Short fits sometimes selected surfaces over a metre apart. Compare eight
starts per pass using robust point-to-plane fits with six degrees of freedom.
Weight two wall directions and the ground equally. Within each group average
`1 / ((1 + (d/0.25)^4) (1 + (r/0.065)^2))`, where `d` is nearest neighbour
distance and `r` is normal residual in metres. The leading score and best
distinct alternative were 0.741 and 0.500 for A, 0.788 and 0.687 for B.
Refine only the winning mobile transform. No stripe intensities or vehicle
paths enter this fit.

| Pass | Translation ENU (m) about (18, −3, 38) m | Rotation vector (degrees) | First wall     | Second wall  | Ground             |
| ---- | ---------------------------------------- | ------------------------- | -------------- | ------------ | ------------------ |
| A    | +0.131, −0.669, +0.100                   | +0.119, −0.203, −0.834    | 839/879, 0.051 | 38/39, 0.039 | 2,375/2,379, 0.060 |
| B    | +0.024, −0.030, +0.002                   | −0.060, +0.063, +0.052    | 872/879, 0.049 | 38/39, 0.057 | 2,379/2,379, 0.051 |

Each check reports held-out centres matched within 0.36 m and their absolute
normal residual at p95 in metres. The passes share a reference. Agreement
measures repeatability in that frame and cannot certify absolute position.

#### Where did the paint end?

Use A at 530–536 s for north, west and south, and 526–530 s for east to
avoid sparse returns directly under the vehicle. Use the whole of B.
Within 0.14 m of terrain, count returns at intensity 68/255 or higher in
25 mm bins. Smooth counts with a 50 mm Gaussian and locate half-bright
edges. Estimate each centre line from repeated transverse sections. Measure
the ends within 0.215 m of that line. Average the two sets of endpoints
and fit a shared boundary, median width, uniform pitch and 20 mm inset
with [the display rules](survey-crosswalk-display.md).

| Side  | Width (m) | Pitch (m) | Length (m) | Worst end difference A–B (m) | Worst fit error A / B (m) | Clear windows of 65 | Max height difference (m) |
| ----- | --------: | --------: | ---------: | ---------------------------: | ------------------------: | ------------------: | ------------------------: |
| North |     0.602 |     1.508 |      4.860 |                        0.059 |             0.102 / 0.091 |                  40 |                     0.148 |
| West  |     0.603 |     1.503 |      4.831 |                        0.087 |             0.121 / 0.148 |                  48 |                     0.129 |
| East  |     0.613 |     1.513 |      4.560 |                        0.175 |             0.197 / 0.099 |                  46 |                     0.156 |
| South |     0.607 |     1.515 |      4.859 |                        0.060 |             0.065 / 0.059 |                  49 |                     0.114 |

The window check uses the retained stationary crop. A clear window has
absolute ground p95 at most 0.20 m across the footprint and at both ends,
with at least four returns within 0.45 m of each end. The height column
compares 25 samples per painted piece to the reference terrain.

The southern gap held 505 and 508 road returns with median intensities 30
and 27. The adjoining paint gave 97 and 98 in A, 84 and 88 in B. Additional
passes at 616–620 and 622–624 s also showed the break. Preserve 1.228459 m
with `stripe_gaps` at index 5 from 0.101491 to 0.354300 along the stripe.

#### What is ready to save?

The disposable Gerardus store returned all four features through both
`ListStreetUse` and site-frame GeoJSON. Its model differed from Arrow's,
but the ground grids matched. The predicted kerb snap moved one northern
boundary corner 0.416 m. The other 15 stayed in place. Reopened corners
agreed with the prediction within 0.03 mm horizontally and 0.43 mm vertically.
These are software checks. The independent east end discrepancy was 175 mm.
The proposed feature set has digest
`805c6f894d587dae3a134a6178746b7f8542ab78bc714d4bfe6f999820fe3202`.
The local evidence directory is
`work/survey-registration-review-20261214/laguna-drive-20261230` on LiDAR.

The local player showed **28 stripes in 29 pieces** from 90° and 42°
using the published frames and trial layer. The local tile request returned
HTTP 403. The next check used the saved rows.

#### Saving the four crossings on Arrow

On 30 December 2026, Arrow-worker accepted four new historical display features
in a single `EditStreetUse` request, `f7876ec3-17db-5a1b-921a-0cca0d1a78d1`.
The layer was empty. The input digest matched the trial above. Site `808580bc5`
retains pose `gms:01M65714J5XHHJPWBYM3WPZ3D1` and bundle
`0afe920a0dca4e48c378c49399e668891525cb71361ccdc0ef3008456fb72084`.

| Side  | Feature                          | Revision                         | Paint to nearest mapped kerb (m) |
| ----- | -------------------------------- | -------------------------------- | -------------------------------: |
| North | `gms:01MB4D5STVN5FWGQRSJ87FTX52` | `gms:01MB4D5SV2Q1HKN8MJRHMTY91S` |                            0.436 |
| West  | `gms:01MB4D5SV26C6CJKTW7W1E1VFK` | `gms:01MB4D5SVA0BHK9M6MAAQR1JVJ` |                            0.796 |
| East  | `gms:01MB4D5SVA3F0TGBKS8E65R3JG` | `gms:01MB4D5SVHDY3Q43Z7GQBS70KA` |                            0.542 |
| South | `gms:01MB4D5SVH6N7K7AZBB34KD1M7` | `gms:01MB4D5SVSZVCHV60XB3ZY91QK` |                            0.781 |

The first whole-model comparison failed immediately after the write. We left
the write alone. Fresh queries matched the frozen model, registration history
and lane proposals. Both `ListStreetUse` and site-frame GeoJSON returned the
four expected feature and revision pairs with their source tags. The saved
corners agreed with the predicted snap within 0.03 mm horizontally and 0.43 mm
vertically. The closest paint edge on each approach lay 20 mm inside the
boundary to the nearest millimetre. These figures measure agreement with the
stored representation. The two mobile passes still differ by up to 175 mm.

In VelocityVisualiser at `50a56ba15`, open the stationary replay
`146ebd87-fa2b-4d62-bca6-cef7a7f02d66` and select the accepted record above
for comparison. Street Painter showed seven stripes for each saved ID at
190 s and 1,210 s. The southern break remained visible. Selecting the record
for comparison leaves the replay unlinked.

I repeated the check on the [December web source](survey-end-motion.md#a-stop-across-the-laguna-cut)
at `d040ab6b8`. Street Painter reopened all four feature IDs above with
seven stripes each. The displayed widths were 0.60 m north and west and
0.61 m east and south. Only the south showed a gap. The app identified
the pose as a comparison. The check left the run and the four marks unchanged.

With `GERARDUS_URL` set to Arrow, run `tools/s2-archive/scene-vectors.py` for
`laguna-eddy` with `--crosswalks-only` and `--scan` set to the scan above,
including its `sha256:` prefix. All strokes matched the trial. The array with
the permanent IDs has digest
`de489897e25b97b5ff0aa87d1c8d6e0d4759563aa5531884db45c133030a3313`
using Python `json.dumps` with sorted keys and compact separators.

#### Does the paint clear the road at Laguna?

**All four crossings looked visible even though every stripe lay below the
terrain.** At `50a56ba15` the player projected a point along true vertical from
a flat estimate of −5.47 m. The tilted scanner meant that projection also moved
the point sideways. The player kept the projected height and discarded the
sideways movement, pairing each stripe edge with a height from elsewhere.

For paint, intersect the terrain at the fixed sensor X and Y of each edge
sample. Use `createGroundSurface` in sensor axes and keep the existing 60 mm
display lift. Leave track grounding in true vertical. Repeat the
[triangle check](#does-any-paint-go-under-the-survey-surface) in the level
frame on the same published ground with only the crossing array added.

| Side  | Before (mm) | Corrected (mm) |
| ----- | ----------: | -------------: |
| North |  −91 to −15 |          54–66 |
| West  | −101 to −46 |          53–66 |
| East  | −117 to −28 |          54–68 |
| South | −108 to −68 |          55–62 |

All 338 vertices had terrain support. The 280 paint triangles at Laguna gave
1,268 intersections with the ground mesh in plan. Across all nine sites, the
2,754 vertices and 2,312 paint triangles gave 10,818 intersections, with
clearance of **19–101 mm**. The largest area discrepancy per triangle was
below 5 × 10⁻¹⁵ m². These checks measure display clearance on the exported
surface. They give no evidence about physical paint thickness.

The local player showed seven stripes on each approach at 90° and 42°,
including the southern gap, at 190.1 s before the correction and 1,210.1 s
afterwards. Google returned HTTP 403 for the local preview. The
[public viewer at 190.1 s](https://velocity.report/surveys/laguna-eddy/?debug=true&replay-source=published&replay-paused=1&replay-time=190.1#evidence)
loaded tiles at 25° and 90° without the new overlay. The four public trail
conflicts on `19u` at 1,310.016–1,310.615 s reach 0.940 m inside the mapped
footprint after the sensor moved. No further field measurements of these
stripe ends are outstanding.

I repeated the combined check on 30 December 2026 in the
[public viewer at 254.201249 s](https://velocity.report/surveys/laguna-eddy/?debug=true&replay-source=published&replay-paused=1&replay-time=254.201249#evidence).
I used Preview local paint with a fresh export of the same four Arrow rows.
Each approach showed seven evenly spaced stripes on survey terrain at
90° and 42°. The southern gap survived both views. With Google 3D imagery
on, scenery obscured parts of the north and west stripes. Show paint
through scenery restored those portions and left the southern gap open.
East was clear. The southern vehicle covered part of the paint. I kept
eight survey-only screenshots, one per approach and angle. The imagery
served as visual context only.

The [full-rate recording check](survey-end-motion.md#which-part-of-laguna-can-we-use)
found no building intersections on the earlier interval. The
[shorter replay](survey-end-motion.md#can-the-shorter-replay-keep-the-eddy-lane)
keeps the eastbound path and shortens its time window. The survey layers
and imagery have separate checks.

### Lombard–Broderick south approach height

Eight five-second windows at 60, 160, 260, 360, 520, 680, 850 and 1,020 s used the
original capture with SHA-256
`1eb08d9e6ced4e20bf07db2140434fbff314b779beb909d602929d44b4c34643` and the
accepted north-crossing placement above. To check whether occlusion explained
the south offset, the screen found the lowest height group that repeated in
at least three windows in each 0.34 m cell. It compared that group with the
ground mesh and with the nearest classified ground in the pinned April 2023
3DEP source.

| Approach | Recurring cells | Median to the ground mesh (m) | Absolute p95 to the ground mesh (m) | Median to nearby 3DEP ground (m) |
| -------- | --------------: | ----------------------------: | ----------------------------------: | -------------------------------: |
| South    |              52 |                        −0.420 |                               0.464 |                           −0.423 |
| North    |              70 |                         0.011 |                               0.067 |                            0.020 |

The 2,335 airborne ground returns inside the south outline agree with the mesh
at 0.037 m p95. The low roadside surface remains below both references at both
stripe ends. A vertical plane fitted outside the paint footprints improved
the temporal holdout from 0.573 to 0.244 m p95 across 2,004 recurring cells.
On the independent spatial holdout of 1,220 cells, p95 increased from 0.624 to
0.815 m. A single tilt does not explain the complete residual field. The south
approach needs independent heights at fixed kerbs or other fixed controls
before changing the accepted site placement or draping another crossing.
The north row reopened in Visualiser. The four window receipts, raw airborne
comparison and held-out ground fit live under
**work/survey-registration-review-20261214/lombard-broderick** on the LiDAR volume.

### Does a tilt explain the low southern crossing?

**Keep the current Lombard–Broderick placement under review.** On 30 December 2026
I found a tilt that explains most of the north–south height difference on the road.
It fails the whole-scan check. Leave the [eight northern stripes](#lombardbroderick-north-crossing)
in Gerardus, keep the southern and adjoining spans pending and hold the public overlay.

I fitted the road outside the four candidate crossings, then tested the same rigid
rotation and height change on later returns. The first table gives errors in metres against
the April 2023 USGS ground. The p95 columns use absolute errors. Each row compares
the same cells with reference support before and after the change. The middle
alternative raises the sensor by 0.206167 m without turning it.

| Later sample                        | Matched / eligible | Current median | Current p95 | Height only p95 | Tilt median | Tilt p95 | Over 0.20 with tilt |
| ----------------------------------- | -----------------: | -------------: | ----------: | --------------: | ----------: | -------: | ------------------: |
| Held-out road patches               |          799 / 809 |         −0.197 |       0.573 |           0.375 |      −0.006 |    0.095 |                  34 |
| Other road patches                  |          817 / 833 |         −0.212 |       0.586 |           0.383 |      −0.011 |    0.084 |                  14 |
| Remaining margins outside crossings |          452 / 526 |         −0.276 |       0.478 |           0.332 |      −0.011 |    0.260 |                  35 |
| South                               |            33 / 33 |         −0.421 |       0.481 |           0.275 |      −0.009 |    0.091 |                   0 |
| West                                |            68 / 68 |         −0.174 |       0.364 |           0.184 |       0.000 |    0.082 |                   0 |
| East                                |          157 / 157 |         −0.189 |       0.385 |           0.179 |      −0.016 |    0.062 |                   0 |
| North                               |            53 / 53 |         +0.019 |       0.070 |           0.276 |      +0.012 |    0.045 |                   0 |

One laser sees both sides. On channel 24, the later median errors were −0.445 m
in the south and +0.017 m in the north. With the tilt they became −0.064 m and
+0.004 m. I used returns within 0.09 m of each recurring cell centre and kept the
median per centre with support in four windows or more. Nineteen southern and
sixteen northern centres qualified. A constant offset on that channel cannot
account for the difference.

The [September 2025 NOAA survey](#september-2025-airborne-reference-check) gives a
similar change in slope. On the same crossing cells the south minus north median
went from −0.452 m to −0.018 m. The individual medians after rotation were still
+0.101 m south, +0.114 m west, +0.100 m east and +0.119 m north. At 783 common
held-out road cells the absolute p95 went from 0.466 to 0.203 m. I retained the
vertical difference between surveys.

#### Why the registration stays open

I called `EvaluatePose` on Arrow with the original 301,840-point accumulated scan.
The last row uses local ICP with a 5 m search radius from the tilt. All other rows
score the given pose unchanged. The service returned rank six each time and
reported weak horizontal translation. The existing limits are 0.20 m for each
of ground p95 and façade p75.

| Placement            | Matched points | Inliers | Ground p95 (m) |       Façade p75 (m) |
| -------------------- | -------------: | ------: | -------------: | -------------------: |
| Current              |         19,021 |  34.94% |          0.299 |                0.198 |
| Height only          |         17,024 |  34.57% |          0.304 |                0.236 |
| Tilt and height      |         16,737 |  38.63% |          0.316 |                0.203 |
| Local ICP after tilt |         20,029 |  32.46% |          0.268 | Insufficient support |

Gerardus `8ba93b3a3425` matches held-out scan points within 1 m. Its ground
statistic uses near-horizontal reference normals and points within 0.15 m of
the scan's ground plane. The matched population changes with the pose. The
road check uses recurring low returns at fixed locations. The point comparison
below separates these populations. ICP also moved the sensor roughly 1.57 m
horizontally. These results rule out choosing the rotation by road fit alone.

Ten extra 100 ms windows starting each second from 61 through 70 s check the
period of the saved scan. Among 1,353 matched road controls, p95 fell from 0.504
to 0.083 m. In the margins it was still 0.439 m. Just five southern cells
qualified. In the west p95 rose from 0.354 to 0.380 m. Five of 56 western cells
missed 0.20 m. All five had the minimum four windows of support. The nearest
later recurrent centres were 0.42–1.42 m away. Their surfaces remain unidentified.

I checked fixed features independently of the road fit.

- Four of 325 kerb sections passed in both recording halves and in 3DEP.
  Three lay on DataSF kerb 2075 and one on 4785. Later step centres lay
  within 0.11 m of 3DEP. Both kerbs run along Lombard. They give little
  information about displacement along the street.
- Eight façade panels had enough support. Six became closer to vertical and
  two leaned further. Median absolute lean fell from 11.8 to 7.4 mm per metre.
  Median absolute panel offset changed by less than 1 mm. One panel on building `201006.0025467` still missed
  its mapped face by 0.333 m. A mapped outline can include a projection.

The [point comparison](#which-ground-did-the-saved-scan-score) below shows why
the scan missed nearby ground. Seek a kerb along the other axis. If no
remaining view resolves it, measure the Broderick kerb returns and road heights
on both sides against a common height reference. Keep the
[2525 Lombard frontage](bryant-lanes-and-frontage-review.md#can-a-vehicle-clear-either-frontage)
as a separate vehicle-clearance check.

#### Repeating the Lombard road check

Use the original [southern capture](#lombardbroderick-south-approach-height)
and the accepted north placement in site ENU metres. Keep the reference
bundle and saved decision fixed. The following inputs identify the two
recordings in VelocityVisualiser and the scan used by Gerardus.

| Input                                 | Identifier                                                                |
| ------------------------------------- | ------------------------------------------------------------------------- |
| Accumulated scan                      | `sha256:6eadd4c836b4237950a794158206dc6621709e1d6d6e8e5ddbbd39240a5a553d` |
| Full frames                           | `d6f820e9-6f9f-43e9-8b7d-8fac67fc2b18#f9-108`                             |
| Full-frame header then index, SHA-256 | `8384321a9db7dc2c568053c363c8c6301b6ee859b663e5066bb285252041894e`        |
| Long replay                           | `58e5e516-63ce-46c7-bbfc-eae7421f9888`                                    |
| Proposal IDs, south then west         | `gms:01M65CD1KGC7M44BM1C2ZWY7YY`, `gms:01M65CD1KGTEX91AQ7E53NW38X`        |
| Proposal IDs, east then north         | `gms:01M65CD1KGGYH5GKHD0YZ0YQXN`, `gms:01M65CD1KG8S6C4FTPA65DY50G`        |
| USGS 3DEP aerial binary, SHA-256      | `0a5ff35000443f5d731b958f4c2900064e5cd1b61580251a522175c51c02d0bb`        |
| NOAA crop, SHA-256                    | `671318783282785e7740cb9b0b076d28451b6720bce2f190d93583ff3ecd556f`        |
| Reference features, SHA-256           | `d32c4486839f1f91b61b006207a1b38711a594ef58c1bb0562dd0047a012250c`        |
| Proposal collection, SHA-256          | `bbe7a254d8ae684b61b4b198d386e103e5efb9c09550267132f7a6ee9efa4943`        |
| Ground grid, SHA-256                  | `871a2385feb7f8e82428405ef5f3f6480bd1c7521b64be39a691105d966e88fb`        |

The shorter run starts 60.000276 s after the first capture packet. In
[Street Painter](../../ui/visualiser/gerardus-alignment.md#from-traffic-to-lanes-the-steps),
the saved decision and short run displayed the same capture prefix. The decision
uses an accumulated interval. At frame 85 of 904, [#1601](https://github.com/banshee-data/velocity.report/pull/1601)
at `a01adab2dd0b5aa5b86f44c5bef280ba915783f3` showed frames 9–108, 47 tracks
and a disabled **Send lane field**. The north mark showed four vertices and
eight stripes 0.76 m wide. On the long replay the field held 1,336 tracks and
61,600 cells. Frame 5,506 of 12,059 was 548.607 s from the packet origin.
The [public recording](https://velocity.report/surveys/lombard-broderick/?debug=true&replay-source=published&replay-paused=1&replay-time=548.608#evidence)
opened at 09:08. Its served vector file matched main at
`59e93fb1b044deac1d29115c77566eb8e0486dfe`. It has six lane paths and no
crossing array with paint. The saved north row still returned eight stripes
through the exporter. A marking visible in the imagery cannot verify the overlay.

1. Decode the original packets over 24 half-open 250 ms windows starting at
   25, 75, …, 1,175 s from packet timestamp `1788367102219275000` ns.
   Apply the Pandar40P angle and firing corrections at the packet RPM using
   the tables at the main revision above. Keep ranges between 2 and 62 m,
   east and north within 45 m of (32, 56) and heights from −2 to +9 m
   relative to the grid. The windows supplied 10,799 packets and 2,579,802
   returns after clipping.
2. Centre the road axes at (24.83, 55.11). Take unit vectors along (1, 0.16)
   and (−0.16, 1). Keep the first corridor from −29 to +51 m with half-width
   12 m and the second from −31 to +31 m with half-width 6.2 m. Remove
   DataSF kerb and island polygon interiors. In each 0.40 m square on the site
   grid take the lowest return per window. In each half separately take
   the median position of the lowest group spanning at most 0.12 m in height
   across at least four windows. This gives 2,331 early and 2,479 late cells.
   Repetition alone can include a stationary object.
3. Compare against the median height of the four nearest non-withheld ground
   points, all within 0.48 m horizontally for 3DEP or 0.80 m for NOAA, with
   height range below 0.12 m. Use the epoch correction above for NOAA.
   Recompute these neighbours after transforming each point. Keep membership
   of each approach fixed at the current placement.
4. Exclude cells within 0.80 m of kerbs or 1 m of any proposal. Keep the early
   cells where the value of `floor(east / 5) + floor(north / 5)` is even. These 748 cells in 42 patches fit a plane
   to observed minus 3DEP height. Start with least squares. Do 30 reweighted
   fits with equal total base weight per patch and a 0.05 m Huber threshold.
   The height-only alternative uses the median of those same errors.
5. From the sensor, the plane has intercept −0.098834905 m and slopes
   −0.003642157 east and +0.014117064 north. Rotate the placed returns about
   the sensor by the site rotation vector (−0.014117064, −0.003642157, 0)
   radians and raise the sensor 0.098834905 m. For the later odd patches
   the independent slopes were −0.0034 and +0.0139 against 3DEP, −0.0034
   and +0.0141 against NOAA.

For the auxiliary checks use one return per window per 3D cell, averaged
across at least four windows per half. Use 0.10 m voxels near the road
(within 1.25 m vertically) and 0.15 m voxels for panels (0.60–8.95 m above
the grid). At 1 m stations on straight kerbs, sample 0.70 m each way along
the kerb and 0.95 m across it on each side. Fit a shared slope and a single
step to 0.10 m bin medians. Require four bins per side, a step of 0.07–0.22 m,
absolute slope below 9% and RMS below 0.034 m. For DataSF building faces
at least 4 m long, search within 1.5 m of the face, excluding the outer
0.35 m at each end. Fit the strongest early plane by counting points
within 0.08 m for each of 600 three-point hypotheses per panel (NumPy
seed 66, both absolute slopes at most 0.08, six least-squares refits). Use the early
plane to select later points within the same tolerance. Require 90 points
and a 3 m span along the face and vertically in both halves. Measure lean
as the coefficient of height in a fit of signed offset against position
along the face and height. Treat these screens as checks on the direction
of change. Neither establishes a surveyed building edge.

#### Which frames supplied the saved scan?

The stored `#f9-108` refers to **zero-based VRLOG indices 9 through 108**,
shown as **F10 through F109** on the timeline. The first and last indexed
timestamps are `1788367163027185330` and `1788367172926747330` ns. I checked
the interval against the points that Arrow actually served.

From each full frame take finite background and ground returns (classes 0
and 2). The 100 frames supplied 4,416,133 returns. Follow VV's
`FrameAccumulation.thinned` at `0d02894a0b9fb7f60b2ed20bab10d3d5df7696f7`.
Bin by the floor of sensor XYZ times the reciprocal of the Float32 voxel
size 0.05 m, average within each voxel in double precision and keep the
centres as Float32 in XYZ voxel order. Apply the saved pose in site metres.
For each point returned by `StreamReference` with `REGISTERED_SCANS`,
find its nearest centre in three dimensions. Require the same model,
record, scan and capture reference throughout. Shift both ends by one
frame either way as controls.

| Indices, inclusive | Local centres | Served points within 1 mm | Largest distance (m) |
| ------------------ | ------------: | ------------------------: | -------------------: |
| 8–107              |       300,080 |                   116,974 |                2.519 |
| 9–108              |       301,840 |                   119,967 |             0.000026 |
| 10–109             |       303,183 |                   117,157 |                1.200 |

Only the middle interval reproduced the stored point count. All 119,967
served points matched distinct centres in strictly increasing order.
Gerardus can remove transient returns and keeps one placed point per 0.10 m
voxel. The comparison covers the served points. It establishes neither
the identity of every omitted point nor the geographical accuracy of the
pose, which both sides use.

#### Which ground did the saved scan score?

**Check how accumulation affects the ground plane before collecting more data.**
The plane fitted to the 100 frames together was 1.387 m below the sensor.
Fitting each frame separately gave 2.156–2.239 m, median 2.194 m. The current
pose puts the sensor 2.220 m above the ground grid at its location. The grid
depends on placement. Neither estimate measures the mounting height directly.

I requested signed point residuals from Arrow for the same two fixed poses
and applied the ground selection locally. Of 24,774 held-out points, 4,361
fell within 0.15 m of the accumulated plane. Among those, 1,568 lay within
20 m of the sensor. **None of those 1,568 qualified for the ground score.**
Even the closest to the reference grid was 0.306 m above it at the current
pose and 0.512 m above it with the tilt. Conversely, 1,523 held-out points
within 20 m were less than 0.20 m from the current grid. Their median height
was 0.703 m below the scan plane.

| Ground matches                        |    Current | Tilt and height |
| ------------------------------------- | ---------: | --------------: |
| Range below 20 m                      |          0 |               0 |
| Range 20 to below 40 m                |        107 |               0 |
| Range 40 to 60 m                      |        199 |              87 |
| Represented by one original return    | 242 of 306 |        61 of 87 |
| Absolute residual over 0.20 m         | 205 of 306 |        56 of 87 |
| Over 0.20 m among the same 65 matches |         24 |              54 |
| Absolute p95 on the same 65 (m)       |      0.254 |           0.308 |

The tilt loses 241 ground matches and gains 22. The nearest remaining
match is 43.39 m away. Errors also grew on the shared points, so changing
the sample explains only part of the problem. A single return in a 5 cm
voxel says little about the persistence of the surface around it.

For a sensitivity check, keep the held-out indices, point residuals and
reference tests fixed for each pose. Replace only the scan plane in the
0.15 m test, once per individual frame. The table gives the median across
100 choices, with the full range of p95 values.

| Placement       | Ground matches | Absolute p95 (m) | Range of p95 (m) | At or below 0.20 m |
| --------------- | -------------: | ---------------: | ---------------: | -----------------: |
| Current         |          2,900 |            0.270 |      0.247–0.278 |           0 of 100 |
| Tilt and height |          3,013 |            0.246 |      0.216–0.264 |           0 of 100 |

The tilt reduced p95 in 97 paired checks. Neither pose passed even once.
These frames share the same scene and contribute to the accumulated scan.
They test sensitivity to point selection and cannot count as independent
confirmation. The façade and horizontal constraints still apply. No service
setting, accepted decision or export changed.

To repeat the check on the interval above, follow Gerardus `8ba93b3a3425`,
`src/register.rs` and `src/align.rs`.

1. In sensor coordinates retain the first point per 0.15 m voxel at
   ranges 1–60 m. Keep the original order. This gives 123,870 points.
   Hold out every fifth starting at index 4. Fit `ground_plane` on the
   full prepared set with seed `0x5ca1ab1e`. Its upward sensor normal is
   (0.01874554, −0.00784093, 0.99979354). For each single frame repeat
   the 5 cm averaging and 15 cm selection from scratch with the same seed.
2. Request `EvaluatePose` with point residuals enabled and refinement off.
   Sample the local Float32 grid bilinearly from the cell centres. Its
   binary SHA-256 is
   `5ce22efc053b83a41141235445859ded196f578f85c2d8e6ea7bd24150d3a678`.
   The exported grid above agrees within 0.51 mm at corresponding cells.
3. Use the first 16,320,913 aerial points at the 0.15 m reference spacing
   cut. Use the service cache centre (50, 75) m and radius 125 m. Exclude
   withheld and noise returns, keep the first point per voxel, then select
   class 2. This leaves 634,576 points. For a finite match within 0.30 m
   of the grid, check the nearest plane within 1 m using its 12 neighbours.
   Require absolute vertical normal component above 0.9 for ground.
4. The local signed distances agreed with Arrow within 0.002 mm on all
   6,896 and 5,140 finite held-out matches in the grid band respectively.
   The local ground medians and p95 values using the accumulated plane
   reproduced both service summaries. For percentiles sort absolute errors
   and round the zero-based fractional index to nearest, ties upwards.

### Lombard–Broderick full-rate web release check

The existing north crossing reopened in VelocityVisualiser at accepted pose
`gms:01M65C8GPFW8M1PEW4F9M54TZY`. The proposed public asset adds its eight stripes
and keeps the published pose, tracks and other vector layers fixed. Its SHA-256
is `3350ef36e2f5c9048733634144d451c1dbbb9d8aa77599e5e3391f7f10d2d684`. The
independently replayed original capture `58e5e516-63ce-46c7-bbfc-eae7421f9888`
has 12,018 stride-one frames and VRLOG SHA-256
`181ecec0884536f98defaf116c97a2ebcbe47d64e9ee4eb73bd7f2445ca9151e`.

The same-placement screen used the exported vertical footprint bounds and a
0.50 m inward buffer. It tested 106,991 observed and 37,117 coasted motor
samples against 222 usable footprints. It excluded 105 boxes without positive
dimensions and one invalid polygon. The screen retained 476 box–footprint pairs
in 110 native frames, of which 287 were observed and 189 coasted. All 240
flagged web pairs matched uniquely by time and box geometry, giving 146 observed
and 94 coasted. Each flagged native frame also matched the tracker sidecar at
the original source time. The retained foreground and the assigned cluster
centroid were measured separately. These frames did not keep the individual
points assigned to each cluster.

| Published ID | Replay ID | DataSF footprint                   | Observed samples | Assigned centroid depth (m) | Foreground returns in the buffered footprint per sample |
| ------------ | --------- | ---------------------------------- | ---------------: | --------------------------: | ------------------------------------------------------: |
| `f`          | `3`       | At 2505 Lombard St                 |               51 |                 0.115–0.501 |                                                       0 |
| `4`          | `f`       | `201006.0098105` · 2601 Lombard St |                5 |                 3.217–3.321 |                                                    8–13 |
| `9`          | `8`       | `201006.0017670` · 2525 Lombard St |               53 |                 0.562–0.944 |                                                   25–45 |

The five samples of replay `f` occupy the footprint of a documented petrol
station canopy, whose exported footprint extends 4.82 m above ground. At 520, 680,
850 and 1,020 s, respectively, 19, 34, 20 and 35 road-level sightlines passed
through the buffered outline to returns at least 0.50 m outside the far
boundary. Each passed within 0.75 m of the median flagged box centre in plan,
on the plane perpendicular to the sensor sightline. At that plane, the rays
were 0.817–2.786 m above the highest base vertex. All of those endpoint
positions recur within 0.20 m in at least three windows. This shows open space
within the exported footprint. The identities of the five assigned observations
at 0.407–0.807 s remain uncertain.
[DataSF canopy footprint](https://data.sf.gov/resource/ynuv-fyni.json?sf16_bldgid=201006.0098105),
[State Water Board site record](https://water.waterboards.ca.gov/ust/docs/lop_non_cuf_study2012/san_francisco_county.pdf#page=20)

At 2525 Lombard St, 2,014 of 2,201 buffered envelope returns for replay
`8` recur within 0.18 m in at least three of the same four later capture windows.
This is consistent with repeated stationary structure entering the track box.
The centroid alone cannot assign those points to the track. The same
sightline test found no comparable through-returns at this frontage. That
absence leaves the shape of the low wall unresolved. The release remains held
pending capture-era wall or opening evidence and the source of the assigned
measurements. The saved north crossing and the accepted pose remain in Arrow.
[DataSF building footprint](https://data.sf.gov/resource/ynuv-fyni.json?sf16_bldgid=201006.0017670),
[DataSF parcel record](https://data.sf.gov/resource/acdm-wktn.json?blklot=0938018)

The exact public/native box match, original frame joins and sightline check
are under **work/survey-registration-review-20261214/lombard-broderick**
on the LiDAR volume.

## Embarcadero–Bay placement and pier-side playback

Arrow and the published September 2 survey use existing manual pose
`gms:01M679M71S5N3DBNGBG2Q2N61N` at site **808580f99**, from bundle
`sha256:9d9efc84d7f079e1b5652e4591e7bd16ab80748d596e87d7e5286257922ad888`.
VelocityVisualiser reopened the original 55 s cut, displayed the existing
accepted pose and read zero saved crossings. The public Google tile comparison
at 00:01 and 01:01 gave visual context for the Bay mouth and pier side. SFMTA
sheet STR-7617.4 depicts separate marked crossings across Bay Street and the
Embarcadero at the Bay junction. The adjoining sheet STR-7617.3 meets it south
of Bay. Separate the roadway stripes from the rail and waterfront paths before
fitting any common footprint.
[Published Bay survey](https://velocity.report/surveys/embarcadero-bay/?recording=2026-09-02T1935Z#evidence),
[SFMTA Bay to Grant sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/E_Streets/Embarcadero%2C%20The/The%20Embarcadero_str-7617.4%20%28Bay%20St%20to%20Grant%20St%29.pdf),
[SFMTA Green to Bay sheet](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/E_Streets/Embarcadero%2C%20The/The%20Embarcadero_str-7617.3%20%28Green%20St%20to%20Bay%20St%29.pdf)

Three five-second original capture windows at 55, 410 and 790 s corroborate
only one kerb direction, 147.5 degrees from east in the site plane. DataSF feature 7162 differs by 0.280 m
from the epoch-corrected September 2025 NOAA height step in each window.
Five overlapping sections on feature 7164 differ by 0.455 to 0.560 m. The
common-ground p95 is 0.230 m at the published pose and 0.216 m at the tested
1 m east alternative. The repeated curb supports one direction. Add an
independent nonparallel fixed edge and a held-out check to resolve the
horizontal placement before saving any span.
[NOAA airborne survey](https://www.fisheries.noaa.gov/inport/item/80225)

The exact public stride-two replay contributed 4,776 frame rows and 32,298
vehicle samples with unknown observed or coasted support. It used 39 valid
building footprints and flagged three track and footprint pairs beyond the
0.50 m boundary band. The box centres stayed outside for tracks `27p` and `2ib`. Their overlap
peaked at 847.468 s and 952.269 s respectively. Track `6l` overlapped the exported
roofprint `201006.0004234` in 22 samples, reaching 9.642 m² overlap at
61.232 s and a centre 4.895 m inside the outline at 61.832 s.

In the closest three 10 Hz packet scans around each of those two `6l` samples,
the exported box contained zero returns above the low height cut in the
foreground extracted for this diagnostic. Three independent original windows
also contained zero returns within 4 m of that peak box position at the
checked elevations. The September 2025 airborne source supplies 40 near-ground
returns inside the old outline within that radius and two more between 0.20
and 2.10 m above ground. The National Park Service documents an accessible
vehicle drop-off at Pier 33 and SFMTA documents a floating loading aisle in
front of the landing. The records supply context for the waterfront activity.
The packet comparison leaves the old tracker assignment and physical boundary
unresolved. The published review retains all three screen cases.
[DataSF footprint](https://data.sf.gov/resource/ynuv-fyni.json?sf16_bldgid=201006.0004234),
[National Park Service arrival information](https://www.nps.gov/alca/planyourvisit/directions.htm),
[SFMTA loading aisle](https://www.sfmta.com/projects/northern-embarcadero-quick-build-project)

The original capture SHA-256 is
`50ccf70b60d820b136d49ef4750a196f531020e2d504ee666afd1c627891462f`.
The published replay SHA-256 is
`d0f531fb351032da2e133bc869e461bba26c9598a430066e53eb6c7c96fd4b64`.
The capture windows, footprint screen and readback receipts are under
`work/survey-registration-review-20261214/embarcadero-bay` on the LiDAR volume.

## September 2025 airborne reference check

The [2025 Bay–Delta Estuary LiDAR survey](https://www.fisheries.noaa.gov/inport/item/80225)
provides CC0 point clouds with measured ground heights and return intensity. The tile index
intersects the 50 m review area at 16 of the 31 named nodes across 15 surveys. A bounded
query found points at 15 nodes across 14 surveys. The Bush–Powell tile returned zero points.
At Union–Webster the closest measured point was 42.923 m from the intersection centre.
The crop cannot test the junction controls or its crossing terminals. Broadway–Steiner and
Scott–Clay have no covering tile in this survey. The District 2 safety study photo by the
Alta Plaza staircase shows Clay at Pierce, a different intersection from Scott–Clay.
[SFCTA safety study, Figure 3-18](https://www.sfcta.org/sites/default/files/2026-04/R26-42%20Distrct%202%20Safety%20Study%20Final%20Report%20NTP.pdf#page=22),
[SF Recreation and Park staircase location](https://recpark.sf.gov/Facilities/Facility/Details/Alta-Plaza-Park-147)

A [separate check at the Fillmore alternative](bryant-lanes-and-frontage-review.md#does-the-aerial-survey-cover-the-fillmore-kerb)
found 33,659 airborne ground points in an 80 m square. The nearest lay
1.90 m from the kerb section that repeated in the two street scans.
Keep the original Union–Webster capture name pending independent controls.

The Bay–Delta survey control report places its NAD83(2011) coordinates at epoch 2025.00.
The first comparison used the UTM coordinates directly, giving an apparent stripe shift
of up to 0.625 m along the west Lombard–Laguna crossing. NOAA's HTDP predicts motion of
0.438 m north and 0.285 m west at this intersection between 2010.00 and 2025.00.
The independent coordinate correction subtracts that motion before measuring the
stripe profiles. The closest matching west centres then agree within 0.125 m at all
14 stations. The test keeps the supplied NAVD88 elevations and both survey poses fixed.
[Bay–Delta control survey report](https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/14673/supplemental/San_Francisco_Baylands_LiDAR_Control_Survey_Report.pdf),
[NOAA HTDP](https://geodesy.noaa.gov/TOOLS/Htdp/Htdp.shtml)

### Lombard–Laguna south and west crossing save

The same profile routine used for the 2023 source sampled the corrected 2025 intensity
through the middle of the paint and at each end. Both sources support six south centres
and fourteen west centres. The south's largest centre difference is 0.250 m. The west
shows bright paint across its span, with the median normalised contrast falling from
0.929 at 0.3 m inside the proposal to 0.056 at 0.1 m beyond that edge. On its opposite
edge the contrast falls from 0.935 at 3.5 m to 0.089 at 4.1 m. The 2025 south crop gives
sparser endpoint evidence.

The established uniform stripe fitter kept each pattern inside its measured proposal.
The south has a 0.79 m width, 1.508 m perpendicular pitch and 3.172 m common span. West
has a 0.75 m width, 1.515 m pitch and 3.903 m span. The largest shift from a 2023 centre
in the fitted display is 0.142 m south and 0.137 m west.

The original capture was checked in two separated five-second windows at the same
accepted site pose. In the clear west window at 60 s, 837 returns give a ground p95
of 0.090 m, including 0.096 m p95 and 0.084 m p95 at its two stripe ends. The clear
south window at 360 s gives 0.050 m p95 across 344 returns. Its two stripe ends give
0.052 m and 0.049 m p95. The occupied windows have whole-footprint p95s of 1.925 m
for the south at 60 s and 1.735 m for the west at 360 s. Both cases remain in the
evidence. A third window at 980 s confirms the south ground with 257 returns, a p95 of
0.052 m, and end p95s of 0.053 m and 0.049 m. The west was occupied in that window.
The original roadside recording SHA-256 is
`11e9b37a471ca04cf0dd363dd193a7f23d93a5230a528b36defff470ab034e0d`.

The disposable save used an earlier reference bundle. Against the current Arrow bundle
it reproduced the same horizontal snap at all eight corners and the same ground heights
at 1,054 south and 3,244 west evaluation points. The guarded Arrow transaction kept pose
`gms:01M65JQPJ01KGD7PQ8P8FHDPNM` and the existing north and east revisions. Fresh RPC and
GeoJSON readback matched both versioned rows. Each saved corner kept the same horizontal coordinates
and was within 0.03 mm vertically. Both regular patterns pass the shared-footprint check.

| Approach | Stripes | Arrow feature                    | Arrow row                        |
| -------- | ------: | -------------------------------- | -------------------------------- |
| South    |       6 | `gms:01M9WHWTV6XXM9H2492GA40EPY` | `gms:01M9WHWTVJE47GCTNN1PERZ266` |
| West     |      14 | `gms:01M9WHWTVJ32M2ZYY6RTXASDD9` | `gms:01M9WHWTVXXFJ7JZP898C2FG2M` |

VelocityVisualiser reopened all four spans in Street Painter with the accepted pose.
The short replay was used for placement and display inspection. At 0:01 the exact
browser preview showed all 40 stripes, and the matched overhead view in the published
Google imagery showed all four footprints on the roadway. The published imagery served
as a visual check. The candidate vector SHA-256 is
`e9f9bde1d054dd83d20419d22fd89814c189136c19cf6da16cc6d2ff21accbc2`.
The candidate changes only the crossing layer. The saved markings describe historical
display geometry. The full-rate release check covers the vehicle boxes flagged in
the published recording.

### Lombard–Laguna full-rate release check

The original 2 September recording was replayed end to end at the existing
Arrow pose `gms:01M65JQPJ01KGD7PQ8P8FHDPNM`. Its packet SHA-256 is
`11e9b37a471ca04cf0dd363dd193a7f23d93a5230a528b36defff470ab034e0d`.
Run `514bf2ff-0930-48c4-b515-5214ab26a098` produced VRLOG SHA-256
`364c9a20f6ea9dc9d12fa4eaa5c3825c0a2e0df0f0a48e349ac70bd077ccc43d`
with pipeline build `caa4b62dc2e64b50ee936a5b78a371aaca729594`.
The stride-one export retained 23,276 rotations. It supplied 138,141 observed
and 45,137 coasted vehicle samples for the footprint screen against 250 valid
building polygons. A further 101 samples had invalid box dimensions and could
not enter the intersection test.

The exact public geometry produced 11 cases over the 0.50 m boundary band.
The native recorder and filter sidecar agreed on support in all 166 flagged
rotations. Each of the 84 flagged boxes from the older web view also matched an
exact full-rate rotation, timestamp and box. Those old samples comprise 55
observed and 29 coasted boxes. All 107 observed samples in the full-rate set
have a recorded assignment. Their measurement centroids lie outside the
tested footprints. The 59 coasted cases have no assignment. The output keeps
the original playback and vehicle boxes.

| Footprint and full-rate track | Observed / coasted cases | Assigned centroid outside roof outline |
| ----------------------------- | -----------------------: | -------------------------------------- |
| 1790 Lombard · `317`          |                    2 / 4 | 4.593–4.759 m                          |
| 1790 Lombard · `3er`          |                   0 / 10 | No current measurement                 |
| 1790 Lombard · `4bo`          |                  19 / 24 | 0.237–1.309 m                          |
| 1790 Lombard · `4y6`          |                   60 / 4 | 0.020–1.019 m                          |
| 1790 Lombard · `7fh`          |                   21 / 0 | 1.337–1.630 m                          |
| 1790 Lombard · `89p`          |                    5 / 0 | 2.982–3.319 m                          |
| 1790 Lombard · `k2`           |                    0 / 4 | No current measurement                 |
| 1801 Lombard · `7q2`          |                   0 / 13 | No current measurement                 |

The deepest box for `4y6`, called `4y7` in the published recording, reached
1.431 m inside the 1790 Lombard roof plan and overlapped it by 7.695 m² at
1,266.965 s. Its assigned centroid was 0.483 m outside at that time. A
body-height screen on the retained point cloud found one return more than
0.50 m inside in each of eight earlier rotations (1,262.365 to 1,264.765 s). Those returns also match the original packets. Their observed
beam paths went 0.759–1.102 m under the roof outline at 14.927–15.231 m in the
site frame, below the mapped roof band of 18.506–18.933 m.

The same packet cut supplied 104 measured sightlines through the roof
footprint, ending past its far side at those lower heights. These include 17
returns across 13 rotations before the flagged passage and 23 returns across 18
rotations after it. The City records a completed canopy and footing on this
specific parcel. The low beams corroborate an opening at the flagged station.
The wider estimated box and the overhead polygon explain the apparent overlap.
The recorded cluster summaries do not identify ownership for the eight individual
returns. They cannot establish vehicle clearance from each canopy support. The
separate 1801 Lombard office case remains documented as coast-only with a
maximum estimated centre depth of 0.511 m.
[1790 Lombard canopy permit](https://data.sf.gov/resource/i98e-djp9.json?permit_number=9510262),
[1790 Lombard canopy footing permit](https://data.sf.gov/resource/i98e-djp9.json?permit_number=9518601)

The local export displayed all 40 regular stripes. The published recording
with Google imagery supplied a separate road placement check at 00:22, 05:10,
19:20, 21:06, 24:25 and 24:37. It showed through traffic on Lombard, the south
Laguna entry and turns onto both Laguna exits. The exact local comparison also
retained all building and travel-lane geometry. Only the four historical
crossing overlays are part of this release. Native Street Painter and the
independent Arrow readbacks are recorded in the preceding section. The exact
case receipts, raw packets and replay stay on the attached LiDAR volume under
`work/survey-registration-review-20261214/lombard-laguna`.
[Web survey](https://velocity.report/surveys/lombard-laguna/?recording=2026-09-02T1758Z#evidence)

### Marina–Broderick and Lombard–Broderick

The 2025 Marina crop contains 40,927 classified ground returns. Reusing the fixed
rail and frontage patches with the epoch correction gives a mixed result. The two
published-pose frontage medians range from 0.064 to 0.100 m against 0.625 to 1.662 m
for Arrow. The east seaward rail favours Arrow at 0.135 m median against 0.473 to
0.476 m on the published pose. The nonparallel Broderick edge has 25 reference
returns over 6.00 m and zero recurring roadside returns in the two held-out
windows. The two saved historical patterns remain in place. The registration
and the physical paint ends still require corroboration.

At south Lombard–Broderick, the 2025 point cloud provides 520 ground returns in the
candidate crossing. The median is 0.114 m below the existing surface at this approach
and 0.121 m below it on the north. The published roadside returns at the south remain
about 0.3 m below the new independent surface. The additional airborne survey narrows
the discrepancy and leaves the accepted pose and the southern crossing decision open.

At 2525 Lombard St, the narrow 2025 crop supplied 1,774 returns within 4 m of replay
track `8`'s median footprint centre. In the 0.50–3.00 m band inside the mapped footprint,
there were zero classified ground returns at road height and one building-class return
0.38–1.50 m above the ground surface. The comparable outside band had 209 classified
ground returns. This supports the frontage as a solid boundary near this case, with
limited low-wall sampling. The tracker assignment still needs a reviewed disposition
before the public Lombard–Broderick export can pass.

The NOAA tile index, bounded point crops and transform receipts are under
**work/survey-registration-review-20261214/city-survey-controls** on the LiDAR volume.
The width and centres checks carry the original capture, profile and source fingerprints.

## Assigned returns at the North Point and Lombard frontages

The [later comparison by laser direction](bryant-lanes-and-frontage-review.md#what-hid-the-north-point-track)
shows when nearer traffic hid the North Point returns and how much of the
surface at 2525 Lombard appeared again. Both frontage checks remain open.

The earlier footprint screen counted every point in a track box. This follow-up
tested which returns the tracker used for four flagged tracks. It kept the two
stride-one replays, calibrated sensor frames, accepted poses and original track
assignments. Both captures used build `caa4b62dc2e64b50ee936a5b78a371aaca729594`
and configuration fingerprint
`sha256:247a4a648fa76ddd120d8a0a09a53bf5562571afb7c7777f133cc2121e9bd90b`.

The Visualiser recordings emit cluster geometry for unassociated clusters. The
tracker sidecars preserve the assigned cluster ID and measured XY centroid at
the frame timestamp. To recover the assigned members, read the foreground
return references in recorded order, join each one to the original capture by
packet key, block and channel, and rerun the recorded L4 height band and DBSCAN
on the double-precision coordinates. The packet join found 214,674 unique
returns from 1,775 packets at North Point and 232,142 from 4,735 packets at
Lombard. The restored coordinates differ from the recorded float32 coordinates
by less than 0.008 mm.

The assigned cluster ID had the only centroid within 0.001 m of the recorded
sidecar measurement in all 80 selected observations. The largest centroid
difference was 0.0021 mm. All 70 stored unassociated clusters in those frames
reproduced their count, centroid and extents. All eight `1py` frames exceeded the
8,000-point input cap. Using the recorded float32 coordinates alone changed the
deterministic subsample and failed to reproduce those assignments.

A return counts as deep at least 0.50 m inside the horizontal footprint and
within the exported height bounds. Compare those members with settled returns
from separate capture windows at the same pose. North Point uses 520, 780 and
1,040 s, with recurrence in at least two windows. Lombard uses 520, 680, 850
and 1,020 s, with recurrence in at least three. A repeat is within 0.20 m in 3D.
Checks at 0.15 and 0.30 m give the sensitivity ranges below. The totals count
each member in every frame in which it is assigned.

| Site and native track | DataSF footprint | Reproduced assignments | Deep members | Deep members recurring at 0.20 m | Recurring at 0.15–0.30 m |
| --------------------- | ---------------- | ---------------------: | -----------: | -------------------------------: | -----------------------: |
| North Point `3`       | `201006.0004753` |                14 / 14 |           40 |                               40 |                       40 |
| North Point `1py`     | `201006.0004753` |                  8 / 8 |          277 |                                0 |                        0 |
| Lombard `8`           | `201006.0017670` |                53 / 53 |        2,211 |                            2,025 |              2,017–2,080 |
| Lombard `f`           | `201006.0098105` |                  5 / 5 |           42 |                               13 |                    13–19 |

North Point `3` used a mostly recurrent return set. All 40 deep returns and
2,933 of 2,942 assigned points recur. Its assigned centroid shifted 0.005 m in
plan over 1.300 s. This supports stationary structure entering the tracked
measurement. In the eight `1py` frames, 277 of 343 assigned returns lie deep and
none match the later windows even at 0.30 m. Its assigned centroid shifted
0.450 m in plan over 0.700 s. This confirms a transient measurement at the
frontage. Its physical source and the low wall or opening still need
corroboration.

A second packet readback reproduced five observations centred on each of the
other four North Point peak-overlap frames. The overlap for `4q` contained
5 deep assigned returns across those five frames. The corresponding counts
were 262 for `9i`, 134 for `fj` and 172 for `11k`. None of those deep members
recur even at 0.30 m. The larger three cases require ground-level frontage
evidence. This check covers the peak and its immediate neighbours.

At 2525 Lombard, 2,025 of 2,211 deep members of track `8` recur at a 0.20 m
tolerance over 53 observations. That identifies stationary returns in the
actual assigned clusters, even though the assigned centroid moved as the
cluster's membership changed. Track `f` has 29 of 42 deep members absent from
the recurring set at that tolerance. The prior sightline check supports open
space beneath the canopy. The readback leaves ownership of the transient
returns at that station open.

At 2505 Lombard, the packet readback reproduced all 51 observed assignments
for native track `3`. None of its 7,219 assigned members reached the 0.50 m
interior. At 0.20 m, 7,019 recur across separate settled windows. The flagged
estimated box therefore overstates the interior overlap of its measured
support.

Across both passes, the packet readback reproduced 151 observations.
Recurrence supports stationary contamination in several tracker measurements.
Transient support is insufficient to assign a moving vehicle or determine its
clearance from a wall or column. Both web releases remain in review. The Arrow
crossings, capture poses and public exports stayed unchanged.

The sidecar joins, bounded member results and calculation are on the attached
LiDAR volume under
`work/survey-registration-review-20261214/assigned-frontage-readback-20261222`.
The North Point VRLOG digest is
`370cdb0d4bd111f4ba9bfb076b352bc1683defa3825529adea48939548cce6d0`.
The Lombard–Broderick VRLOG digest is
`181ecec0884536f98defaf116c97a2ebcbe47d64e9ee4eb73bd7f2445ca9151e`.

The [follow-up sightline check](bryant-lanes-and-frontage-review.md#can-a-vehicle-clear-either-frontage)
compares those members with farther returns in separate windows. Both sites still need
physical evidence at ground level.

### Does the Polk pattern recur at these two sites?

**No comparable match appeared in the 151 observations.** On 31 December
2026 I tested the [Polk reflection hypothesis](#could-the-polk-boxes-be-reflections)
on the assigned points above. At North Point even the closest eligible
road box for `1py` was 12.08 m from the reflected mean. Check the opening
and the two low faces at the garage. At Lombard check the supports and
clear space beneath the canopy.

| Site and track               | Observations | Means beyond the line by at least 0.50 m | Closest other box (m) |
| ---------------------------- | -----------: | ---------------------------------------: | --------------------: |
| North Point `3`              |           14 |                                        0 |                     — |
| North Point `1py`            |            8 |                                        8 |                 12.08 |
| North Point `4q`, `9i`, `fj` |           15 |                                        0 |                     — |
| North Point `11k`            |            5 |                                        1 |                 11.85 |
| Lombard `8`                  |           53 |                                       52 |                  7.17 |
| Lombard `f`                  |            5 |                                        5 |                 18.53 |
| Lombard `3`                  |           51 |                                       18 |                  5.65 |

Use the full-rate VRLOG digests above. In the comparison assets they
match `part-0`. The stride-two `part-000` headers name different replays.
Match frame ID, timestamp and full native track ID and require zero
misses. Test the mean of all members against the first exterior segment
of the named footprint. Keep the mean separate from the individual
returns. At Lombard, the 18 qualifying means of `3` lie 0.5001–0.5180 m
inside the polygon. The deepest of the 7,219 members lies only 0.4910 m
inside. The nearest edge can differ from one point to the next. Averaging
positions before measuring depth changes the result.

Use the native oriented boxes at that instant, with box-centre fallback
to track position, track Z and heading projected into site XY. Include
every other confirmed car or bus with zero misses, even one flagged at
another building. The last column gives the shortest plan distance to
any such rectangle over the eligible observations. Missing matches
cannot exclude an untracked object, another surface or a different
optical path.

| Site                 | Arrow decision                   | SHA-256 of the comparison vectors (gzip)                           |
| -------------------- | -------------------------------- | ------------------------------------------------------------------ |
| Columbus–North Point | `gms:01M678THXY2V5KK866E61J4353` | `99723e7876e38b79c1e251de9b4e691cff18ffe4217ab2f9e95786a8e4e8e828` |
| Lombard–Broderick    | `gms:01M65C8GPFW8M1PEW4F9M54TZY` | `431d31bc5504a750013126d8dee40eb302c155185c3a52df6b848881d4d7e273` |

## What did the longer view add at Hyde, Howard and Ashbury?

On 30 December 2026 I checked the original packets across each recording at the
published placement. **Keep all three approaches open.** At east O’Farrell the
short terminal breaks the common footprint. At Howard the laser occasionally
reaches the far marking but misses the limits. At Ashbury the measured surfaces
shift during the recording and the visible bands extend beyond the proposal.
The other three Hyde crossings remain in the public scene.

### East O’Farrell at Hyde

April 2023 3DEP shows eight peaks along the crossing in a strip from 0.25 to
1.25 m along the proposed strokes. The centres in metres were −3.775, −2.275,
−1.025, 0.350, 1.725, 3.225, 4.725 and 6.350. The first separation of 1.50 m
is within the observed 1.25–1.625 m range. The largest departure from equal
spacing between the outer two was 0.286 m. In the strip from 1.90 to 3.60 m,
only seven peaks appeared. Neither peak count alone establishes the painted
extent.

For each peak take a slice within 0.255 m of the centre and measure the
continuous bright length containing 0.75 m across the footprint. Use 0.125 m
bins centred from −1.50 to 5.375 m. Vary the cutoff between the 20th and
90th percentiles of that smoothed profile. At half contrast the southern
terminal ran from −0.1875 to 1.5625 m. The other seven spans measured 3.50 to
3.875 m with a median of 3.75 m.

| Fraction of contrast | Terminal length (m) | Fitted span with seven (m) | All eight |
| -------------------: | ------------------: | -------------------------: | --------- |
|                 0.40 |                2.00 |                      3.801 | Rejected  |
|                 0.50 |                1.75 |                      3.712 | Rejected  |
|                 0.60 |                1.75 |                      2.471 | Rejected  |

I tested the plan view with the existing
[pattern fitter](../../../tools/s2-archive/crosswalk_pattern.py). Use the
0.71 m proposal width and the convex hull of the observed stroke corners in
each case, with local Z set to zero. The seven-stroke fits all gave 1.432 m
pitch. The sensitivity of their length matters. Dropping the eighth stroke
would hide the hardest part of the comparison.

At the southern centre, within 0.23 m along the crossing and 0.10 m of the
ground, channel 16 supplied 32,596 returns in 1,177 seconds between −0.25 and
0.25 m across. From 0.50 to 1.50 m just 32 returns appeared in 16 seconds.
From 2.50 to 3.50 m there were 63 in 18 seconds. Median intensities were 38,
46 and 89 respectively on the 0–255 scale. This uneven sampling cannot locate
the end. Obtain a dated side view of the southern stripe and the next one
together. Check for a deliberate short stroke or a separate marking before
fitting the group.

### Northwest Howard at 6th

The five-bar proposal starts too late to account for all the bright bands.
Between 0.20 and 1.50 m across the footprint the August 2022 NOAA profile has
a peak at −4.125 m and the February 2025 profile has one at −4.50 m. Use −4.25 m
as a search position. In a band within 0.23 m of it, between 0 and 3.575 m
across, **176 returns in 44 distinct seconds** lay within 0.10 m of the road.
The median intensity was 35 of 255, against 30 in two strips 0.55 to 0.85 m
away. These strips have different sightlines. The difference cannot identify paint.

Within the same band I checked 0.05 to 0.35 m inside and outside both proposed
edges. All four areas were empty at 0.05 and 0.10 m height tolerance. At 0.15 m
the first edge gave 26 outside and 44 inside. The far edge had no
returns inside and 17 outside. The gap at the far edge persists. Check the
full northwest span from a different angle, including the markings beyond the
five-bar group. The registration remains manual.

### Northeast Ashbury at Downey

I compared the [transverse proposal](#ashbury-paint-and-the-disputed-frontage)
with the recorded surface between 0 and 3.277 m across, within 0.10 m of the
road. Pool five seconds each from 110, 410 and 760 s. Seven bright bands
appeared at 0, 1.50, 3.00, 4.375, 6.00, 7.50 and 9.125 m along the crossing.
The last lies 0.86 m beyond the proposed span. In two-second windows every
100 s from 50 to 1,150 s, nine showed seven peaks. The last three showed
six, missing the one near 7.50 m.

Across the whole recording, the band within 0.23 m of 9.125 m had 171,575
returns in 1,221 seconds within 0.10 m of the road and between the proposed
edges. At the 3.277 m edge the inner and outer strips had 34,572 and 1,268
returns, with median intensities of 122 and 48. Both strips at the opposite
edge were empty. At 0.15 m height tolerance the opposite edge had 19 inside
and six outside. Here each edge strip runs from 0.05 to 0.35 m from the edge.
Repeated views of a few scan lines cannot establish seven complete stripes.
Check both edges and the end beyond the proposal.

#### Did one placement describe the whole recording?

I compared 0.22 s samples with the 110 s sample, excluding the crossing and
its surroundings from −4 to 8 m across and −6 to 15 m along. Use returns
between 4.8 and 50 m range, either within 0.20 m of terrain or more than
4.5 m above it. In sensor coordinates fit local planes within 0.65 m of the
first return per 0.35 m cube. Require ten returns from two or more channels,
normal standard deviation at most 22 mm, both in-plane standard deviations
at least 85 mm and absolute incidence cosine at least 0.12. Require the
absolute vertical component of the normal to be at least 0.93 on the ground
or at most 0.28 on high surfaces. Project the centre onto the plane.

Keep planes with a 410 s neighbour within 0.22 m in space and 0.04 m of
the plane. Thin each comparison sample to one point per 0.06 m cube. Divide
the 646 centres by parity of the sum of 2 m cube indices. The even set gives
267 ground and 101 high planes for a relative rigid fit. The odd set reserves
223 and 55 respectively. Apply ten nearest-neighbour point-to-plane updates
from identity, limiting distance to 0.22 m and absolute residual to 0.145 m.
Use full weight to 12 mm and inverse residual weight beyond. Compare the same
reserved centres reachable within 0.22 m before and after each fit.

| Start (s) | Ground centres | Ground median absolute error (mm) | High centres | High median absolute error (mm) |
| --------: | -------------: | --------------------------------: | -----------: | ------------------------------: |
|       650 |            223 |                       3.78 → 2.38 |           55 |                     6.65 → 6.68 |
|       750 |            217 |                      10.17 → 2.68 |           55 |                     7.61 → 6.84 |
|       850 |            186 |                      22.77 → 3.00 |           55 |                   32.01 → 10.24 |
|       950 |            187 |                      21.39 → 2.42 |           53 |                    30.86 → 8.78 |
|     1,150 |            199 |                      15.61 → 3.18 |           55 |                    9.99 → 11.34 |

One-second checks over 660–670, 790–810 and 1,100–1,150 s found changes
over 0.5 mrad between neighbouring rotation vectors around 664–669, 796–803,
1,125–1,129 and 1,143–1,147 s. These are sampled intervals. They neither
identify the cause nor time a physical movement precisely.

At 850 s the inverse correction would shift the four ground corners of the
expanded test area (0 to 3.277 m across and −0.5 to 9.5 m along) by up to
78 mm horizontally and 52 mm vertically. Swapping the fitting and reserved
sets changed a corner by up to 9 mm, and allowing a common range bias by up
to 20 mm. Yet the 95th percentile absolute height difference over **all**
returns in that area rose from 0.026 to 0.055 m against the terrain. The
relative fit aligns two samples. It cannot tell us which sample is correctly
placed. Check the time windows separately before changing a pose.

### Repeating the three crossing checks

I read back the Arrow models, registrations and street-use features twice.
The public record IDs, model and current site bundle matched. Each registration
also has an older bundle ID from the time of its decision. Keep that distinction
when replaying the check. The largest difference in any translation component
between the retained public matrix and the Arrow decision was 0.043 mm, within
the rounding of the export. No pose, layer or export changed.

| Survey  | Source capture                         | Placement record                 | Crossing proposal                |
| ------- | -------------------------------------- | -------------------------------- | -------------------------------- |
| Hyde    | `d40c419e-b5cc-4c0b-844a-f9b02bd9249f` | `gms:01M680DBY7PV1RD7FVESY922EM` | `gms:01M680M3F279WR199DG186GDPB` |
| Howard  | `34360ea1-e35c-4afb-8133-8b30439943aa` | `gms:01M69JDEK423MMZWZAHAYDCZMV` | `gms:01M69JHYXR3PP9YFVNVAHGK03J` |
| Ashbury | `69290ea7-08c9-4a98-9672-e708e1984dda` | `gms:01M637XHPEK6ANSKE5PZKWQG6B` | `gms:01M63835XNXXJP3YR23FPZ2EEN` |

The time origin is the first matching packet's host clock in Unix nanoseconds.
It falls 54,670 ns after the first replay timestamp in each recording. Count
distinct whole seconds by flooring elapsed time. Inspect original 1,308-byte
packets with ten Pandar40P blocks. Use the recorded rotation speed, firing
corrections, channel angles and 4 mm range units. Keep near-road
returns within the stated bounds regardless of track assignment.
For the sequential comparison use open limits in metres across and along,
respectively. At Hyde use (−0.5, 4.5) and (−4.75, −2), at Howard (−1, 4.65)
and (−6.5, 10), and at Ashbury (−1, 4.5) and (−1, 10).
The long gap on Howard ends at 145.724504 s. Leave gaps empty.

| Survey  |           Origin (ns) | Matching packets | Last packet (s) | Largest gap (ms) |
| ------- | --------------------: | ---------------: | --------------: | ---------------: |
| Hyde    | `1788458755344757000` |        2,161,628 |    1,200.903321 |           17.178 |
| Howard  | `1788475843642244000` |        2,162,538 |    1,202.522989 |        1,025.373 |
| Ashbury | `1788290733019449000` |        2,209,146 |    1,227.260203 |           15.510 |

Use metres relative to each proposal's first corner. Project horizontally
onto the unit vectors towards corners two and four for across and along
respectively. Swap those axes at Ashbury. Bilinearly interpolate the ground.
Gerardus stores the grid corner in its local binary metadata and the centre
of the first cell in the exported grid. My first diagnostic subtracted an
extra half-cell at Hyde and Howard. After removing it I checked 9,280 positions
per site against the local binary. Maximum discrepancies fell from 68.45 to
0.49 mm at Hyde and from 71.35 to 0.47 mm at Howard, rounded up. The figures
above use the corrected pass.

Check the sequential read with separate reads of five seconds starting at
25, 60, 160 and 260 s at Hyde, 60, 160 and 260 s at Howard, and 110, 410 and
760 s at Ashbury. Add the twelve two-second windows described above at all
three. Exclude one millisecond at each boundary for the single-precision
time comparison. Within the retained areas and 0.18 m of terrain all 27,694,
32,489 and 195,487 rows respectively matched exactly on both coordinates,
intensity, height difference, channel and time. Both reads share the decoder.

For peak checks use 0.125 m bins of mean intensity along the crossing, with
linear interpolation across empty bins and smoothing weights 0.22, 0.56 and
0.22. Use centres starting at −4.9 m at Hyde, −7 m at Howard and −1.5 m at
Ashbury, ending before 7.1 m, through 10 m and through 10.5 m respectively.
Keep local maxima at least 38% of the way from the 30th to 90th percentile,
brightest first, suppressing neighbours within 0.84 m. For 3DEP use positive
intensity ground returns of class 2 excluding flag mask 12. For NOAA use
mean RGB. Interpolation helps locate candidates. The edge counts use actual
returns only.

| Input SHA-256 | Recording                                                          | April 2023 3DEP site array                                         |
| ------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Hyde          | `beadc6f7ca2c58488b64f8482278818d405afe3a76d5011ed0bb574fa52447f8` | `88fce90284456b1782979c12e0b1b8f65d296af9981e96ab36ae894d9a6041d8` |
| Howard        | `ab3c24890bc5f0cdd75ec9cfdb12fcc730acb41c8e38851aa41c50804d090bff` | `f4df55e06c83769559c4d82d31b0b8a40f65a3effe1b64acf50acb1ad1b2ffac` |
| Ashbury       | `0f6811cd96c8a3aea33b9b960d83ed8a0352280e2e79959b1060dda96225d963` | `16be84fe1469eb3c2efda8610c36ef960f9c57b7d29c810e462228c7196c8489` |

The Howard NOAA crop hashes in date order were
`31794a15b9c0b5ba77359406f5aac5aff438134bfbaa0d9f246167d98e8e1da5`
and `f971d636ef5b3a22de8bbfa1f8ad5ea422412d6605aaa20d448b43906992991e`.
The angle and firing tables had SHA-256
`d0f15c636fa70ebe5217e7f8ff96e75eefc0ff7b9b4e8f41f3cb085ec6c3084f`
and `72e01a3fa27fef59e237d3717f167d822700045d957976860123d8531e91fa1d`.
The pattern fitter at `02a007a1ff7adaa045b70271382edad1e95cbe93` had SHA-256
`3e071555313d5abdcd514327ae735447ff2bc31fc7dbf71abe1b59a3519f4352`.
The source manifest has SHA-256
`099e8ec02d195c14035b25dd291f6ecfed07f4d816ac514177d3173019fb54e7`.
All 94 files in the private evidence copy passed checksum readback. Its
manifest has SHA-256
`5432159eff087b75ff7cc5af1e680b93961e5094d1f71304a397374379e68095`.

## Evidence and next checks

The pinned source indices, native inspection records, 31 NOAA crops, the alternate Marina imagery, the NAIP crops, capture-era paint checks, and
readback and browser receipts live under **work/crosswalk-inventory-20261214** on the
directly attached LiDAR volume. The west Hyde save and the Howard and Columbus replay checks
are under **work/vv-crosswalk-review-20261214/evidence** on the same volume. Keep those with the
exact bundle and capture receipts. This review made StreetUse display edits in Arrow.

Prioritise the surveyed approaches with complete optical evidence, then bind the December
captures and review the public versus Arrow pose revisions. Marina’s disputed physical
ends still need corroboration. Seek first-party observations or an official dated measured
record for shadows and uncertain endpoints. Read the saved geometry back through the native
painter and carry verified rows into a local web export before proposing a public scene refresh.

## Lombard–Laguna browser and source check

On 1 January 2027 the current Arrow readback for scan
`sha256:b5cbb728acf1ff5980a0b15fc359273f4c9c67e298879f0e5c005f27a80cc7ef`
matched the four crossings in the checked-in vector file. The accepted record
was `gms:01M65JQPJ01KGD7PQ8P8FHDPNM`. The live compressed vector file and the
checked-in file both had SHA-256
`e9f9bde1d054dd83d20419d22fd89814c189136c19cf6da16cc6d2ff21accbc2`.
This confirms the served file matched the checked-in file at the time of the
check; it is not a new registration or a new survey of the paint.

| Approach | Feature                          | Revision                         | Stripes |
| -------- | -------------------------------- | -------------------------------- | ------: |
| North    | `gms:01M9SGNB67NK022A26WZMDB8X4` | `gms:01M9TKR2SVKGSDZY2MR4GKJ47G` |       6 |
| East     | `gms:01M9SK8BM5904E8XR05D2Q18V8` | `gms:01M9TKR2T0NK5P7Q1389P1E4T9` |      14 |
| South    | `gms:01M9WHWTV6XXM9H2492GA40EPY` | `gms:01M9WHWTVJE47GCTNN1PERZ266` |       6 |
| West     | `gms:01M9WHWTVJ32M2ZYY6RTXASDD9` | `gms:01M9WHWTVXXFJ7JZP898C2FG2M` |      14 |

I viewed the published recording at 310 s in overhead and oblique views with
Google 3D scenery loaded. The north and east sets were visible. Parts of the
south and west sets were obscured in the normal view; the through-scenery
control identified hidden paint there. The control was reset afterwards. The
views were not retained as screenshots, so repeat and save both normal views
for each approach before closing the browser evidence requirement. These
observations do not validate physical stripe endpoints.

A fresh `--check-lane-sources` read from Arrow found all **nine of nine**
affected published lane IDs absent, all nine carrying reviewed windows. Keep
the existing published vector file until those histories and windows have been
reconciled under the [lane recovery plan](../../plans/lidar-arrow-lane-recovery-plan.md).
A separate current preflight checked 27 published survey vector files: 26
had missing lane sources, totalling 132 of 137 lane IDs, including 80 with
reviewed windows. Pending surveys without published vectors are outside this
check. The crossing preview refused this site because it already has published
crossings. No Arrow features or published assets were changed in this check.

## 1st–Mission: two ground references

The accepted manual decision at `site/808580631` is
`gms:01M682WRJ332JKT7FHT6NY0818`. The original 90-second recording
`2d0b6280-ee46-4606-9025-9adfd03ed843` opens in VelocityVisualiser with that
decision. The recovered run record identifies it as full-frame. A prior
comparison-only session could not establish that mode. This binding does not
qualify the placement or establish that every recorded frame contains all returns.
At 44 seconds the plan view did not resolve the crossing ends or the physical
clearance under the mapped frontage. The four approaches remain blocked.

Can the 2025 airborne returns help check the reference ground? I compared two
retained bounded crops of the [2025 Bay–Delta LiDAR survey](https://www.fisheries.noaa.gov/inport/item/80225)
with the retained 2023 3DEP ground grid. Both crop hashes matched their acquisition
receipts. Use unwithheld class 2 returns within 20 m of the crop centre and sample
the one-metre grid bilinearly. Apply the site's HTDP-predicted 2010-to-2025
horizontal displacement in reverse: 0.281 m east and 0.430 m south. Keep NAVD88
heights unchanged. The reference frame conversion and grid sampling follow the
existing epoch-aligned ground review. Split samples by east and north relative
to the corrected crop centre. The two files may overlap; do not add their counts.

| Crop suffix | Area              |            Finite returns |        Median NOAA minus grid (m) |              Absolute p95 (m) |
| ----------- | ----------------- | ------------------------: | --------------------------------: | ----------------------------: |
| `01131148`  | Within 20 m       |                     8,032 |                            -0.100 |                         0.138 |
| `01131148`  | NE / NW / SE / SW | 764 / 3,220 / 938 / 3,110 | -0.101 / -0.098 / -0.107 / -0.100 | 0.126 / 0.136 / 0.158 / 0.133 |
| `01331148`  | Within 20 m       |                     4,128 |                            -0.105 |                         0.148 |
| `01331148`  | NE / SE           |             2,036 / 2,092 |                   -0.106 / -0.104 |                 0.144 / 0.156 |
| `01331148`  | NW / SW           |                     0 / 0 |                                 — |                             — |

These are vertical differences between reference surfaces, not a held-out fit of
the roadside sensor. The roughly 0.10 m median difference needs consideration in
any local height gate. The check does not establish horizontal placement, wall
locations, stripe presence or endpoints. Identify nonparallel fixed controls and
hold out separate controls before using the pose; obtain dated evidence for both
ends of each crossing. Keep the four published lane paths and their reviewed scope
until the [lane recovery](../../plans/lidar-arrow-lane-recovery-plan.md) is complete.

Crop `01131148` has SHA-256 `fff0a4a18b5241c157e40f76498ff9c8331c39e23bcdcd84ca633167d242676b`.
Crop `01331148` has SHA-256 `c3ec0aad6bb294f84ce61e428dde431ebe6ba4ad1cf514b4bdab03bfeae9a888`.
The ground grid has SHA-256 `350a8fc3c291e3f71a383805fbd037bda14ddfba822edaa21988c04e5c427f38`.
The previous review method script has SHA-256 `8f12ec36e45707d792ca3ece2bd3d9b47da7b578fae7f765c13583ddb6cf7a98`.
The source receipts and local screen are retained under
`work/survey-registration-review-20261214` on the directly attached LiDAR volume.
No Arrow row or web export changed in this check.

## City sheets near Haight and Divisadero

Three neighbouring surveys have additional city drawing leads. These sheets describe
historical design or signal inventory, not measured 2026 paint. Their reuse terms for
geometry have not been established. No crossing was traced, saved or exported from them.
The drawings help name the approaches and identify where independent evidence is needed.

| Survey            | Source and scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | What remains                                                                                                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Haight–Divisadero | [SFMTA signal inventory, revision 2](https://safitwebapps.blob.core.windows.net/%24web/Signal_Inventory/Current_PDF/DIVISADERO_HAIGHT.PDF), dated 4 February 2019, depicts four crossings and median breaks on Divisadero. [STR-8036.1, revision 11](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/H_Streets/Haight%20St/Haight%20St_Str-8036.1%20%28Central%20Ave%20to%20Pierce%20St%29.pdf), revised 27 April 2026, includes this junction and shows white staggered markings. | Confirm capture-era stripe counts and both ends against registered observations. The plan is not proof of the 2026 as-built condition.                                                                            |
| Pierce–Haight     | [STR-8036.2, revision 7](https://safitwebapps.blob.core.windows.net/%24web/Striping%20Drawings/H_Streets/Haight%20St/Haight%20St_Str-8036.2%20%28Pierce%20St%20to%20Octavia%20St%29.pdf), revised 6 October 2025, includes the junction.                                                                                                                                                                                                                                                                 | The [offline tilt correction](#how-far-does-the-pierce-correction-get) still needs independent mounting-height and horizontal controls; keep the end-of-recording motion separate. Confirm observed marking ends. |
| Fulton–Divisadero | [Public Works signal plan E-9.0](https://safitwebapps.blob.core.windows.net/%24web/Signal_Inventory/Current_PDF/DIVISADERO_FULTON.PDF) names this junction on its first page, with a 2022 design date, December 2023 revision and January 2025 annotation. Its PDF metadata names another location, so use the page title rather than the metadata as the scope.                                                                                                                                         | Check the early wide box and the scanner's late movement separately. Confirm the placement and crossing ends with independent observations.                                                                       |

On 1 January 2027 I opened the original Haight run
`1b7ef28a-476f-48b1-96ec-9198258ac54b` in VelocityVisualiser with accepted
record `gms:01M64EW11AT2MM4RZYNGGKNA1W` and scan
`sha256:b59d15efad5d8c4e0bdf7e8206fd5dac37b79772215c399c15e981e4866a190a`.
The isolated run record and all 103 track rows matched the retained review database;
only the relocated VRLOG path differed. The source header and index fingerprint was
`99408d80f9ea25855b3ff0abfe8368f102c167b73076993e111be033a891b27b`.
The native review has six blocked overview bookmarks: east and west, plus separate
north and south spans on either side of the historical median. The bookmarks do not
assert that the 2019 schematic matches the 2026 paint. Arrow returned zero crossing
rows. Its current street-use response lacked the one published lane ID, which carries
a reviewed window, so preserve the published vectors until lane recovery.

The four source files, in the order above with STR-8036.1 after the signal inventory,
have SHA-256:

- Haight signal inventory: `fbc6cc6eb1f1c3f9b689a1e505a0a88e44482e21d0fef298058455b2605a2bbb`.
- STR-8036.1: `b982561dc11fc0216f467df73602da3b5b1b0d2b341c5d9a84110e8b73ad5416`.
- STR-8036.2: `af354a32dec40de0251d93df118c10bf72eb004c359642fa3922d462b08aaff6`.
- Fulton signal plan: `d11a4faa2445f2525333831272e6713ed1146f8d81950364fb487da53d80b7f2`.

The source copies, receipts, Haight queue and isolated review database are under
`work/survey-registration-review-20261214` on the attached LiDAR volume. The
[earlier full-rate checks](#the-divisadero-and-pierce-recordings-on-30-december-2026)
remain the basis for their reported placement and motion limitations. No Arrow or
published survey data changed in this review.
