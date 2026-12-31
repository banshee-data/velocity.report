# Crosswalk and scoring outline editing in Velocity Visualiser

Extend the Street Painter so an operator can trace a crosswalk, edit it on a later visit and see the same geometry in a published survey. Use Marina at Broderick to prove that an editable scoring outline can also reproduce today's track results.

- **Status:** Marina outline and stripe editing implemented with a reviewed JSON handoff. Native open paint features, direct browser writes and general alignment controls remain proposed.
- **Owners:** Gerardus stores site geometry and its revisions. Velocity Visualiser (VV) edits it. velocity.report defines what a scoring region means for a recording and publishes the reviewed revision.

Read the [crosswalk display check and Arrow verification](../lidar/operations/survey-crosswalk-display.md)
before exporting a reviewed crossing. For a mismatch with imagery, check the
[local height comparison](../ui/google-3d-scenery.md#comparing-local-geoid18-with-the-city-height)
and independent ground evidence before editing paint.

## Marina spike results

The Marina debug view reads the [versioned review geometry](../../public_html/src/js/marina-review-geometry.js). The homepage and survey analysis use its same sensor-XY scoring ring. The web debug editor downloads a JSON draft. Review it, update the data in the browser module and rebuild to publish the overlay and scores together. Closing the editor switches the 3D overlay back to the published version. This is a Git review path for the static site.

Use `/surveys/marina-broderick/?debug=true#scene-marina-review`, then open **Crosswalks and scoring outline**. Select the scoring outline, a crossing outline or a set of paint stripes. Drag a vertex or enter its sensor coordinates. Drag an edge to move it, set **Connected edges** to move a run of edges together, or use **Bend line into curve** to drag an outline edge into a sampled quadratic curve. Paint stripes have endpoints and a width. Use the Crosswalks layer switch to control their replay visibility.

**Segment JSON** gives each edge as a `from` and `to` pair in sensor XY metres, with `width` on paint stripes. For a closed outline, the end of each edge must match the start of the next, including the last edge. **Apply segment JSON** previews the edited geometry. **Download geometry** validates the draft and keeps the placement, feature IDs and source revisions required by Gerardus. Closing the editor restores the published geometry. New or cleared crossing outlines can be previewed here. Create or remove the corresponding features in VV before capturing the next source revision.

In VV, place the Marina reference and select **Paint streets → Surface → crossing**. The saved crossing shows its white paint at the recorded stripe widths. Open a saved crossing with Select. Move or insert a vertex and save with an author. Delete and save to clear a feature. To bring a saved VV revision into the web draft, capture its Gerardus feature ID to a separate file, review the diff and update the web export.

```sh
python3 tools/s2-archive/capture-marina-crosswalk.py \
  gms:FEATURE_ID 'Broderick approach' --module > /tmp/marina-review-geometry.js
```

Apply a downloaded homepage or survey draft to the local Gerardus service with `grpcurl` installed. This updates the edited existing crossing revisions in one request and rejects a draft based on an older revision. The command writes the saved geometry back out for web review.

```sh
python3 tools/s2-archive/capture-marina-crosswalk.py \
  --apply ~/Downloads/marina-review-geometry.json --author 'Survey reviewer' --module \
  > /tmp/marina-review-geometry.js
```

Gerardus stores the stripe endpoints and widths on each crossing revision in the `crosswalk_paint_enu_v1` tag. Values are in the site's east, north, up frame and use the same placement as the crossing. VV draws the bands at those heights, and the web exporter transforms the endpoints back into sensor XY. The transfer uses the ground-draped outline's local plane for endpoint heights. The browser previews outlines and paint together and exports a draft for review before the local write.

The initial capture follows ground-classified USGS 3DEP intensity (`sf-b23`, Gerardus aerial asset `sha256:4881cf62f0b0d8259e3816f4e5f2b19ac3a7904189c9f384a848359913e7b728`). The operator view uses an 82 × 90 m crop projected into the recording's sensor XY using the accepted pose. It shows intensity from class 2 returns with nonzero intensity, binned at 12 pixels per metre and resized for display. Both striped crosswalks are clearly resolved. The Broderick outline follows the stripes across the side street, and the Marina Boulevard outline follows the stripes across the boulevard. The thin stop bar on the opposite boulevard approach is visible as a separate marking. The white stripes drape onto the survey surface. A common axis, width and pitch for each crossing give seven stripes on Broderick and twelve on Marina Boulevard. The Marina fit includes two faint stripe positions at the regular pitch. The paint coordinates are stored alongside the review rings, so editing a review boundary leaves the traced paint in place. The date of the imagery and the source pixels limit what can be asserted about current paint.

Gerardus's isolated Marina copy supplied the create, exact retry, reload, edit, stale rejection and remove checks. A fresh capture of the seed feature through its site-frame HTTP view differed from the gRPC seed by at most 0.000056 m in plan after coordinate rounding. This is the transfer error. Absolute field alignment remains unmeasured. The spike stores a crossing outline in VV and one editable closed outline per crossing on the web.

The comparison against main at `357b98ed5` used the extended 17-vertex scoring outline and all 64,527 finite track positions in 6,011 frames. It found 15,266 positions inside the ring in both versions and identical scores across 1,939 tracks with or without fragment joining. Each run found 493 minima in the scoring region and 462 minima in a counted lane within the region. The earlier baseline below predates that outline extension.

### Refined scoring curves

The cyan scoring outline uses 15 segments on the high-station Broderick curve and 12 on the
low-station curve, up from five and four. The update uses kerb records `4789` and `2072`
projected through Marina’s accepted placement and the independent survey ground. The first
curve joins the previously fitted LiDAR straight edge. The existing approach caps bound
both ends of the scoring area. [DataSF Curbs and Islands](https://data.sf.gov/City-Infrastructure/Curbs-and-Islands/emxt-b6yg)

Gerardus revision `gms:01M94T1PWYX68EJG24G821G16T` on the Broderick approach crossing
holds the outline in `velocity_report_scoring_outline_v1`. The tag carries the scoring
polygon in sensor XY metres, the accepted placement ID and the two source kerb IDs.
When only the scoring ring changes, pass `--scoring-only` with `--apply` to update this
tag. Capturing the crossing restores the scoring polygon and records the current
revision in the web geometry.

The round trip recovered all 35 scoring vertices exactly and verified the existing physical
crossings and stripe records against Gerardus. The replay comparison covered 6,011 frames
and 64,350 track positions after identity review. Three positions moved outside the scoring
area. The sampled minima for all 1,931 tracks stayed the same, both for the scoring area and
for counted lanes.

## What already works

| Flow                          | Finding                                                                                                                                                                                                                                                                                                  | Extension                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| VV Street Painter             | A north-up plan view already supports drawing open and closed shapes, moving vertices, inserting on an edge, deleting, snapping, undo/redo, reverting and saving a batch. VV's surface picker offers five values.                                                                                        | Expose Gerardus's existing sixth value, `surface=crossing`. Reuse the same gestures for paint and scoring outlines. [Editor](../../tools/visualiser-macos/VelocityVisualiser/Alignment/StreetUseEditor.swift), [operator guide](../ui/visualiser/gerardus-alignment.md#paint-mode-the-street-painter)                                                                                                                                                                                                                                            |
| Gerardus crosswalks and kerbs | SFMTA continental-crosswalk records locate intersections. W5 independently infers continental outlines and transverse markings from intensity. DataSF kerbs and observed kerbs have separate provenance. Gerardus already validates a closed crossing surface against the carriageway.                   | Retain reference features and let the operator adopt a copy with a link to its source. A crossing area can exist without visible paint. [Markings](https://github.com/banshee-data/gerardus/blob/c0bd3f94e5e0de0cdb6272c7a796f88e115d5c0a/src/lane_markings.rs), [kerbs](https://github.com/banshee-data/gerardus/blob/c0bd3f94e5e0de0cdb6272c7a796f88e115d5c0a/src/kerbs.rs), [crossing semantics](https://github.com/banshee-data/gerardus/blob/c0bd3f94e5e0de0cdb6272c7a796f88e115d5c0a/docs/plans/LANES-AND-LIMITS.md#33-a-crossing-surface) |
| Browser authoring             | The old Streets route redirects to the read-only site viewer. Gerardus still exposes a restricted HTTP street-edit endpoint alongside VV's gRPC endpoint. The HTTP reader can return site metres. The writer takes longitude and latitude and converts them on the server.                               | If a raster is easier to trace in the browser, add a private trace tool to the existing site viewer. Reopen and edit the same feature in VV. Keep public survey pages read-only. [Old route](../../web/src/routes/lidar/streets/+page.ts), [HTTP geometry conversion](https://github.com/banshee-data/gerardus/blob/c0bd3f94e5e0de0cdb6272c7a796f88e115d5c0a/src/geojson.rs), [write contract](https://github.com/banshee-data/gerardus/blob/c0bd3f94e5e0de0cdb6272c7a796f88e115d5c0a/docs/INTERFACE-EDITS.md)                                   |
| Public survey and scoring     | The exporter keeps reviewed travel lanes from `street_use` and filters out crossing surfaces and paint. Marina's published vectors contain seven reviewed lanes, two observed kerbs and no crosswalk. The scoring outline is calculated separately in sensor XY using a through lane and a 4.5 m margin. | Whitelist reviewed marks and export the scoring region by feature revision. Use the same ring in the debug overlay, homepage plan, track review and scoring predicate. [Exporter](../../tools/s2-archive/scene-vectors.py), [Marina box](../../public_html/src/js/marina-stop-lanes.js), [track scoring](../../public_html/src/js/survey-stop-metrics.js)                                                                                                                                                                                        |

### Three things the operator can draw

1. **Crossing area.** Use the existing closed `SURFACE` with `surface=crossing`. This is the area used to study pedestrian crossings. An intersection point can help find a crossing but cannot supply its corners.
2. **Painted crosswalk line or outline.** Extend the editable kinds accepted by Gerardus for operator-reviewed `LANE_MARKING` features with the existing tag `marking=crosswalk`. Support an open line and a closed outline. Several lines can belong to one crossing through a stable group or feature reference. Store the source feature ID when adopting a W5 proposal. Opening, moving, or clearing a reviewed mark leaves the source observation available. Existing kerbs serve as snap targets. A later operator correction to a kerb can use the same copy-and-link pattern.
3. **Scoring outline.** Add a closed analysis-region kind with a stable site feature ID in Gerardus. In velocity.report, bind the recording and metric to its reviewed row ID and placement record. Keep the box editable independently of crosswalk paint and crossing areas. Moving a paint edge alone must never change which vehicle samples count. Preview an edited scoring region against replay before adopting a new scoring revision.

For all three, reuse `ListStreetUse` and `EditStreetUse`, append-only versions, author, expected row ID, and a stable request ID for an exact retry. Include source dataset and observation date, input feature or raster ID, placement or reference bundle and review status. The server returns the actual saved shape after snapping and draping. Capability-gate the new kinds for older clients and servers. Keep unknown kinds intact on a partial-client save.

Use the existing Select tool to re-open a mark by ID. Distinguish cancelling a draft, removing a vertex and clearing the selected feature. A saved clear appends a removal. Restore creates a compensating revision. Validate finite vertices, distinct endpoints and simple, nonzero-area rings after snapping. Let the operator trace narrow paint or a scoring boundary without the existing 0.5 m street snap moving it onto a kerb. Exclude analysis boundaries from snap targets for physical features.

## Canonical Street Painter rollout

Use one operator entry point, **Paint streets**, rather than a separate editor for each layer.
Gerardus remains the source of the approved site-frame geometry; the recording and public
viewer read a pinned export. The browser's existing edge, curve and stripe tools are useful
for comparing workflows, but their drafts are not a second approved geometry store.

| Geometry                                       | Initial edit policy                                                                                                                                              |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stop line                                      | Measured two-point line; never union or infer it from a crosswalk edge.                                                                                          |
| Approach stop zone                             | Directed polygon linked to specific lane, stop-line and crossing revisions; adjustable depth starts at 4.5 m. Resizing must keep the stop-line edge constrained. |
| Travel lane                                    | Open, directed line; extend, move, split and join only where order, role and provenance remain valid.                                                            |
| Crosswalk                                      | Closed outline; keep painted stripe endpoints and widths separate from the outline.                                                                              |
| Kerb and street centreline                     | A capability-gated override can be saved for one open DataSF reference kerb. Street centrelines remain read-only. Original geometry stays available.             |
| Buildings, walls, terrain and derived previews | Read-only by default. Add editing only when the geometry type, authority and validation rules are defined.                                                       |

Start with one approved kerb or street-centreline correction on an isolated fixture. Select the
measured reference in the native plan, draft an override against its stable source ID and revision,
then move or extend the line using the same tools as a lane. Save the override, not the reference.
Reopen the recording to verify both the unchanged reference and the edited revision. If the
upstream source, accepted placement, or an edited row changed since selection, retain the draft
and request review rather than silently reusing the old attachment. Do not allow an override on
one road level to be snapped to another.

Keep selections, preview and draft undo local. Save related edits in one changeset with an
expected row for each write and a stable request ID for an exact retry. After save, undo writes a
compensating revision; it does not remove history. Permit polygon union only for compatible
roles and a valid single outline, until multiple contours and holes have explicit support.
Permit line joining only for compatible, directed, unambiguous endpoints or collinear overlap.
Use validated per-layer snap tolerances. Record the independent measurement source and date,
reference and feature revisions, placement, author and review state. Capabilities must be
explicit; an older client must not erase an unknown kind when saving the kinds it understands.

Pin the reviewed row IDs, reference bundle and accepted placement in the export. Verify that the
native reopened mark and exported geometry match after applying the published transform and
precision rules. Test an exact retry, stale collaborator write, rejected join or union, explicit
revert, sparse or missing ground, and adjacent roads on different levels. Then repeat the native
edit and export check for an existing stop zone. Leave the published Marina geometry and scores
unchanged: a broad review outline, an inferred paint edge and a measured upstream stop line
are distinct inputs. No new public stop result follows from this rollout.

## First spike at Marina

| Work                                                   | Engineer-days | Acceptance                                                                                                                                                                                                                                 |
| ------------------------------------------------------ | ------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Check the tracing evidence and establish a baseline    |         0.5–1 | Identify one legible crossing, source date, reuse rights, CRS and independent ground support. Compare paint to LiDAR intensity. Record disagreement or obstructed edges.                                                                   |
| Place, edit and clear one crossing and its paint in VV |       1.5–2.5 | Draw the area and at least one open paint line, save, close and reopen, drag a vertex, insert/delete another, clear and restore. Preserve IDs across edits. Test a stale save and exact retry.                                             |
| Publish and compare                                    |         1–1.5 | Export the reviewed line and area using the checked placement. Compare vertices in VV and the web survey, including on sloping ground. Clearing a line removes it from a fresh export.                                                     |
| Prove the scoring migration                            |             1 | Import the existing four corners at full precision into a test region, render the outline and run the existing minimum-speed rules beside the proposed region reader. Leave the published score on its original revision during the trial. |

**Spike total: 4–6 engineer-days** for one engineer familiar with the repositories, one prepared site, a working Gerardus and a traceable evidence layer. This buys an end-to-end trial and a decision on authoring in VV or adding browser input. The one-day scoring exercise uses a fixture and a read-only comparison. Production changeset support for scoring follows below.

**Imagery choice.** Start with our placed LiDAR and the 3DEP intensity evidence. Gerardus road reviews have used the City's `p2025_rgb8cm` imagery. Confirm its tracing and derivative-publication rights and the specific site's coverage before enabling it as an editing layer. NOAA publishes an alternative February 2025 SF mosaic under CC0 at 0.25 m per pixel. Check the pixels at the crossing and record any difference from conditions on the recording date. If the edges cannot be resolved, use a synthetic geometry fixture for round-trip tests and mark the real trace outstanding. [Gerardus city imagery example](https://github.com/banshee-data/gerardus/blob/c0bd3f94e5e0de0cdb6272c7a796f88e115d5c0a/docs/roads/SF-CITY-ROAD-LAYERS.md), [NOAA dataset and terms](https://www.fisheries.noaa.gov/inport/item/75476)

**Marina baseline.** In velocity.report `1fe381c8e`, the published part contains 6,011 frames and 64,527 track sample positions with finite XY. The current predicate includes 6,892 positions, across all track classes before scoring eligibility. An independent convex-polygon test using the exact four displayed vertices agreed on every sample. Preserve those decisions, both per-track minima (inside the box, and inside a counted lane within the box), and edge-inclusive behaviour. Include synthetic points exactly on an edge and just outside it. Keep full precision for metric geometry: the public display vector format rounds to 0.01 m. For legacy migration, lift each sensor-XY corner to the independent ground at that XY before applying the accepted pose. In particular, a level site-plane projection or an extra snap can move the box in a tilted sensor frame. Compare before adopting the migration.

## One placement in VV and the published survey

Store vertices in Gerardus site ENU metres. Pin the feature rows, reference bundle and recording's accepted placement together on export. The web scene already uses the inverse of the accepted sensor-to-site pose, then renders sensor coordinates as `(x, z, -y)`. VV uses the inverse pose for drawing reference geometry. The city branch composes the site and city transforms with datum and epoch information for geographic imagery. Reuse the exported matrices, row-major layout and source precision in the VV preview. [Marina placement](../../public_html/src/scenes/marina-broderick/assets/placement.json), [web geographic transform](../../public_html/src/js/scene-geography.js), [placement and datum notes](../ui/google-3d-scenery.md)

Add a **Published survey** view in VV with the recorded pose next to the current draft, site axes, independent ground, marks, track samples and the scoring outline. Show east/north/up, heading/pitch/roll, units, frame, vertical datum, epoch and revision. The operator can adjust and reset the physical pose with the existing alignment controls, compare it to the published version and explicitly accept against independent evidence. A changed pose invalidates the previous export comparison. An unplaced recording or a mismatched revision gets a visible explanation and cannot publish a georeferenced score.

Expose the visual adjustments separately in the same view. The web currently drapes a display copy of supported lane stations, adds 0.18 m clearance, and can move the Google scenery vertically in memory as tiles load. The approximate city NAVD88-to-ellipsoid correction is another, distinct datum step. Show the effective values, source and units. Offer preview overrides and reset for display clearance and scenery translation, plus an unadjusted comparison. A view-dependent fit may be unavailable until tiles load. If a per-site visual override is saved, scope it to the provider and recording placement, and load that same revision in the web preview. A reviewed independent datum or pose correction goes through a versioned placement. Provider display overrides affect only the renderer. Frozen geometry and scores must be byte-for-byte reproducible with scenery on or off. [Display fitting](../../public_html/src/js/scene-road-alignment.js), [scenery application](../../public_html/scenery/google-tiles.js)

Prove parity using a tilted fixture with asymmetric vertices and a sloping site such as Ashbury. Compare each VV, exporter and browser vertex in one frame, before and after serialisation, with a tolerance derived from the recorded quantisation (at most half a quantisation step per coordinate for rounding alone). Test metre/axis swaps, matrix direction, a changed placement and missing ground. Flag the painter's estimated or zero-height fallback before a mark can be approved for 3D use. Test distinct road decks where a single ground height is ambiguous. Separately report residuals against held-out independent controls, with counts and source uncertainty. Where controls are absent, absolute accuracy remains unknown.

## Work after the spike

| Increment                                   | Additional engineer-days | Deliverable                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------- | -----------------------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production scoring edits and migration      |                      2–4 | Versioned region and recording binding, parity check over all Marina samples and minima, explicit review of score changes, reproducible historical results. Clearing an active binding reports unavailable scoring until a replacement is approved.                                                                                                 |
| VV published preview and alignment controls |                      3–5 | Preview the exact export, adjust and reset each applicable transform, verify pitched and sloped scenes, exercise stale and missing data, and report independent residuals where available.                                                                                                                                                          |
| Optional internal browser tracing           |                      2–4 | Orthophoto and intensity views, vertex tools, same feature IDs and row checks across HTTP and gRPC. Restrict the writing origin to the operator UI. Verify browser-create → VV-edit → browser-reopen, including a conflicting edit. Pin the coordinate epoch or add explicit site-frame write support if the current HTTP conversion misses parity. |
| Optional Google 3D preview in VV            | 1–2 for feasibility only | Try embedding the existing consent-gated web renderer for visual comparison. Verify attribution, credential restrictions and disposal. Disable tracing, snapping, registration acceptance and scoring edits while Google content is shown. Size a native implementation separately if embedding fails.                                              |

The spike plus production scoring and VV export parity is **9–15 engineer-days**. The optional browser and Google investigations can be scheduled independently. Estimates exclude acquiring new survey control, fieldwork, city-wide tracing and legal clearance for an imagery licence. Google's published terms restrict digitising features from its imagery. The crosswalk spike needs no live Google account or API calls. [Map Tiles API policies](https://developers.google.com/maps/documentation/tile/policies), [Google Maps Platform terms](https://cloud.google.com/maps-platform/terms)

The [native approach review pilot](../lidar/operations/approach-review-pilot.md) consumes versioned approach geometry and records the outstanding Marina field checks.
