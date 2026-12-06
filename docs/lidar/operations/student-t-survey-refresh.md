# Student-t refresh of the public surveys

Version `0.5.1-pre53` uses Student-t association on the shipped geometry. This report records
which captures produced the refreshed public trails and speed statistics, and what the export
checks establish.

- **Layers:** LiDAR tracking, recording and scene export, public survey viewer
- **Related:** [Student-t comparison](student-t-development-sites-2026-12.md), [previous scene refresh](scene-export-refresh-2026-11.md), [web scene export plan](../../plans/lidar-web-scene-export-plan.md)

## Tracker selection

The [labelled Marina comparison](student-t-development-sites-2026-12.md#marina-passage-score)
found 1 affected passage out of 41 for Student-t with the shipped geometry, against 6 for the
shipped association scorer. Adding containment produced the same passage score. In the
18-site development screen, both Student-t arms reduced overlapping pair-frames from 7,801 to
2,264. The shipped geometry arm changes fewer settings and is the new
[default tuning file](../../../config/tuning.defaults.json). The
[former default](../../../config/experiments/weekend-following-baseline.json) remains available
for reproducing the comparison.

## Replay and export

The replay set consists of one complete capture per indexed public S2 survey. The legacy
`soma1` page is outside the indexed set. The source was the published `sf-street-speeds`
corpus manifest, SHA-256 `48184240aefd692fe2d1359cb292342368f0d7065bee4ddbfd1ae20a5ca03de5`.
For each site, the bytes read from the original and the staged copy matched the manifest digest
before replay. The manifest supplied the full Franklin–McAllister source for this refresh.

The producer was built through `make build-radar-local` and reported `0.5.1-pre53`, Git SHA
`8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16`. The settled replay starts with the default tuning
file and selects the same file by name. The association parameters take effect when the server
starts. Both passes use the recorded UDP port 2369 at analysis speed. Each site has an
independent local database. The scene export uses stride 2 and the `cv_kf_v1/online` trail
estimator. Lane-field writes are disabled.

- Effective config fingerprint `0cf5a46d7b9f`
- Config file SHA-256 `4d1908656b71bb3ac37e8c6a98fd4b6c8e442f1ff80697c374540636bf0da6d6`
- Recording tuning fingerprint `sha256:74bd4288c9b820a47572d578a3836fb07259f01d9918d2467d01e7e1dfad8d2b`

The export updates track chunks and the timeline data, including each vehicle track's peak
speed. The Columbus–Broadway point clip is re-exported from the same recording so it shares
the track source digest and start time. The published placement, context geometry and existing
views carry forward. Reviewed lane scopes were checked against the new trail exports before
receiving the new recording fingerprint. These files describe observed or inferred geometry
at the time of capture. [Geometry data purpose and publication checklist](../../geometry-priors-data-purpose.md).

Source recordings stay on the directly attached LiDAR volume. Because that volume was full,
the run staged inputs and retained its new VRLOGs and receipts under
`velocity-pre53-survey-20261203` on a second directly attached drive. Each temporary packet
copy was removed after its recording was complete. Each export header records the source VRLOG
SHA-256. Raw captures, VRLOGs, databases and runtime logs stay outside Git.

## Playback and speed statistics

Playback frames count the exported time steps after stride 2. Track IDs are local to each
export. Vehicle peaks count the per-track entries in the timeline, based on the classification
and speed estimates in the replay. These are descriptive export totals.
The export P85 is in mph and uses the vehicle-speed summary population above 5 mph.

| Survey                | Playback frames |   Track IDs | Replay vehicle peaks | Export P85 (mph) |
| --------------------- | --------------: | ----------: | -------------------: | ---------------: |
| 1st-mission           |           6,008 |       7,070 |                  905 |            20.27 |
| 3rd-folsom            |           6,008 |       5,532 |                  786 |            26.57 |
| ashbury-downey        |           6,137 |       1,588 |                  120 |            26.40 |
| broadway-franklin     |           5,588 |       1,807 |                  631 |            22.48 |
| bush-powell           |           6,009 |       4,379 |                  498 |            24.32 |
| california-leon-baker |           6,261 |         958 |                  198 |            27.27 |
| columbus-broadway     |          10,165 |       9,380 |                1,385 |            23.76 |
| columbus-north-point  |           5,519 |       2,298 |                  313 |            21.34 |
| embarcadero-bay       |           4,776 |       3,362 |                  417 |            26.60 |
| embarcadero-broadway  |           6,048 |       5,515 |                  772 |            26.80 |
| embarcadero-bryant    |           6,813 |       9,847 |                1,231 |            28.99 |
| embarcadero-folsom    |           6,064 |       4,851 |                  741 |            28.79 |
| franklin-mcallister   |           6,065 |       4,818 |                  772 |            22.03 |
| fulton-divisadero     |           6,049 |       2,958 |                  529 |            25.21 |
| haight-divisadero     |           5,775 |       1,077 |                  135 |            22.50 |
| howard-6th            |           6,008 |       3,000 |                  552 |            23.96 |
| hyde-ofarrell         |           6,005 |       2,092 |                  319 |            21.85 |
| laguna-eddy           |           6,554 |       1,734 |                  246 |            23.02 |
| lombard-broderick     |           6,009 |       6,503 |                1,401 |            28.03 |
| lombard-laguna        |          11,638 |      11,704 |                1,737 |            31.41 |
| marina-broderick      |           6,011 |       1,939 |                  308 |            27.00 |
| marina-webster-beach  |           6,010 |       1,837 |                  187 |            29.57 |
| pierce-haight         |           6,507 |       1,573 |                  216 |            21.09 |
| van-ness-sacramento   |           6,343 |       6,300 |                  847 |            27.07 |
| **Total**             |     **154,370** | **102,122** |           **15,246** |                — |

## Reviewed lane windows

The playback control shows a reviewed lane only for the exact recording fingerprint and time
interval saved with the guide. A reprocessed capture has a new fingerprint. Before carrying a
window forward, the refresh compared the saved placement and every playback timestamp in that
window with the previous published export. It also checked direction-compatible vehicle
positions on the same centreline in both exports. The geometry, placement record and original
half-open time boundaries were kept.

The check counts moving observations within half the saved lane width, at least 1 m/s and
with velocity within 35° of the local lane direction. On motor-vehicle lanes it accepts
classified motor vehicles and boxes at least 2.5 m long and 1 m wide. The refreshed passage
requires at least five samples within 1 m of previous observations in the same direction and
within 20 ms, with net progress of at least 5 m or 30% of the guide length, whichever is less.
The previous export must also have at least five observations on one track that advances that
far. Reviewed windows passing those checks use the new recording digest in the overlay, via
`scene-vectors.py --lane-review`. The frozen review and original file provenance remain in the
previous published revision `12cb98cc35ac20198c218a67e1fcd5c8592a0e45`. This check measures
replay continuity for the saved guides.

All 81 windows on 73 lanes across 22 sites passed. The remaining vector content matched
the previous files exactly. The four Lombard–Laguna guides visible at 03:35 still pass the
playback contract.

## Verification

Every track chunk decoded, with 154,370 ordered playback frames and 3,034,757 track rows.
The check matched the declared chunk clocks and frame counts, required unique IDs within each
frame and finite geometry, and confirmed the build and tuning fingerprints. Recomputing the
15,246 per-vehicle peaks from the retained frames reproduced the published values. Each speed
histogram agreed with its underlying track-peak entries. The 301 Columbus–Broadway point
frames share the refreshed trail file's recording digest and start time.

The full and L3-only `make test-perf-all` checks passed on an Apple M1 Pro. The full
Student-t baseline measured 48.67 ms at p95 with zero of 832 frames over the 98 ms frame
budget across the median run. The hosted Linux performance comparison also passed.

The current survey exports verify replay and publication. The tracker decision uses the
labelled Marina passages and the unlabelled 18-site screen. Physical speed error and the
identity error rate across the full public corpus require independent references.
