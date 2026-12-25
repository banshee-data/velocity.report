# City view

- **Status:** Design, partly built. The [placement files](#placement-files) are built (plan
  Item 1). In the visualiser, switching between the sites of `city/sites.json` ships (toolbar site
  picker), with no setup: the tiles come from the connected Gerardus server and the site index is
  bundled with the app (Settings ▸ Servers ▸ City view overrides either), and so does its city mode: the toolbar's City switch
  draws Gerardus's city tiles (`cityTiles.location`) with every site's marker and the street
  names, flies to the site chosen, and plays the sites around it from their published scenes,
  each on its own clock.
- **Plan:** [lidar-city-view-plan.md](../plans/lidar-city-view-plan.md) (the work and its order)
- **Companion:** Gerardus
  [CITY-VIEW-TILES](https://github.com/banshee-data/gerardus/blob/main/docs/plans/CITY-VIEW-TILES.md)
  (the city tiles)

A whole-city view, in the macOS visualiser and on the public scene site. It shows the street grid,
the buildings and every site with data. A reader zooms into an intersection to play its recording,
and moves to the next site with data while the city stays drawn around it.

## What it draws

- **City tiles:** the City's building footprints with their 2010 heights, the City's street
  centrelines and 3DEP ground. They are measured spatial data at each source's acquisition time,
  drawn as context for the traffic, at three levels of detail.
- **Street names:** the City's own names, as labels for finding your way around.
- **Sites:** one marker per site with data, with its recording date. A site is placed in the city
  only by an accepted Gerardus pose. A site without one is a marker labelled "not yet placed".
- **Playing sites:** sites in view play in place, simplified with distance. Each plays only inside
  its own coverage, on its own clock and date, coloured by class and never by track. Each
  intersection is recorded on its own. Vehicles are not followed from one intersection to the next.
- **Lanes to review (visualiser):** a list in city mode of each placed site's Gerardus lane
  proposals, with columns for site, high, medium and outstanding. Outstanding means neither
  adopted nor rejected, and the list is sorted by it, most first. High and medium count every
  proposal of that grade. The counts come from `ListLaneProposals`, one call at a time, read when
  city mode opens and kept for the session. A painter save or review at a site drops that site's
  count, and it is read again the next time city mode opens. Choosing a row switches to the site,
  places the sensor from its hint, and opens paint mode with Proposals on. A site that cannot be
  placed or painted stays in city mode, and the list says why. A site's marker shows its
  outstanding count when it is not zero. When Gerardus cannot be reached, or reports
  `supports_lane_fields` false, the list shows that reason instead of zeros. `city/sites.json`
  carries no counts: a proposal is a Gerardus row that changes under review.

None of it is a plan, survey or specification of a street, and a feature that is not drawn is not
asserted absent. See [Geometry priors: data purpose](../geometry-priors-data-purpose.md).

## Private intersection coverage

Open **SLAM route debug → Citywide coverage** at `/app/lidar/slam/city-coverage`.
Choose the local JSON produced by the
[Gerardus intersection exporter](https://github.com/banshee-data/gerardus/blob/1c99462bbe232b9119f32ead7ef02f3b6d30d8ac/docs/plans/ROUTE-BRIDGE.md#intersection-coverage-for-local-review).
It joins the [intersection audit](../lidar/operations/route-intersections-2026-12.md)
to the local street cache. The tab reads the file and draws its street lines without
uploading the data or requesting map tiles. Close the tab to discard the review.

- Select **Whole city** and **No audit visit** to see gaps in the supplied street cache.
  Only nodes with no visit anywhere in the file count as gaps. A named node can be a path
  or an alley. A gap says nothing about whether another survey covered it.
- Choose a source and **Fit visits** to inspect a corridor. The dashed links connect
  consecutive audit indices within that source. They do not establish the route taken.
  **Revisited nodes** includes returns on the same recording.
- Click a marker or search the visited list. Each marker shows the strongest visible check
  and the panel retains each visit separately. Compare held point shares, east and north
  shifts and yaw at 50 cm and 25 cm. The shares measure proximity to walls. Absolute
  accuracy, exposed wall area and offline localisation success remain unknown.
- Toggle **Include conditional visits** to test the proposed Union–Fillmore start. A kerb
  lead has two agreeing wall searches and beats four shifted kerb controls at both scales.
  Check these places independently before changing any site or building.

The December export joined 101 visits at 87 nodes across nine sources. Of these visits,
61 passed the paired wall check and 11 also beat the kerb shifts. Excluding the conditional
group leaves 83 visits at 74 nodes, 47 wall agreements and seven kerb leads. Pine and Gough
is a useful first comparison. Its three visits span all three levels of evidence.

### Plan the next passes

Choose **Plan next passes** after loading the review. Pick one of three extents per
street, or skip a street. The planner uses the full audit even if the inspection
view is filtered. Its default excludes the 18 conditional visits. Select a pass
to highlight it and inspect the contribution of each crossing. **Fit plan** restores
the overview. **Use shorter pass** offers the largest single reduction in survey
distance that preserves the same newly paired nodes with the current choices.

A node becomes paired when two distinct sources cover it. Two visits in one source
count once. Each proposed pass adds one hypothetical source at each named node.
The planner picks the largest number of new pairs, then repeats the calculation
with that pass included. Ties favour more existing kerb leads, then more wall
agreements and finally less distance. **Solo** gives the gain without earlier
passes. At a shared crossing the map shows the selected pass's contribution.
A first visit means there was no entry anywhere in this audit. A conditional-only
node already has an entry whose placement is in doubt.

For the [December audit](../lidar/operations/route-intersections-2026-12.md), the
default plan gives these opportunities if every crossing yields a usable observation.

| Corridor                              | Approximate length | New pairs alone | New pairs in order | First visits |
| ------------------------------------- | -----------------: | --------------: | -----------------: | -----------: |
| Gough between Broadway and Eddy       |            1.44 km |               9 |                  9 |            0 |
| Broadway between Steiner and Franklin |            1.03 km |               2 |                  3 |            0 |
| Lombard between Buchanan and Van Ness |            0.73 km |               2 |                  2 |            4 |

The Broadway–Gough crossing would gain its first counted source on Gough and its
second on Broadway. In total, 3 paired nodes could become 17. Of the 15 nodes added to
the 74 with a counted source, 11 had only conditional evidence and four had none.
Ending the Lombard survey at Laguna instead saves about 590 m and keeps the
14 new pairs, giving up all four first visits. Counting the conditional group
changes the full plan from 7 paired nodes to a possible 28.

The map connects named crossings in survey order. Each pair needs a cached street
line whose endpoints match within one metre in either order. Missing or ambiguous
crossings disable that extent. Lengths sum straight distances between nodes,
excluding transfers. Check access and direction separately. The audit can contain
several sources from a single recording. Confirm distinct acquisitions, wall
support and pose accuracy separately before relying on the map for localisation.

### Compare planned and actual passes

Choose **Planned vs actual** in the planner. The plan forecasts how many crossings
would gain a second source. You can also set minimum improvements for each pass in
centimetres and percentage points (pp). Leave these targets blank unless you have
a reason to choose them. Confirm the registration controls, wall mask and offline
test set before setting out.

1. **Save plan** downloads a local `velocity/pass-plan/v1` file. It records the audit
   digest, street tiles, conditional policy, ordered extents, crossing forecasts
   and optional targets. To resume, open the original audit, choose **Plan next
   passes → Planned vs actual → Restore plan** and select that file. A changed
   baseline or forecast requires a fresh plan.
2. **Open later audit** takes another Gerardus intersection coverage v1 file from
   the same street cache. Supply the new drives together, with or without the old
   ones. Give each capture a stable, distinct source ID. A renamed copy would look
   like a new drive. The original audit remains the baseline.
3. Match one new source to each surveyed street **in capture order**. The numbered
   cards retain the planned order. Expand a card to see missed crossings, wall
   agreements and kerb leads. Visits outside the extent, excluded conditional
   visits and repeated visits at the same crossing cannot inflate the count. An
   unmatched pass has no result. A matched pass can reach zero planned crossings.
4. Choose **Save evaluation template** after matching. Fill it from the independent
   tests described below and choose **Open evaluations**. Keep all review files
   local. Opening a replacement evaluation clears the previous measurements.
   If the file fails validation, correct it and reopen it with the same matches.
   Cancelling the file picker keeps the current results. Changing a match clears
   the evaluations. Returning to the planner clears
   the comparison. Reopen the files to repeat it.

To try the comparison with the [December audit](../lidar/operations/route-intersections-2026-12.md),
leave the default extents and conditional policy in place. Choose **Replay an
existing source**, select `broadway` and match it to Gough. The planner removes
that source before forecasting. The recorded drive reached eight of the 16 Gough
crossings between Broadway and Eddy. It added one of three possible new pairs and
six first visits. Three crossings had wall agreement. This replay checks the
counting method. It cannot establish a quality gain.

#### Evaluate successive maps

Keep the template's `velocity/pass-outcomes/v1` header and ordered passes. For
each pass, supply `before_map_sha256` and `after_map_sha256` as lower-case hex
digests of the actual map snapshots. The next pass starts with the previous
pass's after map. Change only the capture being evaluated. A different solver,
street reference or mask can change the answer on its own.

The three measures are independent. Keep any missing measure as JSON `null`.
The intersection audit alone supplies none of them.

- **Registration** uses `registration.held_out_source` and `registration.pairs`.
  Each pair has a unique `id` and horizontal errors `before_m` and `after_m` in
  metres against the same independent control. Use controls withheld from both
  fits. Report the nearest-rank 95th percentile on each map in centimetres.
  A reduction is an improvement. A fitted correction or residual cannot serve as
  independent truth.
- **Façade coverage** uses a fixed eligible surface. Set `facade.mask_sha256` to the
  digest of the common mask including face and cell identities, eligibility rules
  and grid origin. Set `cell_m` to 0.5, `height_datum` to `mapped-ground` and
  `edges_m` to `[-3, 0, 3, 6, 9, 12, 15]`. Supply eight `bands` from below −3 m
  through 15 m and above. Each holds `eligible_m2` and supported areas `before_m2`
  and `after_m2`. Divide summed supported area by summed eligible area. Never sum
  overlapping observations of one cell. A band with no eligible area has no rate.
  Two separate drive reports may describe different walls even at the same pitch.
- **Offline localisation** uses `offline.held_out_source`, a positive `radius_m`
  and the same `pairs` format as registration. Test independent queries offline
  against both maps with identical starting conditions and reference positions.
  A fix succeeds at or inside the radius. Record a failed fix as `null` in that
  error field. Keep every attempt in both denominators.

The tab checks identifiers, consecutive maps, shared cases and arithmetic. It
cannot verify survey independence, recompute map digests or run the tests. Keep
the source records for those checks. A percentage-point change compares two
shares directly. For example, 40% to 45% is a gain of five percentage points.

## Files it reads

Everything is static, and there are no city-view endpoints:

- the Gerardus city tiles: a `tileset.json` and one `.glb` per tile;
- `city/sites.json`: every site with data and its placement;
- each scene's `assets/placement.json`;
- for the visualiser's live and replay data, the existing velocity.report calls.

The plan gives the frames, the level-of-detail rules and the open questions.
The public survey viewer's [Google 3D scenery spike](google-3d-scenery.md) uses the same
recording placement to draw an optional external visual layer in sensor-local coordinates.

## Placement files

Two static files place the sites. Scene tooling writes the geographic placement and the
sensor-to-city matrices for the city view and visualiser. The experimental survey scenery
viewer reads the per-recording placement to bridge the city frame to an external ECEF tileset.

### Frames and matrices

| Frame  | Origin and axes                                                                                                    |
| ------ | ------------------------------------------------------------------------------------------------------------------ |
| sensor | The scene's own frame: origin at the sensor, Z up. Points, boxes, background and vectors are all in it.            |
| site   | Gerardus's site frame: east-north-up at the centre of the site's S2 L16 cell, NAD83(2011), NAVD88 0 at origin.     |
| city   | The frame of Gerardus's city tiles (`gerardus-city-tiles-1`): east-north-up at 37.76, −122.44, NAVD88 0 at origin. |

In the site and city frames, NAVD88 heights are taken as ellipsoidal at the origin, as Gerardus
does, so z falls away from NAVD88 height by the earth's curvature (about d²/2R, 2.9 m at 6 km).
The city tiles use the same z, so a scene placed by these matrices sits on the tiles' ground. The
tileset's root transform onto ECEF puts NAVD88 zero at about −32.2 m ellipsoidal; that offset only
places the city on the globe.

Every matrix is 4×4, **row-major**, in metres, with `p_out = M[0:3][0:3] · p_in + M[0:3][3]` and a
last row of `[0, 0, 0, 1]`. Rotation entries are rounded to 1e-12 and translations to 0.1 mm, all
computed in double precision. `sensor_to_city = site_to_city × sensor_to_site`. Keep the
translation in double precision and render camera-relative: a city translation is kilometres, and
Float32 resolves it only to about a millimetre.

`site_to_city` is computed in `tools/s2-archive/city_frame.py` from the site's L16 cell centre and
the city origin through ECEF on GRS80. It is a translation and a small rotation (the two frames'
meridians differ by up to a few hundredths of a degree across the city). Tests hold it to
Gerardus's tile origins and to one site's GeoJSON in the site frame and in WGS 84, each to the
millimetre.

### `assets/placement.json`, per scene

Written by `tools/s2-archive/publish-scenes.py` beside each scene's other assets, from the record
and check the scene's vectors were placed by. Served at `/surveys/<id>/assets/placement.json`.

| Key                         | Meaning                                                                                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`, `export`, `site` | `1`, `"placement"`, the scene id.                                                                                                                                                 |
| `state`                     | `placed`, or `not_placed` for a scene with no accepted pose checked against it.                                                                                                   |
| `reason`                    | `not_placed` only: why.                                                                                                                                                           |
| `record`                    | The Gerardus registration record: id, state, pose source, model and bundle ids, review time, sigmas, and the check.                                                               |
| `frames`                    | The sensor, site (with its L16 token and origin) and city frames.                                                                                                                 |
| `sensor_to_site`            | The accepted pose: `rotation_wxyz` (unit quaternion), `translation_m` and `matrix`.                                                                                               |
| `site_to_city`              | `matrix`.                                                                                                                                                                         |
| `sensor_to_city`            | `matrix`: the one a client draws the scene by.                                                                                                                                    |
| `heading_deg`               | Azimuth of the sensor's +Y axis, clockwise from true north, in [0, 360).                                                                                                          |
| `up_sensor`                 | True vertical in sensor axes, as in the vectors file.                                                                                                                             |
| `marker`                    | Where to draw the site's marker: `city_enu_m`, and `source` (`accepted_pose`, the sensor's own position, or `eye_read`, with `lat_deg`/`lon_deg`). `null` for an unlocated scene. |

A `not_placed` sidecar has no transforms. Its marker, where it has one, is read by eye from the
field map at neighbourhood precision. It shows where a site is, and a client draws no scene there.

### `city/sites.json`, the city site index

Written by `tools/s2-hilbert/generate-scene-map.mjs` (`make render-scene-data`) to
`public_html/src/city/sites.json` and served at `/city/sites.json`. CI regenerates it and fails on
any difference, as it does for `scenes.json`. Top level: `version`, `city_frame`, `matrix_layout`,
`site_count`, `placed_count` and `sites`. One entry per site with data, published or recorded:

| Key           | Meaning                                                                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `title` | The site's id and the intersection it is at.                                                                                                                                              |
| `published`   | Whether a scene is published.                                                                                                                                                             |
| `cells`       | `l10`, `l13`, `l16` S2 tokens, or `null` for an unlocated scene.                                                                                                                          |
| `scene`       | `page`, `assets` and `placement` paths, or `null` for a site with no published scene.                                                                                                     |
| `captures`    | The capture's path in the published dataset.                                                                                                                                              |
| `recorded_on` | Recording date in San Francisco, `YYYY-MM-DD`.                                                                                                                                            |
| `placement`   | `state`, `record_id`, `registration_state`, `heading_deg`, `sensor_to_city` and `marker`, copied from the sidecar. A recorded site with no scene is `not_placed` with an eye-read marker. |

Neither file holds a track, a speed, a person, an address or a building's name. Tests list every
key each may carry and fail on any other.
