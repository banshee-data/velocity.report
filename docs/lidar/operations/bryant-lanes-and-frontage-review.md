# Bryant lane proposals and the two frontage checks

The lane field for the full Embarcadero–Bryant recording loaded in VelocityVisualiser.
Three of the ten proposals overlap existing paths. The southbound cycle lane has repeated
long passages and an uncertain far end. The other six need better evidence of continuity.
Keep all ten open. The checks at Columbus–North Point and Lombard–Broderick
also leave both releases on hold. This review changed no registrations, marks or exports.

## Which field did the painter use?

In the Debug app built from [#1529](https://github.com/banshee-data/velocity.report/pull/1529)
at `2568f8ac67227d41d468ef09fc135a04a7fa769b`, open Runs, expand the recordings with
identical parameters and select the 22 min 42 s recording
`248883d2-d569-44f9-83f1-8ed74846f20d`. In Align, load the site and select accepted record
`gms:01M684AR57ZPDAHJKC6ZTABDS8`. In Paint streets, select **This recording**.

The app showed progress and disabled retry and send during the read. A single whole-run
request with `part=all&progress=1` returned HTTP 200 after 150.8 s. Both Centres and Extents
were available. The result at `k=5` had 1,456 tracks and 62,351 cells, comprising 52,081
vehicle, 3,439 cycle and 6,831 pedestrian cells. This verifies completion of a slow request.
The elapsed time is one observation under load.

Hydra used a local API at the same revision and an isolated offline Gerardus copy. The
bundle, scan, registration and pose matched the retained Arrow receipt. There was no site
aggregate in the copy. The earlier connected app showed a separate site aggregate with
1,312 tracks and 65,015 cells. Its ten medium proposals matched the historical list by
direction, counts and fit summaries. Their geometry below comes from that frozen list.
The provenance of the existing fit does not establish independent traffic for this check.
Read back the current Arrow model, rows and field IDs before deciding any proposal.

## What the recorded traffic supports

Use the [lane review criteria](../../plans/lidar-survey-lane-review-completion-plan.md#what-counts-as-fully-reviewed).
The check below compares existing proposals with observed movement. It does not fit lanes.
The stride-one export has 13,625 frames. It includes 69,207 observed car or bus samples
and 8,050 observed cyclist samples. Exclude 29,041 coasted motor samples and 5,662 coasted
cyclist samples. Require both reported speed and horizontal velocity magnitude of at least
2 m/s in the five original time windows. This leaves 50,088 samples before matching.

Transform centres and horizontal velocities to site east and north. Use the nearest eligible
segment of the matching lane type within half the proposed width and 45° of forward travel.
Clamp projection to the segment and exclude extensions beyond the first and last ends.
Discard samples matching multiple proposals. For each track ID within a window, break a
passage at a gap over 0.35 s or a backward jump over 2 m along the path. Count the ID once
if any passage finishes at least 80% of the proposed length ahead of its start.

The table uses unique proposal ID suffixes. The fit count and window separation come from
Gerardus. Samples count unambiguous matches at the published anchor. The final column counts
IDs with long passages in windows 1 to 5. Zero can mean fragmented evidence or short visible
travel. It cannot establish absence of a lane.

| Proposal | Direction | Fit tracks | Length (m) | Width (m) | Window separation (m) | Samples | Long passages by window |
| -------- | --------- | ---------: | ---------: | --------: | --------------------: | ------: | ----------------------- |
| `7F04H`  | S         |        153 |      145.4 |      2.95 |                  0.10 |  14,151 | 3 / 2 / 1 / 3 / 0       |
| `07H9V`  | S         |        140 |      121.1 |      2.98 |                  0.13 |  11,391 | 2 / 2 / 2 / 1 / 0       |
| `5090V`  | S cycle   |         17 |       88.2 |      1.35 |                  0.10 |   2,112 | 4 / 5 / 2 / 2 / 0       |
| `2VH01`  | N         |         15 |       79.0 |      2.82 |                  0.20 |     886 | 0 / 0 / 0 / 0 / 0       |
| `Z4WDV`  | N         |         15 |       69.4 |      2.81 |                  2.87 |     998 | 0 / 0 / 0 / 0 / 0       |
| `P6SA3`  | N         |         16 |       75.7 |      2.40 |                  0.56 |   1,620 | 0 / 0 / 0 / 0 / 0       |
| `AXE7F`  | N         |         35 |       70.7 |      2.71 |                  0.15 |   1,533 | 0 / 0 / 0 / 0 / 0       |
| `NV486`  | N         |         46 |       51.4 |      2.45 |                  0.16 |   1,725 | 4 / 2 / 1 / 0 / 0       |
| `94HSH`  | SW        |         14 |       23.7 |      2.40 |                  0.27 |     116 | 0 / 0 / 0 / 0 / 0       |
| `64WZ6`  | W         |         16 |       26.3 |      3.12 |                  0.88 |     133 | 0 / 0 / 0 / 0 / 0       |

The export clock is the part start plus each frame offset in microseconds. These half-open
bounds in Unix nanoseconds match the older stationary fields exactly. Their source VRLOG
differs. Using the same instants here transfers no approval to the new replay.

| Window |          Start (ns) |            End (ns) | Alternate placement record       |
| ------ | ------------------: | ------------------: | -------------------------------- |
| 1      | 1788471637854069330 | 1788471938315664000 | `gms:01M8WF8B6YRKXBHCTW303TG8Y0` |
| 2      | 1788471938415095000 | 1788472238602809000 | `gms:01M8WF8BB5VN3ZXG7YYZ5MMZ1G` |
| 3      | 1788472238637302000 | 1788472367597997000 | None qualified                   |
| 4      | 1788472588488718000 | 1788472818479163000 | `gms:01M8WF8BDMG5R7MSQZ36KS7J9H` |
| 5      | 1788472839438544000 | 1788473000171311301 | `gms:01M8WF8BFWARTVPT2TNMT9JB2T` |

Reprojecting traffic with the four [previously tested placements](survey-box-lifecycle-audit.md#capture-window-placement-at-three-priority-sites)
left all long-passage counts unchanged. Window 3 is descriptive only. The four alternates
share the export bundle and site frame. The baseline uses the exported matrix. The older
reference in the placement receipt names a different bundle and served only as a check
on the coordinate frame.

### Decisions by approach

- **Southbound traffic and the short northbound path.** Sample each proposal evenly at
  intervals of at most 1 m, including both ends. In plan view, 75% of `7F04H` lies within
  0.90 m of published path `QZNNX`, 80% of `07H9V` near `Q1DQA` and 100% of `NV486` near
  `J6D9A`. These one-way proximity checks flag potential duplicates. Compare both ends and
  retain the existing recording windows. For `NV486`, 42 of 53 stations are within a
  half-width of a mapped kerb or island. Inspect DataSF feature `7181` against the capture.
- **Southbound cycle lane.** At the alternate placements, `5090V` has 6, 6, 9 and 1 distinct
  IDs with at least one aligned sample in windows 1, 2, 4 and 5. Check the full native half
  fits for overlap and width. The reported 0.10 m separation alone cannot certify either.
  Check the far end against measured markings before deciding whether a shorter span holds.
- **Other northbound proposals.** Inspect the track breaks on `2VH01` and the 17 turning
  cells on `AXE7F` before joining any through movement. The 2.87 m separation on `Z4WDV`
  warrants a check for distinct streams. On `P6SA3`, 75 of 77 stations are within a
  half-width of a mapped boundary, with a minimum distance of 0.43 m near feature `7184`.
  Verify that edge on the ground. A mapped boundary can be out of date.
- **Bryant Street.** The short southwest and west proposals `94HSH` and `64WZ6` need a
  continuous turn or independent markings at both ends. Neither has a long passage here.

For the cycle lane, check the nine retained settled-background samples in windows 1, 2 and 4.
Use each window's alternate placement. Within the endpoint planes, compare each return with
the nearest centreline segment. Allow 0.20 m either side of each nominal edge at ±0.675 m
and 0.20 m vertically from the interpolated line height. Include all intensities. In the
first 5 m, each sample had returns on both sides. In the last 5 m the right edge had **zero**
returns across all nine samples. The left edge had one at 120 s, three at 165 s and four
at 172 s, all in window 1. Even these are only nearby returns. The samples cannot confirm
paint, both edges or the terminal station. Sparse coverage at range could explain the gap.

## Can a vehicle clear either frontage?

Reuse the [151 packet-verified assignments](survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages)
and the original footprint and height tests. Count each assigned member per observation
at least 0.50 m inside the footprint and within its exported height bounds. Exclude members
recurring within 0.20 m in 3D. For each remaining sensor-frame point `p`, take a settled
return `q` between 1 and 35 m farther away. Compare `p` with `q` scaled to the same range
as `p`. Count the member once if the 3D separation passes the stated tolerance in at least
two of three North Point samples (520, 780, 1,040 s) or three of four Lombard samples
(520, 680, 850, 1,020 s). Use the same quorum for recurrence. The last column repeats the
20 cm check with a minimum additional range of 2 m.

| Site and native ID | Deep members | Recurrent | Remaining | Near farther rays at 10 / 20 / 30 cm | At least 2 m farther |
| ------------------ | -----------: | --------: | --------: | -----------------------------------: | -------------------: |
| North Point `3`    |           40 |        40 |         0 |                            0 / 0 / 0 |                    0 |
| North Point `1py`  |          277 |         0 |       277 |                        48 / 81 / 186 |                   57 |
| North Point `4q`   |            5 |         0 |         5 |                            3 / 4 / 5 |                    4 |
| North Point `9i`   |          262 |         0 |       262 |                       79 / 144 / 230 |                  134 |
| North Point `fj`   |          134 |         0 |       134 |                        41 / 82 / 120 |                   82 |
| North Point `11k`  |          172 |         0 |       172 |                        30 / 78 / 141 |                   72 |
| Lombard `8`        |        2,211 |     2,025 |       186 |                            0 / 0 / 0 |                    0 |
| Lombard `f`        |           42 |        13 |        29 |                            6 / 6 / 6 |                    6 |
| Lombard `3`        |            0 |         0 |         0 |                            0 / 0 / 0 |                    0 |

At North Point, all 40 deep members of track `3` recur near the 2.775 s case. The eight
observations around the `1py` peak at 1,086.873 s have nearby sightlines reaching beyond
the assigned returns at the same DataSF footprint, `201006.0004753`. The count varies
sharply with tolerance. The farther endpoints can differ between windows. A nearby ray may
pass beside a wall. Check the actual low wall and garage jamb positions in dated evidence
and identify the transient cluster before inferring any clearance.

At 2525 Lombard, most of `8` recurs. None of the remaining 186 members has repeated farther
support even at 30 cm. Separate the stationary frontage from the moving cluster. At 2601,
six members of `f` have that support, leaving the canopy and column clearances unresolved.
At 2505, the estimated box for `3` overlapped but none of the 7,219 assigned members reached
the deep interior. Preserve both placements while these checks are open.

## Frozen inputs

The three stride-one exports use build `caa4b62dc2e64b50ee936a5b78a371aaca729594` and
header tuning hash `74bd4288c9b820a47572d578a3836fb07259f01d9918d2467d01e7e1dfad8d2b`.
The linked assignment review records the source configuration fingerprint and the two
frontage VRLOG hashes. Their placement records are `gms:01M678THXY2V5KK866E61J4353`
and `gms:01M65C8GPFW8M1PEW4F9M54TZY`, respectively. The frontage samples use 0.10 m voxels.

Bryant uses site `80858070d`, sensor `hesai-pandar40p` and Gerardus proposal build
`0.2.0+8ba93b3a3425`. The offline registration readback used `0.2.0+07ba6ee39561`.
The City and County of San Francisco's Curbs and Islands layer (`emxt-b6yg`, PDDL-1.0)
was last modified on 13 July 2016 in the bundle retrieved on 31 October 2026.

The following SHA-256 values identify the retained inputs. For each sample group hash the
complete JSON files concatenated in the stated time order, with no separators.

| Input                                                     | Digest                                                             |
| --------------------------------------------------------- | ------------------------------------------------------------------ |
| Bryant PCAPNG                                             | `03e10c86b718f068c8733559b1020b56a4e7ae1ec0361529f4fb19e75090fdf3` |
| Bryant VRLOG                                              | `3730da50fd91b1d0724c5f71745d1c5cb80e19c9444fbd29127a3114de053d35` |
| Earlier window source VRLOG                               | `532130b038e1c79f6829550ad2aea7d8ca1a89e6eb37b14e56cb272f95b23ba8` |
| Bryant bundle                                             | `5df028544b06cb0e5e27545cfb480eddf50a4a61040d7f3f9425472e02117e8d` |
| Proposal model after the `lanes:` prefix                  | `190c85e40c2d90bf72395e46a8bbdd7210086ca14caf08e7c146d38c9b759e0e` |
| Source field                                              | `2b3edd05e6d3af769dbc97c0a95bf54df32d6a5d5f16c3e096fd564aedc6db05` |
| Ten proposals, GeoJSON                                    | `ac2b2fe86416899cef1a3ffda58ff32ace285c357d610194d4872230b0888e2e` |
| Public vectors, gzip                                      | `66808926014c7c422f93d85d02c506aa1f2614b308a223d4f74bf307d53aca22` |
| Kerb and reference extract                                | `0bf985040fd0477b409c1c05b60395362ba72e3721942b5c73123eff1fb64fc5` |
| Bryant 0.06 m samples at 120, 420, 1,040 s                | `62d3af1236c543690f80dd89c89764ee98bbef99173ce48bc161f811a143c6d4` |
| Bryant 0.10 m samples at 165, 172, 442, 524, 576, 1,018 s | `a8a7df1a9da4ecd62bcf0d9cb082e998db3e9277b60dc772f70a82623ec41760` |
| North Point samples in time order                         | `e2a8fc72b17138d0e433094ef13f5b1f9d5d046618a53a8641d7d311a07c27c7` |
| Lombard samples in time order                             | `8cf90a9c5eab7870f9f0d0a47eeebf107df55ce82199cbb9ce4dcb05d3fef3c0` |
| Assigned members, first four cases                        | `e24bd94e7182070f84cf0d4b0a486ba934b72bd9a5a07de8a3009a019dcec2c5` |
| Assigned members, other North Point peaks                 | `11e056d80e201d2a4e4c2644f9348f19eda194b99f0102f578ee58095a0c1186` |
| Assigned members, Lombard `3`                             | `fda9e63409abf1584c286c0efe087ce3e21b05350c085965c209e4962a3240e6` |

## Live Arrow readback after maintenance

On 29 December 2026, Gerardus `0.2.0+8ba93b3a3425` returned the same site model IDs,
reference bundle IDs and accepted capture, record and state tuples as the 23 December UTC
receipt across all 29 sites. Twenty-seven sites have accepted scans. Broadway–Steiner and
Union–Webster still have none. This checks that the records survived maintenance. It
does not resolve the outstanding questions about physical placement.

At Bryant, North Point and Lombard–Broderick the accepted registration records, including
scan and pose, matched the original receipts. All 21 proposal IDs, row IDs and ordered
vertices agreed between the gRPC and site-frame GeoJSON responses to the latter's 0.1 mm
precision. Bryant's ten proposal rows also matched the frozen model, field, tags and all
351 coordinate components to within 0.051 mm. The replay check above reproduced the same
sample and passage counts using the live vertices.

### Native check and crossing export

On Hydra, reconnect the #1529 app to Arrow, stop the stale replay session and reopen the
22 min 42 s recording. The old window still named the run after its server had stopped.
With the original manual record selected, Street Painter showed three saved marks, ten
medium proposals and no high proposals. Stepping one frame advanced the replay timeline.
The first whole-run read took 68.9 s and the read after reopening took 69.5 s. Both completed
with HTTP 200. Switching sources distinguished the site's 1,312 tracks and 65,015 cells
from the recording's 1,456 tracks and 62,351 cells. A loading step had told the operator
the field was missing while the read was in flight.

Run the [crosswalk display check](survey-crosswalk-display.md) against the accepted scan
for each saved site. At `becac799f169937b6ae4413b731c0282595f8db3` the exporter returned
the same 22 crossing feature and revision pairs and 192 displayed stripes as the receipt.
The five standard overlays in the table matched their committed crossing arrays exactly.
For Marina, both paint arrays matched the published historical module exactly. The two
held sites still lack standard crossing arrays in the committed scene vectors.

| Survey               | Painted stripes by span | Comparison |
| -------------------- | ----------------------- | ---------- |
| Embarcadero–Bryant   | 4, 11, 6                | Standard   |
| Embarcadero–Broadway | 9, 12, 7                | Standard   |
| Embarcadero–Folsom   | 7, 9, 4, 9              | Standard   |
| Hyde–O’Farrell       | 9, 8, 9                 | Standard   |
| Lombard–Laguna       | 6, 14, 6, 14            | Standard   |
| Marina–Broderick     | 7, 12                   | Historical |
| Columbus–North Point | 13, 8                   | Held       |
| Lombard–Broderick    | 8                       | Held       |

Count the expanded pattern after omitted stations. The east North Point span leaves
station 2 blank on a nine-station grid. The earlier paint observations at other sites
can contain more fragments than the display pattern. Marina's pattern carries its own
historical capture transform. No change to a pose or paint row was needed.

### Independent halves of Bryant’s recording

Read the same run's two halves through the native API with the original 0.25 m cells,
`k=5`, capture reference, build and tuning fingerprint. The split was
`2026-09-03T21:51:59.012690315Z`. The first half contained 738 tracks and 40,776 cells,
the second 723 tracks and 36,335 cells. IDs can occur in both halves.

Use three disposable offline copies of the matched bundle and accepted scan. The full fit
receives all three parts. Each independent fit receives one half as its entire input, with
only the part selector changed to `all` in that copy. Preserve both original timestamps.
The local Gerardus build `0.2.0+07ba6ee39561` includes the junction approach change in
[Gerardus #249](https://github.com/banshee-data/gerardus/pull/249). This tests whether
the live proposals persist with the reviewed replay and fitter. The inputs and fitter
differ from the older Arrow result, so the comparison cannot attribute a change to either
alone. The fits yielded 11, 9 and 7 proposals respectively.

Compare each Arrow line with the best half fit on the same street segment, direction
and lane type. Sample both lines evenly at intervals of at most 0.25 m including both
ends. Score the smaller fraction within 0.20 m of the opposite line. Break ties on
absolute width difference. A dash means no candidate. The table reports the score as
a percentage followed by the absolute width difference in metres.

| Arrow proposal |   First half |  Second half |
| -------------- | -----------: | -----------: |
| `7F04H`        | 84.4% / 0.02 | 93.8% / 0.03 |
| `07H9V`        | 90.1% / 0.04 | 75.9% / 0.03 |
| `5090V`        | 91.0% / 0.00 |            — |
| `2VH01`        |  1.3% / 0.07 |  0.0% / 0.42 |
| `Z4WDV`        | 62.1% / 0.06 |  0.0% / 0.41 |
| `P6SA3`        | 86.8% / 0.00 | 22.4% / 0.00 |
| `AXE7F`        | 72.5% / 0.02 | 63.0% / 0.14 |
| `NV486`        | 82.3% / 0.01 | 75.5% / 0.02 |
| `94HSH`        |            — |            — |
| `64WZ6`        |            — |            — |

Only `7F04H` passes both 80% and 0.25 m tests in each half. The proposed line measures
145.44 m against 108.43 m for `QZNNX`. Their starts are 0.26 m apart and their far ends
37.00 m apart. At the exported pose, 2, 2, 1, 1 and 0 aligned IDs reach the last 5 m in
windows 1 to 5. Only window 2 has continuous passages from the first 5 m to the last
5 m, with two IDs. The next southbound proposal, `07H9V`, ends 25.00 m beyond `Q1DQA`.
Check these extensions in independent traffic before changing either reviewed end.

The southbound cycle proposal has 45 lateral profiles,
but no counterpart in the second half. Keep the existing paths and the ten decisions
unchanged. Sending this different field would change the evidence being reviewed.

The SHA-256 digests below cover the unmodified API responses before the isolated fits.

| Part        | Digest                                                             |
| ----------- | ------------------------------------------------------------------ |
| Whole       | `7435c017d3453fd0523c286c58d86fca33fe7bd917ae100c75dec92e5f614a6e` |
| First half  | `9e4eb02e314e5583c19ce2567e867ec5ef4075add130f2340c3d0f162cbbebc6` |
| Second half | `623efb7ca8a4b6932e0fc091a66f2268e857608401e83cd2b4c3bef59e2fb12d` |

### North Point and Lombard lane checks

Apply the same passage and public path proximity checks to the live proposals at the
two held sites. The stride-one replays and poses are the ones used in the frontage check.
North Point supplied 20,546 eligible moving samples across 11,037 frames and Lombard
80,341 across 12,018 frames. The last column gives the closest published path by share
of proposal stations within 0.90 m. The path suffixes identify geometry in the pinned
exports. Proximity alone grants no new playback windows.

| Survey      | Proposal | Direction | Matched samples | Long passages by window | Published path and share    |
| ----------- | -------- | --------- | --------------: | ----------------------- | --------------------------- |
| North Point | `67SF3`  | W         |           1,095 | 0 / 0 / 0 / 0           | `924TW` 76%                 |
| North Point | `X3TE5`  | E         |             886 | 0 / 2 / 2 / 2           | `BH807` 100%                |
| North Point | `T3DG1`  | W         |           1,262 | 8 / 1 / 6 / 1           | `6CGFV` 100%                |
| North Point | `PNJ8V`  | E         |             677 | 0 / 0 / 0 / 0           | `KAG6B` 100%                |
| Lombard     | `F0AVB`  | E         |          17,192 | 3 / 5 / 3 / 4           | `3P9V9` 100%                |
| Lombard     | `97FCP`  | E         |          10,591 | 2 / 10 / 5 / 4          | `7EYAT` 100%                |
| Lombard     | `X8N1X`  | W         |          10,175 | 2 / 5 / 6 / 3           | `7DHNM` 100%                |
| Lombard     | `DCTD5`  | W         |           6,208 | 1 / 2 / 2 / 4           | `5QX9V` 100%                |
| Lombard     | `C7RSA`  | W         |           5,348 | 3 / 0 / 0 / 0           | `6PAG0` and `RB7KA` 1% each |
| Lombard     | `EW356`  | W         |           3,400 | 4 / 1 / 1 / 0           | `6PAG0` 100%                |
| Lombard     | `WYZ0D`  | W         |           1,876 | 0 / 0 / 0 / 0           | `RB7KA` 84%                 |

All seven candidates with long passages in multiple windows follow existing geometry.
Lombard's `C7RSA` is the distinct lead. Just 0, 0, 1 and 0 aligned IDs reach its first
5 m in the four windows, against 24, 35, 25 and 32 in the last 5 m. Inspect the start
and test the 0.65 m separation between halves before inferring a through movement.
Do not extend `WYZ0D` across its 2.69 m
disagreement. The North Point proposals have no reported half separation. They cover
North Point Street and leave the southeast Columbus approach unresolved. A lane match
cannot explain away a building overlap.

The four half-open windows per site use the part's original UTC clock in Unix nanoseconds.

| Window |   North Point start |     North Point end |       Lombard start |         Lombard end |
| ------ | ------------------: | ------------------: | ------------------: | ------------------: |
| 1      | 1788375214547768330 | 1788375514921985000 | 1788367102219220330 | 1788367402526748000 |
| 2      | 1788375514992017000 | 1788375815521355000 | 1788367402591284000 | 1788367703127213000 |
| 3      | 1788375815560921000 | 1788376116021059000 | 1788367703163333000 | 1788368003426954000 |
| 4      | 1788376116061088000 | 1788376318220980331 | 1788368003491656000 | 1788368303926512331 |

| Frozen input           | Identifier                                                                |
| ---------------------- | ------------------------------------------------------------------------- |
| North Point lane model | `lanes:c6b050d89efb7f0f8021a6d08271348a39ab7e1a9d504fe0c1212086ec905648`  |
| North Point field      | `sha256:ef2762f5929cf13bb9e27fbcaaa9cd0e60979e42eadce70b81cf29e1ac3d2232` |
| Lombard lane model     | `lanes:101aff085d5cd0e407c05161d976fb5c5312981a0eead31b6a104b8f2f13d604`  |
| Lombard field          | `sha256:d962a17320949b6c47bf7bb84ea6e979697f49157451e63194b28cf8dd48e8ac` |

## Five recordings checked on 29 December 2026

**Union–Fillmore is the stronger location for the clip labelled Union–Webster.**
Keep the source label and leave the map placement open. The two Fillmore fits agree
within 7 mm in three dimensions. The later ground checks still miss by about 8 cm
beyond the 20 cm limit. At Broadway neither starting location gives a reliable fit.

I opened all five existing recordings in the #1534 VelocityVisualiser build on Hydra
using isolated run databases. The numerical checks cover 68,231 frames across the five
stride-one exports. The native inspection sampled the passages and the recording ends.
Arrow returned no accepted scan for either December recording. The other three
placements, crossing rows and 21 proposal revisions matched the earlier readback.
No proposal, registration, clip label or published asset changed.

### Which junction fits the December recordings?

Use the [original clips, clocks and settled and held-out scan hashes](survey-crosswalk-inventory.md#frozen-inputs-for-the-street-tree-comparison).
The second input per clip retained points common to the 90 s and 190 s scans within
0.20 m, as in the [first registration batch](survey-crosswalk-inventory.md#first-registration-batch).
Keep the original clip ID and sensor `hesai-pandar40p`. Run Gerardus
`0.2.0+07ba6ee39561` offline against the matching Arrow bundles with the default
30 m search, 20 seeds, 5 m and 30° perturbations, 1 m correspondence and seed 1.
Use the leading hypothesis returned by registration. Call `EvaluatePose` without
refinement on each later scan. Neither traffic nor paint entered the fit. These
windows are separate observations against the same aerial reference.

Numbers in each pair give ground p95 and façade p75 in metres. A dash means too
little façade support to score it. Only the persistent Fillmore fit on Union passed
all six registration tests. At both Union starts the two fits use the same site frame.

| Start             | Input      | Fit           | Separation | Seed agreement | 480 s         | 960 s         |
| ----------------- | ---------- | ------------- | ---------: | -------------: | ------------- | ------------- |
| Union–Fillmore    | Settled    | 0.112 / 0.124 |      1.244 |           1.00 | 0.278 / 0.142 | 0.289 / 0.158 |
| Union–Fillmore    | Persistent | 0.096 / 0.135 |      1.348 |           0.95 | 0.282 / 0.122 | 0.286 / 0.151 |
| Union–Webster     | Settled    | 0.201 / 0.412 |      1.099 |           0.90 | 0.295 / 0.423 | 0.242 / 0.424 |
| Union–Webster     | Persistent | 0.249 / 0.588 |      1.002 |           0.00 | 0.270 / 0.561 | 0.299 / 0.573 |
| Broadway–Steiner  | Settled    | 0.168 / —     |      1.004 |           0.00 | 0.306 / —     | 0.299 / —     |
| Broadway–Steiner  | Persistent | 0.235 / —     |      1.012 |           0.80 | 0.269 / —     | 0.284 / —     |
| Broadway–Fillmore | Settled    | 0.212 / —     |      1.053 |           0.10 | 0.274 / 0.655 | 0.275 / 0.622 |
| Broadway–Fillmore | Persistent | 0.218 / 0.749 |      1.006 |           0.10 | 0.285 / 0.687 | 0.285 / 0.757 |

The second-ranked persistent Union–Fillmore solution had façade errors of 0.484
and 0.543 m on the same scans. A separate check on the mapped kerbs found little
to distinguish the correct edge. Sample the line every metre, at least a metre
from either end and 4–45 m from the sensor. On either side use the region
0.10–0.42 m from the line, within 0.45 m along it. Subtract the bilinear terrain
height and keep points within 0.35 m. Require three returns per side in each scan
and a step of 0.06–0.22 m between the two medians with the same sign both times.
Only one of 17 testable stations out of 167 passed at the persistent Fillmore
placement. Shifting the lines 1 m to either side produced five and zero hits.
Steiner had just two testable stations out of 89 and neither passed.
This cannot identify even two independent edges.

### What happens before the recording ends?

On the PCAP arrival clock, compare 0.1 s sweeps using the same laser and nearest
azimuth within 0.13° of the 480 s sweep. Keep ranges of 3–65 m with less than
0.12 m spread across 190, 480 and 960 s. Compare each surviving beam against
its median across the three sweeps. At both sites the median absolute change was
8 mm at 330 and 1,100 s. Of 43,504 stable Union beams, 38,760 still had readings
at 1,660.708 s and the median change was 0.708 m. At Broadway the corresponding
figures were 57,752 of 61,157 and 1.264 m at 1,494.809 s. This is consistent
with sensor movement. It establishes neither a precise cut time nor a displacement.

Keep the entire playback. At the persistent Fillmore and Steiner poses, transform
all eight corners of each exported car or bus box using box centre, heading and
dimensions. Intersect the plan hull with DataSF `ynuv-fyni` polygons inset by
0.50 m, requiring overlap with the range from the lowest vertex to the highest
plus building height. Count each sample once. Screen the track centre separately
against exterior rings at 0.025 m spacing, using 0.501 m to limit rounding effects.
These are flags against mapped extents. They do not prove that a vehicle crossed
a wall. Times below use seconds from the first replay rotation.

| Placement        | Observed boxes flagged | Observed centres flagged | Coasted boxes flagged | Observed boxes flagged before the last 10 s |
| ---------------- | ---------------------: | -----------------------: | --------------------: | ------------------------------------------: |
| Union–Fillmore   |            37 / 23,381 |                        2 |             5 / 4,929 |                                          30 |
| Broadway–Steiner |        17,055 / 37,131 |                    9,118 |        3,125 / 11,205 |                                      16,839 |

At Union the two centre flags belong to `2gy` near the end, reaching 1.20 m
inside at 1,660.407 s. The earlier box flags belong to `z3` at 638.400–638.800 s
and `1gh` at 998.199–1,000.599 s. Their boxes reached about 2.92 m into
`201006.0012199` and 1.87 m into `201006.0053963` respectively. The latter bus
box was 9.40 m wide at its worst overlap. The other seven observed flags split
between `2gy` (4), `2h7` (2) and `2id` (1). At Broadway, 333 observed IDs
triggered the box check. The centre of `rm` reached 6.67 m inside at 744.8 s.
Trimming the moving tail would leave a substantial conflict.

### Do the Union boxes contain returns inside the footprint?

I matched the 37 flagged observations in 35 rotations to the filter record by
rotation time and all four rounded position and velocity components within
0.0051 of the exported values. Each match was unique and each short ID mapped
to a single tracker UUID. Using the [same packet check](survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages)
on the original build and recorded configuration recovered 202,197 foreground
return identities from 3,082 packets. All 37 assigned clusters reproduced with
unique centroid matches within 0.001 m. All 106 stored unassociated clusters
in those rotations agreed on count, centroid and extent. The largest difference
between packet and recorded coordinates was under 0.008 mm. The retained test
source has SHA-256 `146245a31a18c7ea8e04799ce12e9edf8fcb7a0a2ea97c434e477f2d7a552e50`.

Using the persistent Fillmore pose, test assigned members individually against
the same inset and height bounds. Counts include each member per observation.
Depth is the largest distance inside the mapped outline among those members.

| ID    | Observations | Assigned members | At least 0.50 m inside | Maximum depth (m) |
| ----- | -----------: | ---------------: | ---------------------: | ----------------: |
| `z3`  |            5 |              720 |                     61 |              1.02 |
| `1gh` |           25 |           44,666 |                      0 |                 — |
| `2gy` |            4 |              570 |                    126 |              2.24 |
| `2h7` |            2 |               39 |                      0 |                 — |
| `2id` |            1 |              206 |                      2 |              0.60 |

The bus conflict is confined to its inferred box at this threshold. Four of
the five `z3` observations had deep returns. Only three of those 61 members
had any return within 0.20 m in the settled scan or either later scan. For
all other 58, both later scans had a sightline within 0.10 m at that range
continuing at least 1 m farther, using the [ray comparison](#can-a-vehicle-clear-either-frontage).
This suggests open space at low level. Check the frontage at parcel `SF0540018`
before treating the footprint as a solid wall. A nearby ray can miss a narrow
obstruction. The final three IDs coincide with changing ranges and cannot
validate a stationary placement.

### Which paths need a longer view?

At Bryant the full recording returned 1,456 tracks and 62,351 cells in 86.824 s
using `part=all&progress=1`. Street Painter showed three marks and ten medium
proposals. I inspected the two leading southbound paths at 7:01 and 8:53 and
the cycle path at 6:37. The site aggregate stayed separate.

Keep the [same passage rules](#what-the-recorded-traffic-supports). For an exit
count, require one continuous section of one ID starting at or before the last
37 m on `7F04H`, or 25 m on the others, and ending within the final 5 m.
Count the ID once per window. The last column counts sections by distinct ID
that also start in the first 5 m and cover at least 80% of the line.

| Proposal             | Exit counts by window | Both ends by window |
| -------------------- | --------------------- | ------------------- |
| Bryant `7F04H`       | 1 / 2 / 0 / 1 / 0     | 0 / 2 / 0 / 0 / 0   |
| Bryant `07H9V`       | 0 / 1 / 1 / 1 / 0     | 0 / 1 / 1 / 1 / 0   |
| Bryant cycle `5090V` | 0 / 4 / 1 / 1 / 0     | 0 / 4 / 1 / 0 / 0   |
| Lombard `C7RSA`      | 0 / 0 / 0 / 0         | 0 / 0 / 0 / 0       |

The 37 m extension is the strongest lead. At roughly 1 m spacing, the last 38
stations were at least 3.99 m from a mapped kerb. The four exit passages began
at 151.27, 407.46, 500.15 and 950.63 s. Only the middle two reach both ends.
Check the endpoint against independent traffic before extending `QZNNX`.
The second half of `07H9V` missed the overlap test. The cycle proposal still
lacks a second-half counterpart and the far right edge remains unseen.
Window 3 has no qualified alternate placement. All ten proposals stay open.

### Does the clip contain an independent position?

**Keep Union–Webster as the capture name and investigate Union–Fillmore.**
The [linked drive](#does-the-december-drive-locate-both-recordings) and
[grades](#which-junctions-fit-the-city-grades) favour Fillmore. Neither
December extract has a separate positioning stream. The coordinates
beside a clip record the location saved for the clip. They cannot settle
a dispute about that location.

On 30 December 2026 I compared both extracts with their sidecars and
the saved capture digests. Each file contained one pcapng section header,
one interface description and the enhanced packet blocks counted below.
I walked the blocks in order to end of file, checking alignment and both
length fields. Every packet had 1,308 captured and original bytes, with
the Pandar block marker `ff ee` at byte offset 42 in the captured frame.
The packet counts and file sizes matched both sidecars. This check covers
the two extracts only. Separate setup notes or a survey of the mount could
still fix the location.

| Recording | Clip ID                                |   Packets | Coordinates in sidecar |
| --------- | -------------------------------------- | --------: | ---------------------- |
| Union     | `4c457c8d-6982-44b8-851c-f01f3bc019f1` | 2,989,591 | 37.79724, −122.43400   |
| Broadway  | `0968289a-a5ce-44c3-917a-bc24486f5998` | 2,690,964 | 37.79414, −122.43646   |

Both sidecars report `0.5.1-pre53`. In
[`extractSidecar`](https://github.com/banshee-data/velocity.report/blob/efed25f5cf9f9457b239af0c5b88623b1524c517/internal/lidar/server/clip_extract_api.go#L252-L289),
the latitude and longitude come from `ClipLocation`. The label comes from
the site or clip description. This code agrees at `8443b7f80a` and
`efed25f5cf9f9457b239af0c5b88623b1524c517`. The sidecars identify the
version only. They do not establish how the operator obtained those coordinates.

| SHA-256 | Union                                                              | Broadway                                                           |
| ------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Extract | `adc5ccab04e97786700cb516cb8055ab9a5f06e03c9991a2a98158caca3199ea` | `348432b8b3022270a657385103fc07ee585d1b61c36e19c20aa9036e0d861f90` |
| Sidecar | `7f39b40383598f7b7369a5c1b3065391d733e39b3a1f934aa747141200731a4b` | `d741d1cae55387014f6dcb56afbec7ba2f335cf65a64ec0bdf4fc87f1fd2ff32` |

### Which marks reached the public surveys?

I checked Arrow again on 30 December. The five site models, street-use
rows and lane proposals matched the [native review](#reopening-the-five-runs-on-30-december).
Union and Broadway still had no registered scan. Both public survey manifests
returned HTTP 404. At the other three sites, the live manifest, placement,
first part header and compressed vectors matched the files at `efed25f5cf`.
Each placement used the Arrow registration and bundle.

I ran `scene-vectors.py --crosswalks-only` with the matching scan for each
site. The full crossing arrays, including feature and row IDs, corners and
paint, matched Bryant's public vectors and the two held previews. Each
preview used the digest of the corresponding live vector content.

| Site                 | Saved stripes by span | Public spans | Public lanes with windows / total | Open proposals |
| -------------------- | --------------------- | -----------: | --------------------------------: | -------------: |
| Embarcadero–Bryant   | 4, 11, 6              |            3 |                             3 / 3 |             10 |
| Columbus–North Point | 13, 8                 |            0 |                             1 / 7 |              4 |
| Lombard–Broderick    | 8                     |            0 |                             5 / 6 |              7 |

Keep the existing lane windows. Replacing street use wholesale would remove
the public paths. Resolve the [Bryant ends](#which-paths-need-a-longer-view),
[Columbus frontage](#what-does-the-drive-past-north-point-show) and
[Lombard walls and canopy](#do-gerardus-wall-insets-explain-the-hits)
separately. Matching a preview only checks the transfer of saved geometry.

### Which of the six crossings can a viewer see?

**All 21 published stripes at Bryant were visible.** At the other two sites
the saved rows are intact, but the scenery hid parts of the local previews.
Keep both releases on hold. Check the underlying returns before moving
any measured stripe.

On 31 December 2026 I compared Arrow-worker’s `GetSiteModel`, `ListStreetUse`
and `ListLaneProposals` responses for the five sites with the
[30 December VV review](#reopening-the-five-runs-on-30-december). All 15
responses matched as parsed JSON. For each of the three accepted scans I
compared a fresh `scene-vectors.py --crosswalks-only` export with the
public array at Bryant or the [local receipt](survey-crosswalk-inventory.md#can-we-compare-new-paint-without-replacing-lanes)
at North Point and Lombard. All six arrays of painted strokes matched,
along with their feature and row IDs. The three live placements and
compressed vector files matched `943a12a2a3edb0ed10ced2d6a248d9017e57befd`.
The other two sites had no registered scan or street markings. Both
public manifest requests returned HTTP 404.

I used [the updated viewer](https://github.com/banshee-data/velocity.report/pull/1606)
with GEOID18 and Google imagery. The links open the published recordings.
Use **Preview local paint** for the two unpublished comparisons. For each
span select **Overhead** (90°) and **Oblique** (42°) with **Show paint
through scenery** off. The control counts describe road matches across the scene.
Check visibility at each stripe separately.

| Site and playback time                                                                                                                                                                   | Span               | Distance | Controls | Result                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------: | -------: | -------------------------------------------------------------------------------------------------------------------------------------- |
| [Bryant at 533 s](https://velocity.report/surveys/embarcadero-bryant/?debug=true&replay-source=published&replay-paused=1&replay-time=533&scenery-height=geoid18#evidence)                | Northwest bay side |   12.0 m |    14/21 | Four bars visible in both views.                                                                                                       |
| Bryant                                                                                                                                                                                   | West               |   24.8 m |    14/21 | Eleven visible, with a turning vehicle over the crossing.                                                                              |
| Bryant                                                                                                                                                                                   | Southeast bay side |   15.1 m |    14/21 | Six visible in both views.                                                                                                             |
| [North Point at 402.374 s](https://velocity.report/surveys/columbus-north-point/?debug=true&replay-source=published&replay-paused=1&replay-time=402.374&scenery-height=geoid18#evidence) | Northwest          |   33.8 m |    48/49 | Scenery cut across several bars overhead, including after returning from 42°. Showing the paint through scenery revealed all thirteen. |
| North Point                                                                                                                                                                              | East               |   32.2 m |    48/49 | Eight bars, with the gap after the first pair in both views. Some ends were partly hidden.                                             |
| [Lombard at 548.608 s](https://velocity.report/surveys/lombard-broderick/?debug=true&replay-source=published&replay-paused=1&replay-time=548.608&scenery-height=geoid18#evidence)        | North              |   17.4 m |    42/42 | Eight visible overhead. Scenery clipped central bars at 42°. Showing the paint through scenery restored their ends.                    |

I restored normal depth testing after each diagnostic. These are in-session
visual checks. No coordinates came from the imagery. Even 42 of 42 road
matches at Lombard did not prevent clipping. The [road tilt test](survey-crosswalk-inventory.md#does-a-tilt-explain-the-low-southern-crossing)
also failed the whole-scan check. Measure road heights on both sides of
Lombard alongside the wall and canopy checks below.

### Can the Union Street records settle the block?

The [Public Works Commission packet, page 2](https://sfpublicworks.org/sites/default/files/Commissions/September%2024%2C%202026/Item%205c_PWC%20Union%20Street%20Pave%20award%202026-9-24%20v922b.pdf#page=2)
for project `0000009168` lists the three Union blocks between Buchanan and
Steiner. That includes both candidates. The packet has no measured corner
controls to compare with the scanner. The [bid document portal](https://bsm.sfdpw.org/ContractAdmin/Login.aspx)
requires sign-in. Look for existing-condition surveys of the two junctions,
with survey dates and a height datum. A proposed kerb ramp cannot establish
the kerb line on the recording date. The [drive comparison](#does-the-december-drive-locate-both-recordings)
still favours Fillmore. Preserve the recording name until the corner is fixed.

### What would settle the five sites?

| Site                   | Work with existing evidence                                                                                                                                                                                              | Field check if no dated survey resolves it                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Union, likely Fillmore | Compare the ground-level frontage at `SF0540018` and survey notes with the Fillmore fit. Investigate the [two high groups](#independent-checks-on-the-five-recordings) beyond 25 m.                                      | Locate identifiable kerb returns and façade corners on both street axes, with a separate height check and the sensor side recorded. Verify the crossing endpoints on the confirmed block. |
| Broadway–Steiner       | Check the setup notes against the [vertical surfaces](#do-repeated-vertical-surfaces-distinguish-the-december-sites). Keep the end movement separate.                                                                    | Measure the uphill and downhill kerbs and two non-parallel frontages, with elevations and a clear view of the paint.                                                                      |
| Columbus–North Point   | In the [assigned returns](#can-a-vehicle-clear-either-frontage), the first-to-last median moved 0.019 m for `3` and 0.101 m for `1py`. Check the [sightlines](#where-do-the-sightlines-meet-the-frontage) from the side. | Check the central panels, curved return, garage jambs and kerb cut at 1255–1275 Columbus. Cover the southeast approach outside the four North Point proposals.                            |
| Lombard–Broderick      | The same shifts were 1.319 m for `8` and 0.180 m for `f`. Identify the [persistent surface](#which-surfaces-return) at 2525. Keep the box-only `3` at 2505 as a control.                                                 | Check the wall at 2525 and the canopy, posts and clearance at 2601. Observe the westbound entry to `C7RSA` and the split at `WYZ0D`.                                                      |
| Embarcadero–Bryant     | Look for an independent view of the four passages. The short run repeats the same start. Keep the three saved crossing spans.                                                                                            | Measure the two southbound lane ends and the cycle stripe end, northbound islands near 7181 and 7184, and the inland crossing ends. Include the short Bryant turns.                       |

The frontage shifts use the Euclidean distance between the first and last
coordinate-wise medians of all assigned members in each cited sequence.
Changes in visible surfaces alone can move those medians.

### What reached the browser?

On 29 December the compressed vector bytes served by velocity.report matched
the three files at `5b403a39876daf8540a96323ef951a3f49f1d915`. I compared
the public assets with local previews in the browser using that viewer code
and the existing survey page template. I checked the Arrow model, bundle and
registration against each full-rate placement and each crossing feature and
revision against the fresh street-use response. I then repeated the preview
with only the crossing array replaced in the public vectors. All other decoded
fields, including the original lane windows, stayed identical. The full-rate
diagnostic exports alone lack the public travel lanes.

| Site        | Playback time (s) | Public lane paths | Public stripes | Arrow preview stripes |
| ----------- | ----------------: | ----------------: | -------------- | --------------------- |
| Bryant      |               533 |                 3 | 4 + 11 + 6     | 4 + 11 + 6            |
| North Point |         1,086.873 |                 7 | None           | 13 + 8                |
| Lombard     |             0.608 |                 6 | None           | 8                     |

Both held overlays rendered alongside the public lanes. Retain the frontage
holds. Neither December recording has an accepted map export to compare.

### Frozen December inputs and poses

The Union starts in latitude and longitude were (37.797088921224535, −122.4354896821176)
at Fillmore and (37.79729799782302, −122.43384665644308) at Webster. Broadway used
(37.794057589298994, −122.43656718105582) at Steiner and
(37.79426593679175, −122.43491935986295) at Fillmore. The retained site extracts
use the following SHA-256 values.

| Input                | Union, `808580dab`                                                 | Broadway, `808580cf9`                                              |
| -------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Arrow bundle         | `55f32831e8666deacca7baa3dd03a06c4b61f6c54e360f99eb551108adb05876` | `a67c568f59b2c07b8214d9601773417e9dc6a641eae32adc14bde55915b8e6cf` |
| Persistent ASCII XYZ | `3c685feda0561248a824e23896db67e4c755b3073a0da0c7c67416411d204588` | `bcf16ca37fac3e2f3732616afb5f281b9f0c426a5d1cbe6cf222b157a8a01054` |
| Building controls    | `aa02d46dba0b94f393c17d850b07081bf791b541aa797cf1f6b6deb5c2e7cebb` | `da99c79e0d0a6505f9a1bf62d04e3200e87d8432afe6f08053725114df6d9588` |
| Kerb controls        | `72da30210c6b8236f031e9e0693c0c0ada1389680599cdcc31944e9fe8babb3b` | `4bd20aa3a67a420d9eaf0ba5da725a942a296586e8851b7e0419c41e7c766834` |

Each transform takes sensor XYZ metres to local site east, north and up in metres.
The hashes cover the selected `GetRegistration` hypothesis's complete `pose` object
in gRPC JSON, serialised with Python `json.dumps`, sorted keys and compact separators
(`,` and `:`), UTF-8 without a trailing newline. These are offline hypotheses.

| Start             | Input      | Hypothesis | Pose SHA-256                                                       |
| ----------------- | ---------- | ---------- | ------------------------------------------------------------------ |
| Union–Fillmore    | Settled    | h1         | `f3afbd06e6be257a3a3df4eae4d5a837eafe591a4f9ebf99028b53a282944ba2` |
| Union–Fillmore    | Persistent | h1         | `cae6f56564c0cc53f6e13e6cb4faa4cd4ef03a967de4b5787bedab745bf8f982` |
| Union–Webster     | Settled    | h4         | `1d3945fe5a55cba5c122aa364c7c6346dae4fc9c6b8148e7110b43bbf68b666e` |
| Union–Webster     | Persistent | h6         | `af4d70d5388c363dd845bf2071f3ee0ccb493fcadecf4291b454ec8c3a3574ee` |
| Broadway–Steiner  | Settled    | h5         | `8ea55713f746dab483fdf2343de45cec69ac17fdf0f6eb7e2a9dd44c728aca21` |
| Broadway–Steiner  | Persistent | h1         | `31e42debe0971e2356287e7f9a97a671dbe90a0e4aef8baf707629713952360d` |
| Broadway–Fillmore | Settled    | h4         | `bee751a5a5bfdf97ecfc973c8c94c45b83dd8fe4eb5be765672500af703b9be1` |
| Broadway–Fillmore | Persistent | h2         | `1ce3f862358d9aad5fdd38cf6ec2c1eab11826cbe3b96eb3d995540bc1f5e62e` |

## Independent checks on the five recordings

On 29 December 2026 Pacific time, **Fillmore remained the better explanation of the
Union recording**. Its two fits agreed with the local terrain in 641 of 652 repeated
patches. The better Webster fit reached 575. Keep the original capture label. Neither
the road edges nor the open space at the corner have a sufficiently precise independent
location to move the survey on Arrow.

### Where does the ground disagree?

Compare the [eight frozen transforms](#frozen-december-inputs-and-poses) on the same
points within each recording. Pick the patches in sensor coordinates before looking
at either map. In the 480 and 960 s scans, keep the lowest return in each 0.6 m
square on a grid anchored at the sensor, between 5 and 55 m horizontal range. Pair
mutual nearest neighbours within 0.20 m in 3D and use their midpoints. This yields
3,147 pairs on Union and 5,666 on Broadway.

For a continuous patch, require at least seven midpoints within 1.6 m horizontally,
including the centre. Regress relative height on local X and Y offsets in metres and
a constant. Require a smallest design singular value of at least 0.8, slope magnitude
at most 0.25 and root mean square error at most 0.04 m. Transform each surviving
centre to site coordinates and subtract the bilinear height from the 1 m terrain
grid. Report absolute errors. Keep elevated flat surfaces in the count.

| Candidate         | Input      | Within 0.20 m | Median (m) | p95 (m) |
| ----------------- | ---------- | ------------: | ---------: | ------: |
| Union–Fillmore    | Persistent |     641 / 652 |      0.039 |   0.084 |
| Union–Fillmore    | Settled    |     641 / 652 |      0.035 |   0.081 |
| Union–Webster     | Persistent |     319 / 652 |      0.211 |   2.018 |
| Union–Webster     | Settled    |     575 / 652 |      0.053 |   0.331 |
| Broadway–Steiner  | Persistent |   703 / 2,201 |      0.398 |   1.642 |
| Broadway–Steiner  | Settled    |   569 / 2,201 |      0.792 |   2.767 |
| Broadway–Fillmore | Persistent |   404 / 2,201 |      1.567 |   3.969 |
| Broadway–Fillmore | Settled    |   402 / 2,201 |      1.457 |   3.783 |

At the persistent Fillmore pose on Union, all 271 centres below 15 m and all 286
from 15 to 25 m passed. Of 95 farther out, 84 passed. The other eleven form two
groups 5.70–5.84 m above the terrain. All 194 centres on grades below 5% passed,
as did 447 of 458 on steeper ground. Grade uses central differences at ±1 m on
the two site axes. The patches overlap and sample only the continuous part of
the scene. This comparison cannot replace Gerardus's separate 3DEP test, which
still measured 0.282 and 0.286 m ground p95 on those two scans. The
[independent kerb test](#which-junction-fits-the-december-recordings) and the
low frontage at parcel `SF0540018` remain open.

### Which returns appear again?

The [earlier comparison](#can-a-vehicle-clear-either-frontage) asked whether assigned
returns at least 0.50 m inside a mapped building recurred in other settled windows.
Now split those same members at the 0.20 m repeat threshold and test each group
within its own recorded sequence. In sensor XYZ, find the nearest other member
of the same track and group at least 0.299 s earlier or later. The 1 ms allowance
keeps three nominal 10 Hz intervals with a slightly irregular clock. Omit a member
from this comparison only when no such rotation exists. Count each eligible
observation once. A later member can support more than one observation.

| Site and ID       | Repeated in other windows | Members | Eligible | Within 5 cm | Within 20 cm |
| ----------------- | ------------------------- | ------: | -------: | ----------: | -----------: |
| North Point `3`   | Yes                       |      40 |       40 |          40 |           40 |
| North Point `1py` | No                        |     277 |      277 |          67 |          245 |
| Lombard `8`       | Yes                       |   2,025 |    2,025 |       2,022 |        2,025 |
| Lombard `8`       | No                        |     186 |      186 |         184 |          184 |
| Lombard `f`       | Yes                       |      13 |       11 |           8 |            8 |
| Lombard `f`       | No                        |      29 |       23 |          19 |           20 |

At 2525 Lombard, even 184 of the 186 members missing from later settled
windows recur within 5 cm in the first 5.2 s. The aggregate median can move as
different parts of the same surface enter the cluster. Using that shift alone as
evidence of a moving vehicle would be misleading. At 2601 the sequence lasts
only 0.4 s and eight members lack a separated comparison. The box-only control
at 2505 still has zero deep members.

At North Point all 40 members of `3` repeat tightly, compared with 67 of 277 for
`1py` over 0.7 s. The latter group changes locally. The returns alone do not identify
the object or establish that it crossed a solid wall. Retain the garage and frontage
checks in the [field list](#what-would-settle-the-five-sites).

### Where do the sightlines meet the mapped outline?

North Point’s two clusters face different parts of the same building. The first
horizontal intersection falls on edge 19 for `3` and edges 3 to 5 for `1py`,
counting from zero in the original outer ring. **Check the two frontages separately.**
An opening near one cluster would say little about the other.

Use the same deep members as above, including the recurrent ones. For Union, use
the 61 members of `z3` selected at the persistent Fillmore pose for both fits.
Transform the sensor origin and each direction into site coordinates. Intersect
the horizontal half-line with the first edge of the specified building, including
the start and excluding the end of each edge. Express the intercept as distance
along the ring and height above its linearly interpolated base. Use the same
operation on each comparison return, even if it stops short of the outline.
Discard horizontal ranges at or below 1 cm. Count a comparison return once if
its intercept lies within 10 cm of any member’s intercept in these two coordinates.

Compare the return’s horizontal range with the range to the intercept. “Near”
means within 20 cm on either side. The next two columns count returns beyond the
outline. The total also includes returns in front and those between the bands.
Each cell follows the order of the [settled windows](#can-a-vehicle-clear-either-frontage),
or 480 and 960 s on Union.

| Site and ID            | Comparison returns  | Near          | 1 to 35 m beyond  | Over 35 m beyond |
| ---------------------- | ------------------- | ------------- | ----------------- | ---------------- |
| Union `z3`, persistent | 414 / 239           | 0 / 4         | 72 / 69           | 0 / 0            |
| Union `z3`, settled    | 453 / 259           | 0 / 7         | 76 / 77           | 0 / 0            |
| North Point `3`        | 12 / 11 / 11        | 0 / 0 / 0     | 0 / 0 / 0         | 0 / 0 / 0        |
| North Point `1py`      | 290 / 384 / 255     | 0 / 0 / 0     | 28 / 142 / 10     | 237 / 232 / 237  |
| Lombard `8`            | 159 / 87 / 237 / 93 | 1 / 0 / 0 / 0 | 50 / 62 / 48 / 63 | 0 / 0 / 0 / 0    |
| Lombard `f`            | 81 / 73 / 131 / 30  | 1 / 1 / 0 / 0 | 9 / 13 / 14 / 28  | 0 / 0 / 0 / 0    |

At Fillmore the persistent fit puts the intercepts 0.19 to 1.04 m above the
mapped base over just 0.49 m of outline. Tightening the match to 5 cm leaves
59 and 60 returns at least 1 m farther on each fit. This makes the rounded
corner of `SF0540018` a useful place to measure the true wall line. At North
Point many of the longer sightlines are beyond the 35 m limit of the earlier
test. At Lombard a ray beyond the first edge of the polygon can still stop
short of the assigned member. This tests the mapped edge. It cannot identify
a vehicle, clear a path through a wall or supply independent control for a pose
chosen using the building layer.

### Native and public checks

In the existing Visualiser review build I explicitly opened each run from **Runs**
after checking its HTTP and stream endpoints. Changing servers alone left the
previous loaded ID visible. The five IDs, abbreviated here, were `4626e162`
(Union), `c6b6178e` (Broadway), `ce3e0c3f` (North Point), `58e5e516` (Lombard)
and `248883d2` (Bryant). The displayed clocks included 10:38 on Union, 7:59
and 15:59 on Broadway, 18:06 and 0:02 on North Point, 0:00 on Lombard and
6:47 on Bryant. The UI clocks give context. The calculations above use the
recorded sample times.

Union and Broadway had no registration records. On opening North Point's saved
record, Gerardus refused a pose labelled with Bryant's frame `site/80858070d`
instead of `site/808580e3f`. The model and decision on Arrow both named North
Point correctly. At Lombard I read the record list and left the same preview
path alone. The [subsequent native check](#reopening-the-five-runs-on-30-december) covered both sites. At Bryant the three Street Painter feature IDs
matched Arrow. The shorter 138-rotation run starts at the same timestamp as the
13,625-rotation survey on the same capture, so supplies no independent passage.
All ten proposals remain open.

After the inspection the models, decisions and street-use lists on Arrow matched
the earlier reads for the five sites. The [export comparison](#what-reached-the-browser)
still applies. No placement, paint revision, lane approval or release changed.

### Reopening the five runs on 30 December

I ran all 29 `AlignmentSessionTests` on Hydra and opened the same Debug app
from [#1536](https://github.com/banshee-data/velocity.report/pull/1536), commit
`e8731bf8a3440458e0f919ea447b72b2c29387ea`. The local replay API was the
[#1529 build](#which-field-did-the-painter-use). Arrow reported Gerardus
`0.2.0+8ba93b3a3425`. Each run used an isolated database. After changing
servers I explicitly opened each recording in **Runs**. For the first three,
I chose the site in **Align**, refreshed **Records** and opened the current
decision directly. The reference switched with the site, including the
previously failing switch from Bryant to North Point.

| Run                          | Registered points | Crossing marks | Medium proposals | Recording tracks | Recording cells | Request (s) |
| ---------------------------- | ----------------: | -------------: | ---------------: | ---------------: | --------------: | ----------: |
| Bryant `248883d2`            |            50,256 |              3 |               10 |            1,456 |          62,351 |      70.399 |
| North Point `ce3e0c3f`       |            27,605 |              2 |                4 |              538 |          38,195 |      31.045 |
| Lombard–Broderick `58e5e516` |           118,118 |              1 |                7 |            1,336 |          61,600 |      63.335 |

I selected each crossing in Street Painter. All six feature IDs matched Arrow.
The last three columns refer to **This recording** at the default five-track
floor. Each whole-run request with `part=all&progress=1` returned HTTP 200.
Bryant's separate site aggregate showed 1,312 tracks and 65,015 cells.
The three runs had no clip ID. Their run IDs differ from the capture references
in the accepted decisions. VV drew the fields at the selected poses and kept
**Send lane field** disabled. Preserve that distinction when reviewing a replay.

I then opened Union `4626e162` and Broadway `c6b6178e` and checked the
7:59 and 15:59 views on each. The site names came from the capture names.
Both showed **None for this site** under Records. The previous site's
reference had cleared. The [surface comparison](#do-repeated-vertical-surfaces-distinguish-the-december-sites)
still leaves both placements open.

I compared all five models, registration histories, street-use features and
lane proposals on Arrow before and after the session. They were unchanged.
The live vector hashes and part headers matched the earlier inventory. Bryant
showed 21 stripes across three spans. North Point's two and Lombard's one
remain on Arrow only. The Union and Broadway scene manifests returned 404.
This resolves the viewer failure. The [wall checks](#do-gerardus-wall-insets-explain-the-hits)
and [lane-end decisions](#which-paths-need-a-longer-view) still stand.

### Repeating the comparison

Use the [frozen capture and pose identities](#frozen-december-inputs-and-poses)
and the [packet-verified frontage assignments](survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages).
These are the SHA-256 digests of the additional inputs.

| Input     | Union                                                              | Broadway                                                           |
| --------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| 480 s XYZ | `bdf4987aa78efd65385ee95a2b960115246626e55740e0ecf687a876ea668a35` | `b92cd02fe935e4fac502bdc274eb7254c1ec41ee04d5fb76c644c0427634192c` |
| 960 s XYZ | `babcd2109c547b19af807fe8c0e636bacc17d0a297e38fba3aea395a88ba6459` | `f98a8b20f92d84031968080defca4994909c8832961ac92eb3792a01ec5d30e5` |
| Terrain   | `68bf59b186036440773b6758e4e3f4591baeae6dccef6b3a1d4bba5b370d312e` | `812de0f83c515936d4908335d6f3508a08d17021b496f4dc24c4c43692e8d84a` |

The comparison used Python 3.12.13, NumPy 2.4.6 and SciPy 1.17.1. The terrain
and recurrence scripts had SHA-256
`a45a34879b059fd63a055f2de03cab337bb2ab17bb6323c58d1cb3bfb7f9a347` and
`8b06051b64efff8af6d3a2f95e53b4abd0ce166ff846ddd90b23eb4e8e6ffe7c`.

For the outline comparison, the Union building controls had SHA-256
`aa02d46dba0b94f393c17d850b07081bf791b541aa797cf1f6b6deb5c2e7cebb`.
I compared all three outer rings and the sensor-to-site transforms in the Arrow
previews with the [public exports](#what-reached-the-browser) for North Point
and Lombard. They matched exactly. The comparison script had SHA-256
`6bb105da991bb606c69cb1801701a2583d55ddd3eb244a731d1bc5cd6451f3af`.

The private evidence manifest for these three checks contains 118 files and
has SHA-256 `b6e264bdacbccb9cb4e52be4d0654c8a154a8938704e48d071b2175cf27627fc`.
The scripts also use the original survey controls, scans and assignment records
identified above. After verifying the copies, I ran all three comparisons again.
The terrain, recurrence and outline summaries matched byte for byte.

## Kerb and wall checks on 29 December 2026

The strongest of the tested Union placements remains Fillmore. No mapped kerb
station at either December site gave a consistent step in both recorded windows
and the aerial survey. Keep both registrations open. At North Point and Lombard,
the public scene and the Arrow preview draw the same inferred walls. Changing the
crossing layer cannot fix the disagreements with those walls.

### What are the eleven high patches on Union?

All eleven [high centres](#where-does-the-ground-disagree) have a return within
0.20 m in 3D in each of the 90 s, settled, 480 s and 960 s point sets. The two
later sets define the centres. The first two checks show that the elevated
surfaces were already there. The sets need not be independent.

Use the same eleven sensor positions for all four Union poses. The western
three lie west of site east −100 m in the persistent Fillmore fit. For each
group, search the full April 2023 USGS 3DEP cloud within 2.5 m horizontally
of any centre in that group. Use classes 1 and 2 at all levels, excluding
withheld points. Each Fillmore fit has a neighbour within 0.20 m in 3D at
two of the eight eastern centres. Neither Webster fit has one at any centre.

Under the persistent Fillmore pose, within 0.40 m horizontally of the eastern
group, 179 aerial points lie within 0.25 m of terrain and 21 lie 5.45–6.05 m
above it. The western group has 43 points near terrain and none in that high
band. These patches sample elevated surfaces of uncertain type. Keep them in the
[652-centre comparison](#where-does-the-ground-disagree). Choosing those eleven
after looking at Fillmore precludes treating them as a blind location test.

### Which kerb steps have independent support?

Repeat the [kerb check](#which-junction-fits-the-december-recordings) at every
DataSF line station for the eight frozen fits. Add the same height test on 3DEP
with the class and flag filters above. A station is testable when each of the
three samples has at least three returns per side. Agreement requires all three
steps to be 6–22 cm with the same sign. The aerial cloud also contributed to
the reference terrain and to registration. Its sampling differs from the
street scans and it can miss a kerb.

| Candidate         | Fit        | Stations | Testable in all three | Step in both recordings | All three agree |
| ----------------- | ---------- | -------: | --------------------: | ----------------------: | --------------: |
| Union–Fillmore    | Persistent |      167 |                    17 |                       1 |               0 |
| Union–Fillmore    | Settled    |      167 |                    17 |                       1 |               0 |
| Union–Webster     | Persistent |      115 |                     2 |                       1 |               0 |
| Union–Webster     | Settled    |      110 |                     7 |                       1 |               0 |
| Broadway–Steiner  | Persistent |       89 |                     2 |                       0 |               0 |
| Broadway–Steiner  | Settled    |       87 |                     9 |                       0 |               0 |
| Broadway–Fillmore | Persistent |      161 |                    19 |                       6 |               0 |
| Broadway–Fillmore | Settled    |      156 |                    12 |                       0 |               0 |

On line `5106#2`, 98 m along the line, the persistent Union–Fillmore fit
gave steps of 105 and 127 mm against 4 mm in 3DEP. The sole three-way match
among the ±1 m controls was at +1 m on the persistent Broadway–Steiner fit.
Neither a shifted control nor a single step identifies the sensor corner.
Check uphill and downhill kerbs and non-parallel façades before moving either site.

### Do repeated vertical surfaces distinguish the December sites?

The **Union recording still favours Fillmore**. In the same 29 places with enough
aerial returns to test both the persistent Fillmore fit and settled Webster fit,
eleven agreed only at Fillmore and two only at Webster. Ten agreed at both and six
at neither. The two locations share a street grid. A long wall can contribute many
samples, and the aerial cloud also informed the original fit. This comparison
does not supply independent survey control.

On 30 December 2026 I kept the [eight placements](#frozen-december-inputs-and-poses)
fixed. An initial check above 2.8 m in sensor Z, sampling one position per cubic
metre, yielded just six repeated planes on Union and none on Broadway. None of
those six passed the aerial test. To include lower walls I also checked points
above 0.65 m, starting with a finer grid. Both thresholds are relative to the
sensor. Either can include other objects.

| Junction          | Fit        | Testable | Within 0.20 m | Range after a 1 m shift |
| ----------------- | ---------- | -------: | ------------: | ----------------------: |
| Union–Fillmore    | Persistent |       48 |            29 |                    1–15 |
| Union–Fillmore    | Settled    |       49 |            26 |                    1–16 |
| Union–Webster     | Persistent |       14 |             0 |                     0–1 |
| Union–Webster     | Settled    |       40 |            16 |                     0–6 |
| Broadway–Steiner  | Persistent |       11 |             0 |                     0–1 |
| Broadway–Steiner  | Settled    |        8 |             1 |                     0–1 |
| Broadway–Fillmore | Persistent |        4 |             0 |                     0–1 |
| Broadway–Fillmore | Settled    |        1 |             0 |                     0–1 |

Start with the first point in each 0.35 m cube of the 480 s scan. Use floor
indices in sensor XYZ. Require horizontal range between 6 and 48 m and a neighbour
within 0.15 m in the 960 s scan. Fit a plane by principal components in each scan
within 0.85 m of the first point, requiring at least 12 returns per scan. Use
population standard deviations of at most 35 mm normal to each plane and at least
0.12 m along both axes within it. Limit the absolute vertical component of each
unit normal to 0.30. Require an absolute dot product of at least 0.985 between
normals, at most 50 mm between means along the first normal and an absolute
incidence cosine of at least 0.18. Project the point onto the first plane. Keep
one centre per 1 m cube. This gives the same 130 centres on Union and 46 on
Broadway for all four poses at each site.

Use the [April 2023 clouds](#inputs-for-the-kerb-and-wall-checks) with classes
1 and 2, skipping flag bits selected by mask 12. Within 0.92 m in 3D require
four or more points spanning at least 0.45 m vertically. The table counts centres
where the 75th percentile of absolute point-to-plane distances was at most
0.20 m. Repeat after translating the centres horizontally by 1 m at each multiple
of 45° from east. The set of testable centres can change with each shift.

Group the 130 centres in sensor space before testing a pose. Connect centres
less than 4 m apart horizontally if their sensor-facing normals differ by at
most 12° and each lies within 0.35 m of the other's plane. This yields 32
connected groups. The persistent Fillmore fit has matches in eleven groups,
including **13 of its 29 matches in one group**. Using both Fillmore fits leaves
25 common matches across eight groups. Settled Webster has matches in seven
groups. Groups can contain parts of several façades, and a gap can divide one
façade. Treat these as checks on counting the same surface repeatedly.

Use the [original scans and hashes](#repeating-the-comparison). SHA-256 for the
high and lower checks and the grouping calculation respectively was
`2a892ed4149a8d07da12d1a844d2bfb803d88db5be61dacfd397f0a518d48c67`,
`669f551c5a93e1f8c60ef209c5519dc181f06d0b56edecca9125fdab0c632cdf` and
`967c7d440360d504f6cc1b0504692fbb6c582cc15c358cf6b668864cc4efc7ac`.
The [ground errors](#which-junction-fits-the-december-recordings), kerb steps
and ground-level opening at `SF0540018` still need independent control. Keep
both recordings unplaced and preserve the original capture labels.

### Which walls does the web viewer actually draw?

I checked all 151 [packet-matched observations](survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages).
The complete `wall_surfaces` feature lists were identical between the public
assets at `f7db1c6e71abaa6b1a8eb272c366d418f62219b4` and the two Arrow-backed
previews. The player uses these proposed surfaces in preference to footprint
fills. Its `vectorLayers` function returned 12,638 triangles for 6,119 North
Point walls and 14,938 triangles for 7,382 Lombard walls. I used Node 22.17.1
and Three.js 0.187.0, in sensor metres with the player’s axis conversion.

For every assigned member, intersect the segment from sensor to return with
the triangular faces from both sides. Take the first hit before the return.
Measure the remaining distance perpendicular to the hit plane. Count a
conflict at 0.50 m or more. The near column counts the subset with that
first hit within 0.20 m horizontally of the named footprint boundary.
The last columns report the largest **all-wall** distance and its time
in seconds after the start of the export part. Keep repeated returns.
Predictions and inferred box corners supply no measurements here.

| Site and track    | Frames | Members | Conflicts |  Near | Maximum (m) |      At (s) |
| ----------------- | -----: | ------: | --------: | ----: | ----------: | ----------: |
| North Point `3`   |     14 |   2,942 |        41 |    41 |       0.600 |    2.174481 |
| North Point `1py` |      8 |     343 |       277 |   221 |       2.096 | 1086.273301 |
| North Point `4q`  |      5 |     648 |         5 |     5 |       0.928 |   58.474600 |
| North Point `9i`  |      5 |     721 |       269 |   191 |       1.223 |  117.574588 |
| North Point `fj`  |      5 |     816 |       139 |   108 |       1.774 |  239.374500 |
| North Point `11k` |      5 |     527 |       174 |   116 |       1.915 |  652.873912 |
| Lombard `8`       |     53 |   6,292 |     4,964 | 4,141 |       2.740 |    2.107590 |
| Lombard `f`       |      5 |      64 |        42 |    42 |       6.025 |    0.407442 |
| Lombard `3`       |     51 |   7,219 |     1,343 |   481 |      14.801 |    2.507392 |

The 2505 Lombard control explains why these numbers matter. Its 7,219 members
include **zero** deep inside that footprint in the [earlier test](#can-a-vehicle-clear-either-frontage).
Here the largest distance among the 481 near hits was 1.602 m, compared with
14.801 m over all walls. A sightline can meet an unrelated surface or a
projection before it reaches the object. This is an occlusion test. It cannot
measure how far a car entered a building or prove that a physical wall exists.

### Do Gerardus wall insets explain the hits?

I also requested `REFERENCE_LAYER_BOXES` with `walls=outline` and `walls=adjusted`.
The comparison uses the earlier deep members only. In site metres cast the
same ray against the named building’s individual panels, respecting the base
and roofline. Extend the ray past the return to classify members in front.
Use the first panel hit and the same 0.50 m perpendicular threshold. Keep
gaps between panels. Every tested ray had an intersection.

| Site and track    | Building suffix after `201006.` | Deep members tested | Outline | Adjusted |
| ----------------- | ------------------------------- | ------------------: | ------: | -------: |
| North Point `3`   | `0004753`                       |                  40 |      37 |       40 |
| North Point `1py` | `0004753`                       |                 277 |     277 |      277 |
| Lombard `8`       | `0017670`                       |               2,211 |   2,025 |      729 |
| Lombard `f`       | `0098105`                       |                  42 |      42 |       42 |

At North Point the inset is a block estimate of −0.043 m on both frontages.
Some outline measurements for `3` lie within a millimetre of the threshold.
Verify the garage opening and jambs at 1255–1275 Columbus separately from
the other frontage. At 2601 Lombard the −0.061 m inset is also a block
estimate. Check the canopy and posts underneath it.

At 2525 Lombard, 370 of the 729 remaining conflicts meet wall 18 with a
measured 0.458 m inset. Another 327 meet wall 12 and 32 meet wall 19, both
with a building estimate of 0.482 m. Inspect these three panels against a
ground-level survey and distinguish the [repeated returns](#which-returns-appear-again)
from traffic. Swapping a whole layer or translating the sensor would leave
substantial contradictions.

### Inputs for the kerb and wall checks

Use the [December poses](#frozen-december-inputs-and-poses),
[scan and terrain hashes](#repeating-the-comparison) and
[public export identities](#what-reached-the-browser).
I checked the bundle and model before and after each pair of wall reads.
The horizontal centres and radii in site metres were (−58, −88), 60 m in
`808580e3f` and (65, 45), 79 m in `808580d49`.

| SHA-256            | Union                                                              | Broadway                                                           |
| ------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| USGS sf-b23 aerial | `abfdb5aac0a05973e8995e20e88c44d39d80bf985d297a0d5db32839321914d2` | `8b157b8edc47ec238532cbf9c6a4c14715e77f3403ce40f63e7b4ba636361edb` |
| Fixed controls     | `72da30210c6b8236f031e9e0693c0c0ada1389680599cdcc31944e9fe8babb3b` | `4bd20aa3a67a420d9eaf0ba5da725a942a296586e8851b7e0419c41e7c766834` |

| SHA-256           | North Point                                                        | Lombard                                                            |
| ----------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Arrow model       | `f407ff1ac1bee2b144ae83f0f9539bf9f05fae6a039390184eb27ff252fbf2a6` | `b881d01bd056772b993136562b6cd0904bf909994023a2fcaf8cd4274d4a0ada` |
| Public vectors    | `ff88647a993876052f06dae60a158a3a68f9de1625a086b0f8df9343689a1571` | `24640be60e4623e0ae4eccdf384f4972dafd5a151608dd9677b83a33dfe4c5df` |
| Outline response  | `8fcabd945f4dd8c805f7f7be1859e126c05af2cc0916a8faf5bea99615f78b42` | `4742c2560b4e4607b1b2c0ef122aa0cb0b501918bf10f9ea76981e30dcab1cfb` |
| Adjusted response | `e1cbd1bb23d0d11116f3a6ebbdf86d8f65f016aef1c9ebb02e2dfadd4ea40bac` | `d26f5318ed8e8aa7ef007534783b8bdc8670ee501354e4d2fb02effa36428d82` |

The earlier Union XYZ inputs at 90 s and after settling have SHA-256
`9bf41fe9ea21f44f8cad645a837a7f6205d4ffd30a539269438611e0aa087957` and
`39dd1c0848fd8eb51a8dde2e24f942aa8d53cb0b8fab03a33ecdf0c213e1dc4d`.
The private manifest covering the 19 scripts, responses and summaries has
SHA-256 `0859b6ce90807e3089c4db493c50833f1f5f80d0460160e070b93f45aa394e1f`.

## What hid the North Point track?

On 30 December 2026 I followed the same laser directions through the end of
`1py`. **Nearer returns cut off the view.** The last observation was at
1,086.873 s. The next 24 rows through 1,089.273 s are predictions. At 1,087.073 s
all 76 usable returns in these directions lay 6.232–14.100 m from the sensor.
The last observed cluster was about 34 m away. Stop the physical check at the
last observation. Keep the garage frontage open for measurement.

### Which surfaces return?

Start with the [assigned returns](survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages)
at least 0.50 m inside the mapped footprints. These are the same 40, 277, 2,211
and 42 members used for the [wall comparisons](#do-gerardus-wall-insets-explain-the-hits).
Read the two original captures independently of the tracker. In each rotation
take the closest corrected azimuth on the same laser channel for each member.
Require a difference of at most 0.11° and a nonzero range. Count each distinct
block and channel in that rotation just once. Multiple members may select the
same return. Count it in a range band only when it fits that band for every
member selecting it.

The table uses the interval from 14 s to 1 s before the first selected frame,
the selected sequence, then 1–5 s and 5–14 s after the last selected frame.
Times refer to the selected assignments, so a track can extend past them.
North Point `3` has only 12 earlier rotations. Both Lombard sequences start
too close to the start of the capture for an earlier comparison.
**Same** means within 0.20 m in range. **Nearer** and **farther** require more
than 0.50 m. The remainder includes intermediate and conflicting ranges.
The totals count usable returns. Missing returns give no evidence of clearance.

| Site and ID       | Window   | Rotations | Usable |  Same | Nearer | Farther |
| ----------------- | -------- | --------: | -----: | ----: | -----: | ------: |
| North Point `3`   | Before   |        12 |     48 |    48 |      0 |       0 |
|                   | Sequence |        14 |     56 |    44 |     11 |       0 |
|                   | 1–5 s    |        40 |    160 |   132 |     28 |       0 |
|                   | 5–14 s   |        90 |    360 |   360 |      0 |       0 |
| North Point `1py` | Before   |       130 |  7,617 |     0 |     52 |   7,548 |
|                   | Sequence |         8 |    734 |   587 |     48 |      24 |
|                   | 1–5 s    |        40 |  3,582 |     0 |  3,582 |       0 |
|                   | 5–14 s   |        90 |  7,960 |     0 |  7,960 |       0 |
| Lombard `8`       | Sequence |        53 |  2,468 | 2,301 |    137 |       0 |
|                   | 1–5 s    |        40 |  1,768 |   879 |    872 |       0 |
|                   | 5–14 s   |        90 |  4,193 | 3,991 |    139 |       0 |
| Lombard `f`       | Sequence |         5 |     60 |    60 |      0 |       0 |
|                   | 1–5 s    |        40 |    461 |   370 |     90 |       1 |
|                   | 5–14 s   |        90 |  1,067 |     0 |  1,062 |       5 |

The earlier rays through the `1py` directions usually went farther. After the
sequence every usable return in both windows stopped short. On the opposite
frontage all 360 late returns for `3` repeated the original range.
At 2525 Lombard, 3,991 of 4,193 late returns (95.2%) repeated it. Separate
the persistent surface there from traffic before interpreting track `8`.
The surface could include parked objects. At 2601 Lombard, nearer returns
obscure the later comparison. The canopy and posts still need a separate check.

### Last observation and first predictions

For each rotation, pair the sampled packet times with the nearest full-rate
export frame within 50 ms. Check the XY coordinates of the distinct raw
returns against the observed rectangles using `bx`, `by`, `bh`, `l` and `w`
in the sensor frame, without enlarging the dimensions for display. A dash
means the tracker was predicting. Count each rectangle separately.

| Frame (s) | Usable | Under 20 m | In `1py` | In `1nj` | In `1ps` |
| --------: | -----: | ---------: | -------: | -------: | -------: |
| 1,086.573 |     92 |          0 |       89 |        0 |        0 |
| 1,086.673 |     92 |          9 |       79 |        9 |        0 |
| 1,086.773 |     92 |         18 |       72 |       15 |        0 |
| 1,086.873 |     90 |         21 |       66 |       19 |        2 |
| 1,086.973 |     59 |         30 |        — |       15 |       15 |
| 1,087.073 |     76 |         76 |        — |       45 |       31 |

At 1,087.073 s the split between `1nj` and `1ps` survives shrinking each side
of both rectangles by 0.10 m. At the last observation the same test leaves
only three of the 19 in `1nj` and neither of the two in `1ps`. Box overlap
alone cannot assign a point to a vehicle. This check explains the loss of
visibility. It cannot decide whether the earlier returns at the low frontage
were inside a garage opening. Neither registration nor crossing release changes.

### Repeating the range check

Use the [recorded settings](#frozen-inputs) and assigned-member receipt
`e24bd94e…`. The PCAPNG clock starts at the first data packet. For each
sequence, read up to 15 s either side. Use the Pandar40P 4 mm range unit and
the angle and firing time corrections at `caa4b62dc` with the measured motor
speed. Use azimuth clockwise from sensor Y. Split rotations opposite the
median target azimuth. Take the median packet time over blocks within the
maximum angular deviation from that median plus 6°. Use the interval from
50 ms before the first selected frame to 100 ms after the last for the
sequence. All intervals exclude the upper endpoint. Every one of the 2,570
members matched a raw return on its channel within 0.0001° and 0.0001 m,
less than 50 ms from its frame. The two original capture hashes matched.

| Input                                              | North Point                                                        | Lombard                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| First packet (ns)                                  | `1788375214547823000`                                              | `1788367102219275000`                                              |
| First through last selected frames (s from packet) | `3` 2.17442633–3.47419333, `1py` 1086.17328933–1086.87292433       | `8` 0.40738733–5.60780733, `f` 0.40738733–0.80743433               |
| PCAPNG SHA-256                                     | `f6f4a4993a2a83a143b949e273760b2fb8e012349bf12670779263e8f7a08389` | `1eb08d9e6ced4e20bf07db2140434fbff314b779beb909d602929d44b4c34643` |
| VRLOG SHA-256 in export header                     | `370cdb0d4bd111f4ba9bfb076b352bc1683defa3825529adea48939548cce6d0` | `181ecec0884536f98defaf116c97a2ebcbe47d64e9ee4eb73bd7f2445ca9151e` |

North Point’s stride-one export starts at `1788375214547768330` ns.
Compressed frame chunk 18 has SHA-256
`06b418a371c684d4a65f21d443a12b6fc298811448f528e2ea31d2249015bcd2`.
The private manifest for the two scripts, logs and four arrays has SHA-256
`a028046fe7070902d010034782ef8c83e862997c43c8ece30f963b6929487d5d`.

### Which IDs should a reviewer follow on the website?

On 30 December 2026 I checked the
[151 assigned observations](survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages)
against the original full-rate runs behind the two published scenes.
All 151 measurements matched, including the 74 skipped by the web stride.
The short identifiers belong to their respective exports. At Lombard, `f`
is particularly easy to misread. In the review it refers to the canopy at
2601, whereas on the website it refers to the control at 2505.

| Site        | Full-rate review ID | Public ID | Observations | On web frames |
| ----------- | ------------------- | --------- | -----------: | ------------: |
| North Point | `3`                 | `0`       |           14 |             7 |
| North Point | `1py`               | `1py`     |            8 |             4 |
| North Point | `4q`                | `4q`      |            5 |             2 |
| North Point | `9i`                | `9i`      |            5 |             3 |
| North Point | `fj`                | `fl`      |            5 |             3 |
| North Point | `11k`               | `11k`     |            5 |             2 |
| Lombard     | `8`                 | `9`       |           53 |            27 |
| Lombard     | `f`                 | `4`       |            5 |             3 |
| Lombard     | `3`                 | `f`       |           51 |            26 |

Read the full-rate review targets in the linked packet check. For each
target require one observed filter step in the published source at the same
frame and measurement nanoseconds, with no refused update. Match both
horizontal centroid components to within 0.00001 m. Check the cluster ID
separately. Every ID agreed and every source row was confirmed with zero
misses. A measurement here can carry a pedestrian label. Two of five rows
on each of `4q` and `11k` did so.

Check all target rotations and the preceding web rotation for each skipped
one. At North Point include the ten rotations before and 24 after the last
target on `1py`. In ascending order use the
[frame and filter checks](survey-end-motion.md#how-to-check-the-published-source)
on this selection. At North Point this covered 71 native rotations, 37 web
frames and 724 web rows. Lombard had 53, 27 and 1,457 respectively. A source
track mapped to exactly one public ID in each case.

| Input         | Columbus–North Point                                               | Lombard–Broderick                                                  |
| ------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Published run | `ebb422ac-8f6d-4c7e-b735-0ca0bcd5ce8b`                             | `03213ba1-16e8-40e9-924b-61759bb66670`                             |
| VRLOG         | `5f2810d30e16bb17ffc80485157df0e2c0bea0a7375df5038e0091bbd1105bdb` | `5de458c0a0c3e478efa09138022307775c5554e0e7a84bbfc1af4a2e7d0306a3` |
| Track sets    | `9ec8e2626fb0c0765bc67ce851ff365dd379d5b09c65be6c49e85149e58b949d` | `19ffe109345f03f85a0cb01454b8223ab014c011752694a12529217e3a0e6d7a` |
| Filter record | `562850231bc09c751677ca6281e186dac20691e914b163d2c7d41647f1dd1dc1` | `9662e7738f98330c6ca9847a12a0550c6c0ab4642ba45063723891c8b5f09fe9` |

The original source confirms the final observation on `1py` at 1,086.873 s
and 24 consecutive misses through 1,089.273 s. This ties the measurements
to the web viewer. It cannot establish the shape of either frontage or
guarantee identical cluster members across builds. Keep the
[ground-level checks](#what-would-settle-the-five-sites) open.

### Did the scanner move during the frontage observations?

On 31 December 2026 I checked whether a single change in scanner position could
explain the disputed returns. **Keep both placements unchanged.** At Lombard the
largest fitted translation was 5.4 mm. At North Point, nearer returns obscured
most of the upright controls during `1py`. The ground stayed visible. The missing
controls limit what we can say about motion along the road or rotation about
the vertical axis.

I matched the [review IDs](#which-ids-should-a-reviewer-follow-on-the-website)
by native frame number, nanosecond timestamp and full tracker ID. Each had one
row with zero misses. The recordings already carried all 151 class labels,
147 car and four pedestrian. This rules out a class supplied by the viewer as
the explanation for those labels. It does not establish what produced the returns.
The 42 North Point observations occupied 42 rotations. The 109 Lombard
observations overlapped in just 53.

Use the [packet and replay hashes](#repeating-the-range-check) for the full-rate
review runs. I checked the SHA-256 of each header followed by its binary index.
Use [the fixed controls and fit](survey-end-motion.md#how-to-repeat-the-check)
from `50a01bf7bc1b480ff28bd580cb8a0a8ed74785b9`. Pick the rotations at or
immediately after 480, 960 and 190 s from the replay start. Counts below give
ground, then upright surfaces with predominantly east or north normals.

| Site             | North Point                            | Lombard                                |
| ---------------- | -------------------------------------- | -------------------------------------- |
| Review run       | `ce3e0c3f-5c61-4f70-814a-52299cd8b85c` | `58e5e516-63ce-46c7-bbfc-eae7421f9888` |
| Pose             | `gms:01M678THXY2V5KK866E61J4353`       | `gms:01M65C8GPFW8M1PEW4F9M54TZY`       |
| Reference frames | 15838, 20638, 12939                    | 16819, 21619, 13919                    |
| Fitted controls  | 345, 87, 654                           | 182, 153, 480                          |
| Held out         | 160, 18, 98                            | 146, 23, 106                           |

Fit once per rotation. Start at identity after each gap and carry the fit
forward through consecutive rotations. Report the largest translation norm
and rotation angle from identity separately, without subtracting a baseline.
Each percentage is the minimum share of held-out controls matching with
the original pose. Repeating the check with the fitted correction gave
the same minima to the precision shown.

| Site        | Review ID | Native frames inclusive | Shift (mm) | Rotation (°) | Ground / east / north (%) |
| ----------- | --------- | ----------------------- | ---------: | -----------: | ------------------------- |
| North Point | `3`       | 11060–11073             |       2.44 |      0.00987 | 100 / 100 / 100           |
| North Point | `4q`      | 11619–11623             |       2.15 |      0.00697 | 96.88 / 100 / 100         |
| North Point | `9i`      | 12210–12214             |       3.28 |      0.00640 | 95.62 / 100 / 100         |
| North Point | `fj`      | 13432–13436             |       1.99 |      0.00381 | 100 / 100 / 100           |
| North Point | `11k`     | 17565–17569             |       2.48 |      0.00957 | 100 / 100 / 100           |
| North Point | `1py`     | 21899–21906             |      21.01 |      0.08179 | 100 / 16.67 / 8.16        |
| Lombard     | `8`       | 12023–12075             |       5.36 |      0.02239 | 81.51 / 95.65 / 99.06     |
| Lombard     | `3`       | 12023–12073             |       5.36 |      0.02239 | 81.51 / 95.65 / 99.06     |
| Lombard     | `f`       | 12023–12027             |       5.36 |      0.01740 | 93.15 / 100 / 100         |

#### What happened to the upright controls at North Point?

Check each of the 116 held-out upright controls once per rotation, separately
from the returns assigned to the track. Recover its channel from the sensor
elevation within 0.000001 radian. Take the closest corrected azimuth on that
channel within 0.11° and require a nonzero range. No two controls used the
same block and channel in a rotation. A control matches if its nearest 3D
return lies within 0.38 m with absolute plane residual at most 0.10 m. For a
failed match, count the selected beam as nearer if its range falls more than
0.50 m short of the control. The last column is a subset of the nearer readings.

| Native frames                | Possible checks | Usable | Matched | Nearer | Nearer and under 20 m |
| ---------------------------- | --------------: | -----: | ------: | -----: | --------------------: |
| 21849–21898                  |           5,800 |  5,769 |   3,467 |  2,299 |                 2,275 |
| 21899–21906, observed `1py`  |             928 |    927 |     126 |    801 |                   800 |
| 21907–21956                  |           5,800 |  5,797 |   1,101 |  4,696 |                 4,694 |
| 21957–22074, through the end |          13,688 | 13,682 |   3,137 | 10,544 |                 9,794 |

At the last observation, frame 21906, 11 of 116 upright controls matched.
All other 105 directions returned a range below 20 m. All 160 ground controls
matched on every observed frame of `1py`. This explains the weak view of the
upright surfaces without identifying the obstruction. A small relative fit
cannot verify the absolute position of either façade. Keep the
[garage, wall and canopy checks](#what-would-settle-the-five-sites) open.

#### Which foreground track crossed the sightlines?

**Use `1nj` to review the obstruction.** All 800 returns under 20 m in
the [eight rotations above](#what-happened-to-the-upright-controls-at-north-point)
are foreground points in the recording. All fall inside the observed
rectangle of `1nj` and outside the other observed rectangles in plan.
This sample follows the directions of the upright controls. The earlier
test followed the directions of the returns assigned to `1py`. Keep the
two saved crossings under review.

On 31 December 2026 I matched each return to the full-rate recording
by its packet key, block and channel. Use the first eight bytes of the
UDP payload SHA-256 as a big-endian integer. Look up the packet's index
in the frame and form the return reference as 400 times the index plus
40 times the zero-based block plus the zero-based channel. Each reference
appeared exactly once in its frame with classification 1 and a 3D position
within 0.001 m of the decoded packet. None of the eight frames contained
a debug association identifying a track for each point.

Use the [full-rate rectangles](#last-observation-and-first-predictions)
on the same frame number. Require a frame time within a microsecond of
the recorded timestamp after adding the part start. Exclude predictions.
The last two columns count returns inside `1nj` alone, first at its
reported size and then after reducing each side by 0.10 m.

| Frames inclusive | Short returns | Reported | Inset |
| ---------------- | ------------: | -------: | ----: |
| 21849–21898      |         2,275 |    2,271 | 2,264 |
| 21899–21906      |           800 |      800 |   800 |
| 21907–21956      |         4,694 |    4,687 | 4,665 |

Before the eight observations one more point lay inside both `1nj` and
`1pb`. During them, 793 of 800 remained inside `1nj` even with a 0.25 m
inset. As a time check, hold the 800 points fixed and move the boxes.
Fifty frames earlier none fell in any observed box. Ten frames earlier
all 800 still fell in `1nj`. Fifty frames later 625 did. The long box
and slow motion make this a poor test of exact timing or ownership.
Use it to find the obstruction in playback. It cannot identify the
surface behind it.

##### Did the viewer change the class?

The same native track ends in `9f40`. From frames 21503 to 22074
inclusive I checked every one of its 572 rows. The recording and the
full-rate export agreed on class and coasted state. Position and velocity
in plan, speed and three dimensions agreed to the rounding of the
export (0.005001 m or m/s tolerance). The only predicted row was 21504.

| Native frames | Recorded class | Rows |
| ------------- | -------------- | ---: |
| 21503–21507   | Unspecified    |    5 |
| 21508–21522   | Pedestrian     |   15 |
| 21523–21552   | Dynamic        |   30 |
| 21553–21807   | Pedestrian     |  255 |
| 21808–21817   | Dynamic        |   10 |
| 21818–22074   | Car            |  257 |

I opened the [review run](#did-the-scanner-move-during-the-frontage-observations)
directly in VelocityVisualiser at `fc0cc17682af52c84c47d824a6546823e578710e`
with server `2568f8ac67227d41d468ef09fc135a04a7fa769b`. I kept `9f40`
selected in Inspector. Player indices **F10806–F10808** correspond to
frames 21807–21809. The inspector showed a pedestrian, then two dynamic
observations. Box length went from 4.7 to 10.9 and back to 4.5 m.
F10817 showed a 15.0 m car. At F10906 it showed an 18.4 m car moving
at 1.5 m/s with a peak of 7.5 m/s. The changes are present in the source.
Inspect the points at the length jump before deciding whether the ID
followed one physical object. No class or identity was changed.

With the [paused list fix](https://github.com/banshee-data/velocity.report/pull/1626)
at `9372768fa7c2af090e9b319a731c5e99c1ee9a98` I rewound the same recording.
The row and inspector agreed through both changes, including dynamic at
F10816 and car at F10817. The list retained the 7.5 m/s session peak.

**Why could a 3.0 m wide box carry a car label?** In the recording build
`caa4b62dc`, the L9 adapter displayed the oriented box width at F10906.
The L6 bus rule required a mean length above 7 m and a mean width above
2.3 m, plus speed or height support. L5 averaged the measured cluster
dimensions. The final `lidar_run_tracks` row for this ID had 571 observations,
means of 9.905 × 2.096 × 2.588 m and a `rule-based-v1.2` car label at 0.85.
The read-only database SHA-256 was
`0fa20674ea239517f7b52058a106a8cffbcfb09a9cbd6971c11e378b2be157c9`.

The pipeline normally reclassified every fifth observation. Even if the
last cluster had zero width, the mean at observation 570 could have been
at most 571 × 2.096252 / 570, below 2.101 m allowing for rounding.
That rules out the bus width test at that update. It cannot establish
the earlier means, the physical vehicle type or the cause of the length jump.

[The published replay](https://velocity.report/surveys/columbus-north-point/?debug=true&replay-source=published&replay-paused=1&replay-time=1086.873&scenery-height=geoid18#evidence)
retained frames 21900, 21902, 21904 and 21906. Their times and entire
`1nj` rows matched. Those four frames account for 395 of the 800
returns in the source recording. Review all eight in the recording.

Use the [packet, replay and chunk 18 hashes](#repeating-the-range-check).
Full-rate chunk 17 has SHA-256
`bfd6c250051a6fa40d59aad7e58a44b51a947028d9c0b2eaec0ec1899cd4c4d0`.
The live stride-two chunk 18 matched
`2d3e8f5f378e10c0e9aeb5a21632527072ea53d663ac8e929e6ecbef6c695474`.
The full track ID in UTF-8 has SHA-256
`81145a8c2b8bb12b50a12e8f8b96a09021fd66830856984102432531ed5cd8dc`.

## What does the drive past North Point show?

**Keep the placement fixed and the two crossings under review.** The
drive measured a surface in front of all five groups of transient returns.
It also found the stationary returns of track `3` on a different part of
the frontage. A sightline through a panel on a plan cannot tell us whether
the laser passed through an opening, travelled through glass or reflected.
Check the central panels, curved return, garage jambs and kerb cuts at
1255–1275 Columbus from the side. A synchronised second view of passing
traffic would allow a direct test of the reflection explanation.

### Does the moving scan agree away from the disputed frontage?

I compared 18,001 packets from the drive with the stationary recording on
30 December 2026. The 10 s comparison starts at 735 s on the drive clock,
after a gap in the trajectory around 734 s. Tie the mobile pose at
824.972410 s to the saved scan. Correct the returns as in the
[Laguna check](survey-crosswalk-inventory.md#which-recording-fixes-the-position).
For block index `k` from zero subtract `28.58 + 55.56 (9 − k)` µs from packet
time and apply the signed channel offset. Linearly interpolate the two
positions of that return from the adjacent poses.

Work in east, north and up metres in `site/808580e3f`. Exclude the frontage
rectangle (−81 to −42 east, −116 to −73 north) from both inputs to the fit.
Take 19 stationary samples of 0.20 s starting at 10 s and then every minute
through 1,090 s. Within ±50 m east and ±53 m north of (−45, −78), take the
first point per 0.17 m voxel per sample. Keep voxels present at least seven
times. Average the retained positions. Use heights of 6.50–8.85 m for ground
and 11.90–24 m for walls.

Estimate a normal from 14 neighbours within 0.90 m, including the centre.
In ascending order of population variance require the first eigenvalue
below 0.0016 m² and below 5.5% of the second, with the second above
0.012 m². Require absolute vertical normal component above 0.965 for ground
or below 0.20 for walls. Split walls at absolute east component 0.65, larger
first. Hold out 6 m cells where `(floor(E/6) + 2 floor(N/6)) mod 3 = 0`.
This leaves 1,716 centres for fitting and 850 for checking.

Take every third moving return in each 2 s block within ±57 m east and ±54 m
north of the same centre, at heights 3–8.85 or 11.90–25 m. Keep the first
per 0.20 m voxel per block and per 0.16 m voxel across blocks. Compare
15 starts with the Laguna point-to-plane score, weighting the two wall
directions and ground equally. Try the seed, ±1 and ±3 m along either
horizontal axis, ±2° and ±8° of yaw and a combined (+0.5 m, −0.5 m, +1°)
shift and its reverse. Fit every twelfth point, rank on the full sample
and refine on every third. The alternative below is a distinct local
solution. The figures give matches within 0.36 m and p95 absolute normal
residual in metres among matches.

| Mobile alignment    |   First wall |  Second wall |         Ground |
| ------------------- | -----------: | -----------: | -------------: |
| Seed                | 22/22, 0.077 | 70/73, 0.093 | 753/755, 0.063 |
| Refined alternative |  9/22, 0.206 |  5/73, 0.203 | 667/755, 0.113 |
| Refined leader      | 22/22, 0.054 | 71/73, 0.065 | 753/755, 0.061 |

About (−45, −78, 9) m the leader translates by (+0.033, +0.026, +0.008) m
with rotation vector (+0.050, −0.019, −0.154) degrees. The alternative gives
(−0.629, +0.193, +0.021) m and (−0.063, −0.106, −4.430) degrees. Apply the
rounded leader only to this mobile window. The seed also agrees well.
Both use the same stationary frame. This check provides no independent global
registration and gives no reason to change the pose.

### Where do the sightlines meet the frontage?

Use the [packet check](survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages)
for footprint `201006.0004753`. Of the 28 observations in the five transient
groups, 26 contain members at least 0.50 m inside the plan outline and
within its height bounds. The table counts those members, including repeat
assignments. The 850 members here and the 850 check centres above are
different populations.

Use local origin (−61.4, −81.0, 8.05) m. Take `s` along the unit vector
parallel to (0.758, −0.652), `h` along its clockwise perpendicular and
`z` upwards. For a vertical plane, select mobile points at 1.20 ≤ z < 2.58 m
and |h − 0.20| < 0.30 m. Fit on four bands in s, [1.5, 2.1), [2.5, 3.1),
[6.5, 7.1) and [7.5, 8.3) m. Start at h = 0.20 m and repeat least squares
15 times, multiplying each design row and response by
`1 / (1 + (residual / 0.035)²)`.

The fitted plane `h = 0.15797713 + 0.0112043 s` put 7,866/8,402 fit points
and 2,922/3,182 points from the withheld [3.8, 4.6) and [5, 5.75) m bands
within 0.10 m in h. The median absolute withheld error was 0.013 m and p95
was 0.185 m. Most withheld samples came from 737–739 s of this one pass.
Some sightlines meet the surface above the fitted height band, up to
3.00 m. Check the measured surface at each intersection as well.

Intersect each straight sensor ray with the plane. Count a match within
0.10 m in 3D to a moving-scan point with 1.3 < s < 8.2 m and h within
0.10 m of the plane. The extra range is along the ray. It cannot measure
how far a vehicle entered a building.

| Review ID | Deep members | Surface matches | Extra range (m) | Mirrored median (m) | Mirrored within 0.20 m |
| --------- | -----------: | --------------: | --------------: | ------------------: | ---------------------: |
| `4q`      |            5 |               5 |     7.580–8.489 |               0.212 |                      0 |
| `9i`      |          262 |             262 |     8.102–8.351 |               1.011 |                      0 |
| `fj`      |          134 |             134 |     7.862–8.183 |               1.992 |                      0 |
| `11k`     |          172 |             168 |     7.792–9.858 |               0.822 |                     11 |
| `1py`     |          277 |             270 |     8.542–9.032 |               0.669 |                     18 |

The mobile scan matched **839/850** intersections at 0.10 m and all 850 at
0.20 m. None of the reported endpoints had a mobile neighbour within 0.20 m.
In contrast, all 40 deep endpoints of the stationary control `3` at s around
16.1 m matched the mobile scan within 0.029 m. The central plane fit does
not extend to that control.

For the last two columns reflect each transient endpoint across the plane.
Find the nearest stationary road return in 3D with |s| < 7 m, −12 < h < −3 m
and 0.20 < z < 6 m in the 100 ms centred on the recorded measurement time.
Only 29 of 850 had a neighbour within 0.20 m. Shifting the query window by
±5 or ±10 s gave zero in each control. The views sample different faces and
traffic can hide a direct return. Neither the nearby vehicle labels nor these
sparse matches identify a reflecting object or justify changing any speed.

### Reopening North Point in Street Painter

Open review run `ce3e0c3f-5c61-4f70-814a-52299cd8b85c`, with 11,037 rotations
and 37 background frames. The [published source](#which-ids-should-a-reviewer-follow-on-the-website)
has a different run ID. Select the existing decision `gms:01M678THXY2V5KK866E61J4353`
in Records. The isolated replay database showed **Comparing a saved pose**.
This was a read-only comparison with a manually selected site.

At build `74ce7c57e4990593c2760b25a22948e144f2e58f` I inspected frames 28,
585, 1,178, 2,404, 6,552 and 10,905, near 2.775, 58.275, 117.374, 239.575,
652.974 and 1,086.873 s respectively. Selecting a crossing while paused
moved the plan and left labels at their old screen positions. In
[#1567](https://github.com/banshee-data/velocity.report/pull/1567) at
`d375370784d3ea6d65a08e5c3eac00c3592c8aa7` I selected the east eight stripes
with one blank, then the northwest 13 at frame 10,905. The labels moved
with the plan. Stepping back to 10,904 and forward again put `0000`, `9e84`
and `88b4` in the same places as the paused selection. These are native
labels. Use observation times to compare exports.

### Frozen inputs for the North Point drive

The stationary capture is `b08c0b6a-084c-46a7-a14a-f6b3ec7bd38b`. Time
origin is packet `1788375214547823000` ns for the stationary windows and
`1788375214547768330` ns for the review replay. The first-party drive
`lombard-laguna--columbus-north-point` uses the clock starting at
`2026-09-02T18:36:47Z` and the stride-four export built from
`eb404c8f122c97e95239354e93d7817a87b95a43`. Read original packets for the
measurements. All intervals include their start and exclude their end.

| Input               | SHA-256                                                            |
| ------------------- | ------------------------------------------------------------------ |
| Stationary packets  | `f6f4a4993a2a83a143b949e273760b2fb8e012349bf12670779263e8f7a08389` |
| Review VRLOG        | `370cdb0d4bd111f4ba9bfb076b352bc1683defa3825529adea48939548cce6d0` |
| Arrow scan          | `b77687efc98f735605b014aa5c3b3b72b16e70d8a5c7ece956ccb7ff98033b09` |
| Model               | `f407ff1ac1bee2b144ae83f0f9539bf9f05fae6a039390184eb27ff252fbf2a6` |
| Bundle              | `d6cfe73ffbf13ae4a58511ac209e1fbf3c43f2f070ec3a3fbc8cfdad77f262ba` |
| Ground grid         | `25e671f5c9084f6de6d4c448a57d33e6dbc6a01fb4f3bef96ba25ad1c39c87ed` |
| Drive packets 00029 | `1fa6ae408f18fce6e75620c1b4301ec824d27a9b4e3ff54d382bc035df5956e2` |
| Drive manifest      | `789762ca88327a36c4352fe8cf691166fc0e84290b8bfe7a303a108cd5379c8f` |
| Trajectory          | `e113fda7cae5c3c0d532ebefe70a0af8ef1a7f8206674e75c69f2d8e8a4cbeae` |
| Angle calibration   | `d0f15c636fa70ebe5217e7f8ff96e75eefc0ff7b9b4e8f41f3cb085ec6c3084f` |
| Firing calibration  | `72e01a3fa27fef59e237d3717f167d822700045d957976860123d8531e91fa1d` |

## Does the December drive locate both recordings?

**The drive favours Union–Fillmore. Keep the original recording name and hold both
placements.** On 30 December 2026 I used the recording between the two fixed scans
to predict where to look for the Broadway sensor. Starting at Fillmore led to a
Broadway fit with 2,194 of 2,201 later ground samples within 0.20 m. Starting at
Webster gave at most 738. The direction of the drive matters here. The recording
starts at Broadway and the calculation works back from Union.

This gives us a better place to check Broadway. It also changes which vehicles need
investigation. Only **54 of 37,131 observed boxes** now reach the inset buildings,
down from 17,055 for the earlier persistent fit. The registration still fails the
ordinary Gerardus checks. No recording, accepted placement, paint or export changed.

### How the two ends connect

Use the [Steiner drive](route-intersections-2026-12.md#does-the-improved-steiner-path-land-on-the-same-streets)
and the [eight fixed hypotheses](#frozen-december-inputs-and-poses). The retained raw
links match Broadway at index 0 (2,768.070985 s) and the clip labelled Union–Webster
at index 1,840 (2,955.173067 s), with held fractions 94.91% and 98.57%. These are
matches to recordings. The street names are still hypotheses.

For each of the four trajectory grids use both directions of the first leg's
`walls-10` solution. These eight paths share measurements. Use the saved headings
and the wall normals smoothed over 10 s as in `vertical.py`. Reintegrating the steps
reproduced the stored translations to within a micrometre. This checks the arithmetic
only. Keep the original endpoint links for all eight paths.

Work in Broadway east, north and up, in metres. Use the two site origins at zero
ellipsoidal height on GRS80 to rotate Union's local axes into Broadway's and add
the origin offset (124.67958, 312.67505, −0.00890). Carry the local terrain heights
through this short baseline without a separate geoid correction. For each link,
undo the levelling and height shifts on both ends. With query and reference bases
`Bq` and `Br`, vertical offsets `hq` and `hr` as three-vectors, rotation `L` and
translation `t`, the mobile-to-fixed rotation and translation are
`D = Brᵀ L Bq` and `x = Brᵀ (L hq + t − hr)`.

Let `A, P` be the Union rotation and position in the common frame, and `T, y` the
mobile orientation and position. Subscripts 0 and 1 denote the two link indices.
Take just the yaw of `A D₁ T₁ᵀ` as the rotation `R` of the level path. The Broadway
rotation is `R₀ = R T₀ D₀ᵀ` and its position is `P₀ = P + A x₁ − R y₁ − R₀ x₀`.
With the 1.15 m forward grid the persistent Fillmore start predicts
(−31.51, 41.21, 54.80), 1.78 m below terrain. Settled Webster predicts
(112.69, 64.62, 56.83), 18.77 m below terrain. Neither prediction is usable as it stands.

### Does the street slope agree later?

Use the [same low, locally continuous surfaces](#where-does-the-ground-disagree)
on the 90 s and settled Broadway scans. Keep 1,292 of 3,356 mutual pairs for fitting.
Centre the vertical correction on the negative median signed terrain residual.
Fit the terrain residuals with SciPy `least_squares`, Cauchy scales 0.35 m then
0.11 m, at most 80 evaluations each, carrying the first answer into the second.
Allow ±12 m east and north, ±4 m about the vertical correction and a left-applied
rotation vector bounded at ±8°, ±8°, ±12° about the site axes. No track, building
overlap or crossing enters the fit. Score all 2,201 continuous samples from the
480 s and 960 s pair without further adjustment.

| Union starting point                                  | Paths | Within 0.20 m at Broadway | Absolute p95 (m) |
| ----------------------------------------------------- | ----: | ------------------------: | ---------------: |
| Fillmore, persistent or settled, except reverse 40 cm |    14 |                     2,194 |            0.070 |
| Fillmore, persistent, reverse 40 cm                   |     1 |                     1,802 |            0.337 |
| Fillmore, settled, reverse 40 cm                      |     1 |                     1,729 |            0.389 |
| Webster, settled                                      |     8 |                   648–738 |      1.765–2.813 |
| Webster, persistent                                   |     8 |  Outside the terrain grid |                — |

As a control, run the same fit from the four earlier Broadway starts without
the drive. The settled and persistent Steiner starts give 744 and 814 matches,
and the corresponding Fillmore starts give 617 and 648. This is evidence about
the starting region and the local fit. The grid, reused scans and search bounds
limit the comparison. A path outside the grid has no score.

Keep the 1.15 m forward path from persistent Fillmore for the remaining checks.
All 1,292 fitting samples were within 0.20 m, with p95 0.063 m. The later samples
cover locally continuous surfaces only. The broader Gerardus ground test below
still fails.

### Would Gerardus accept this placement?

I ran `EvaluatePose` on a disposable copy of the Broadway Arrow bundle with
Gerardus `0.2.0+07ba6ee39561`. I also refined the candidate separately on the
persistent and settled scans. The later scans used each resulting placement
unchanged. Pairs give ground p95 and façade p75 in metres.

| Placement                  | 480 s         | 960 s         |
| -------------------------- | ------------- | ------------- |
| Drive and local terrain    | 0.246 / 0.345 | 0.241 / 0.332 |
| Refined on persistent scan | 0.254 / 0.172 | 0.242 / 0.163 |
| Refined on settled scan    | 0.250 / 0.166 | 0.241 / 0.168 |

Translation remains weak in the horizontal plane despite rank six. Running
`Register` from the terrain candidate with the [same seeding](#which-junction-fits-the-december-recordings)
failed in all four cases. The two radii distinguish the service default from the
5 m Visualiser search. These calls ran offline.

| Search radius (m) | Scan       | Ground p95 (m) | Separation | Seed agreement |
| ----------------: | ---------- | -------------: | ---------: | -------------: |
|                30 | Persistent |          0.236 |      1.012 |           0.75 |
|                30 | Settled    |          0.238 |      1.006 |           0.00 |
|                 5 | Persistent |          0.279 |      1.001 |           0.00 |
|                 5 | Settled    |          0.237 |      1.042 |           0.00 |
|          Required | Both       |         ≤ 0.20 |     ≥ 1.25 |         ≥ 0.80 |

Of the [46 repeated wall patches](#do-repeated-vertical-surfaces-distinguish-the-december-sites),
4 of 19 testable patches passed for the terrain candidate and 4 of 20 after
persistent refinement. The passing normals all lie within 90–120° modulo 180°.
Moving the placement by 1 m in eight directions gave up to three agreements.
Of [63 kerb stations](#which-kerb-steps-have-independent-support), 13 and 12
respectively were testable. Two and one repeated in both street scans. **None**
also agreed with the aerial step. One shifted terrain control gave one agreement.
We still need controls across the slope as well as along it.

### Are the remaining boxes moving vehicles?

Keep all 14,945 rotations of the fixed Broadway export. Use the
[same height and inset tests](#what-happens-before-the-recording-ends).
At the terrain candidate, 54 observed and 38 of 11,205 coasted boxes flagged.
Only one observed centre crossed the 0.501 m screen (`1hj`, 0.537 m at
1,493.608608 s). No coasted centre did. The 38 predictions comprised 27 for
`b` from 1.0992 to 6.8992 s and 11 for `1go` from 1,493.9086 to 1,494.9082 s.
Persistent refinement added one observed box for `b` and left 38 predicted flags.

Repeat the [packet assignment check](#do-the-union-boxes-contain-returns-inside-the-footprint)
for the 54 observed boxes in 47 rotations. All assignments reproduced from 396,710
foreground identities across 4,628 packets, as did all 218 stored unassociated
clusters. Maximum coordinate discrepancy was 0.00382 mm. The footprint column
omits the common `datasf:ynuv-fyni/201006.` prefix. Counts are per observation.

| ID    | Footprint | Observations | Members | At least 0.50 m inside | Affected observations | Maximum depth (m) | Time of maximum (s) |
| ----- | --------- | -----------: | ------: | ---------------------: | --------------------: | ----------------: | ------------------: |
| `b`   | `0013929` |           31 |  12,980 |                      0 |                     0 |                 — |                   — |
| `1fu` | `0016969` |            2 |     739 |                      0 |                     0 |                 — |                   — |
| `1hj` | `0023754` |           14 |   2,389 |                    227 |                    12 |             1.431 |        1,493.608608 |
| `1go` | `0019313` |            1 |     584 |                      0 |                     0 |                 — |                   — |
| `1fr` | `0016969` |            6 |   3,781 |                      5 |                     3 |             0.666 |        1,494.508203 |

**Opening seconds.** Extend the check to all 35 observations of `b`, including
the four whose boxes did not flag. None of 15,172 assigned members reached the
inset. Within the original outline at parcel `SF0562003`, 426 reached up to
0.375 m inside. Refining on the persistent or settled scan changed this to
493 at 0.461 m or 490 at 0.454 m.

In sensor XYZ, **all 426** had a neighbour within 0.10 m in each of the 90,
480 and 960 s scans. They span all 35 observations but map to just 43, 43 and
39 distinct nearest points respectively. None repeated within 0.30 m in the
sparser settled background alone. Moving the queries 1 m either way along each
sensor axis gave at most 24 of 426 matches within 0.10 m in both later scans.
Across the whole track, 14,505 of 15,172 members repeated within 0.10 m in all
three scans. The pattern strongly suggests stationary surfaces entering a track
at start-up. It cannot locate the ground-floor wall or rule out mixed returns.

**Closing seconds.** The other 23 observed flags start at 1,493.008803 s.
The [stable-beam comparison](#what-happens-before-the-recording-ends) gives median
absolute range changes of 0.012, 0.080, 0.160, 0.320 and 1.264 m at about
1,490.009, 1,492.009, 1,493.009, 1,493.609 and 1,494.809 s. In VelocityVisualiser
I reopened the original replay and inspected displayed frames 27, 14,945, 14,981
and 14,995 of 14,995. The single visible car label at 14,945 gave way to labels
across both frontages at 14,981, still present at the end. This agrees with a
moving sensor. It gives no exact cut time. The native view shows the raw run.
The offline transform was never installed there. Refreshing Records at Broadway
at Steiner (`80858-0cf9`) returned no records.

Keep both surveys out of the public list pending independent uphill and downhill
kerbs, non-parallel wall faces and ground heights. Check the low frontage at
`SF0562003` and the opening at Union parcel `SF0540018`. Establish stable time
bounds from measured scene motion before using a fixed placement at either end.

### Inputs for the linked drive

The [fixed recording receipts](survey-crosswalk-inventory.md#frozen-inputs-for-the-street-tree-comparison),
[site bundles and starting poses](#frozen-december-inputs-and-poses) and
[later scans and terrain](#repeating-the-comparison) apply throughout.
The drive used part 000010 of `2026-12-10T005952Z-f1ab9fb8-4f98-4afc-8e0b-2cb1b138737e`,
1,859 accepted rotations from 2,768.070985 to 2,956.973410 s on the recorded
route clock. Use the existing `december`, `grid-40`, `grid-85`, `grid-115`,
`vertical` and `links` JSON files under `config/experiments/route-slam/` at
`b0c6a7d92b4c5b75b4c22c4c1a7b3434654a7ca8`. This comparison reads their existing
outputs. It changes no tracker tuning.

| Input                       | SHA-256                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| Drive part                  | `beb68a14b81b3011deefe86126d1ba011743f7a2053a154760d5f9acfdd8b203` |
| Start link                  | `50120cd7ba64eeb6518d22f29d0477a6e3bf19133913ce73b7c824fc2b3f78ce` |
| End link                    | `b21b22c8fbf535940b26a4fa671426b672c128865ed25c9ddd64e3d6e8034d35` |
| Vertical paths, 40 cm       | `3bfb9079bb8518762cfe97a8480e51bc35e3066eb062adac31b4b5f4f7307130` |
| Vertical paths, 60 cm       | `1f1aaf236b150081fceca895d5f7325691e7e0d1ca90b04ed2df3d2e30e352c6` |
| Vertical paths, 85 cm       | `105729e6bb648b03b027a8e21040a578aa9c781f7febeddb536b58e9aa16a32c` |
| Vertical paths, 115 cm      | `42db5b09eaed79c3c18db2a1db92513fcd6b3b820855ec122c67312b1e3f73cc` |
| Union site protobuf         | `c6ca850d92fdbdae4f7c752e69e77fbc9ee5357cc6b0fff1fde59906e7976701` |
| Broadway site protobuf      | `92a041cd31fd0eed106692f60fdecc4315d5de2dd9d4900cf7bde1e01ddafb27` |
| Broadway 90 s XYZ           | `84c389890c5903f9490e566ccb5d8079e7ce01894d0b742e71b6ff98ede5949c` |
| Broadway settled XYZ        | `6b3554a1e4b5e1dacf3de941c7b0300bb8ffb5e2374d128f234c2f141c57dd29` |
| Offline Gerardus executable | `6f07e21b7f71f0180ffba78079e673222f277dfbf1b9934fcf7de74776cd5209` |

These transforms take `sensor/hesai-pandar40p` to `site/808580cf9` in metres.
Digits identify the computations and imply no corresponding survey accuracy.

| Offline placement     | East, north, up                        | Quaternion x, y, z, w                                            |
| --------------------- | -------------------------------------- | ---------------------------------------------------------------- |
| Terrain               | −26.98348559, 42.24165058, 59.27403005 | 0.015406626632, −0.076754014415, −0.658553308301, 0.748451065370 |
| Persistent refinement | −27.14090867, 42.22794501, 59.24215726 | 0.014961357138, −0.076512603648, −0.660329386956, 0.746918389115 |
| Settled refinement    | −27.15442528, 42.22428355, 59.25449839 | 0.015053175148, −0.076413315239, −0.660847692128, 0.746468174125 |

Broadway run `c6b6178e-0cb2-4d6a-bd36-95c64b42c92a` starts at
`1796865680862127330` ns. The stride-one export used
`caa4b62dc2e64b50ee936a5b78a371aaca729594` and tuning SHA-256
`74bd4288c9b820a47572d578a3836fb07259f01d9918d2467d01e7e1dfad8d2b`.
The native replay includes another 50 background frames. The Visualiser build
used `d375370784d3ea6d65a08e5c3eac00c3592c8aa7`, the same tree as
`5da9c91e444af8086b7fb385e094294f91ee617f`.

## Does the side view settle the Union frontage?

**Keep the corner of parcel `SF0540018` on the field list.** On 30 December 2026
I followed the [61 assigned returns on `z3`](#do-the-union-boxes-contain-returns-inside-the-footprint)
from the drive into the site and a second, tilted departure. The departure gives
a view 28° round the corner. Its apparent agreement with the neighbourhood
deteriorates at the height of the disputed returns. A ray passing through this
region could miss a post or pass through glazing.

Check the [0.49 m of rounded frontage](#where-do-the-sightlines-meet-the-mapped-outline)
from 0.19 to 1.04 m above the mapped base at the Fillmore candidate. Include
the adjoining surfaces and the actual kerb and ground level in the same survey.
This is a search area. Neither the wall position nor the recording location
has been accepted.

### How much of the corner can each pass see?

The table uses forward trajectories. The angle is the change in viewing direction
to the mean of the 61 returns, relative to the fixed sensor. The two medians are
distances in metres from repeated fixed points to the nearest mobile return.
The second uses only points at the disputed heights. The last two columns count
how many of the 61 returns have a nearby beam continuing another 1–35 m. Multiple
points can share a beam. None of these counts measures independent vehicles.

| Drive and index | Route time (s) |  Angle | Local median | Low median | Within 10 cm | Within 5 cm |
| --------------- | -------------: | -----: | -----------: | ---------: | -----------: | ----------: |
| Steiner 1160    |   2,885.972244 |  5.57° |        0.130 |      0.232 |           61 |          19 |
| Steiner 1200    |   2,889.972245 |  4.48° |        0.090 |      0.107 |           57 |           0 |
| Steiner 1240    |   2,893.972247 |  4.45° |        0.107 |      0.145 |           60 |           0 |
| Steiner 1280    |   2,897.972638 |  5.15° |        0.107 |      0.111 |           57 |          55 |
| Steiner 1320    |   2,902.072437 |  8.58° |        0.122 |      0.224 |           61 |          40 |
| Steiner 1360    |   2,906.072875 |  3.35° |        0.177 |      0.358 |           61 |          60 |
| Tilted 140      |      14.881294 |  4.16° |        1.491 |      1.161 |           13 |          13 |
| Tilted 160      |      16.981210 |  4.02° |        0.419 |      0.447 |           25 |           5 |
| Tilted 180      |      18.980828 | 28.10° |        0.143 |      0.673 |           17 |           7 |
| Tilted 200      |      20.980733 | 57.71° |        0.730 |      1.312 |            0 |           0 |

At 10 cm, 57 members had a longer sightline in all six arrival sweeps. These
views are close to the fixed direction. Two lose all matches at 5 cm. At index
180 on departure only 10 distinct beams account for 17 members. Of the 890 low
comparison points just 260 had a neighbour within 0.20 m. At 200 no candidate
beam passed within 10 cm, even before testing for a longer range. Missing coverage
does not tell us whether the wall is solid.

Repeating the calculation with the reverse trajectories gave the same 10 cm
member counts except at index 180, which rose to 18. The local median there
changed from 0.143 to 0.144 m. Both directions use the same observations.
Occlusion, sampling and relative placement all affect the distances. This check
cannot distinguish those effects or provide independent site control.

### Repeating the side-view check

Use the [December inputs](#inputs-for-the-linked-drive) and the first saved
sweep of `preceding` for the tilted departure. The two links match the Union
recording at 98.57% and 63.83% respectively. Use indices in the accepted rotation
arrays. The sweeps are a targeted sample from the approaches, selected after
checking visibility. Keep each trajectory within its own continuous leg.
The drives use separate elapsed clocks.

1. Use `stream.points` and the interpolation in `probe.sample_cloud` for the
   sampled rotations. Interpolate each beam origin between the same two sensor
   positions, using the channel firing time clamped to the rotation. Apply the
   motion relative to the linked sweep and then the link to the fixed sensor.
2. Use the upright reference basis and height from the Steiner end link to
   select returns in both clouds. Keep 3–40 m range and 0.6–12 m above the
   reference plane. Exclude a horizontal radius of 6 m around the mean of the
   61 members. Use the 0.20 m lattice on the remaining sensor coordinates and
   `links.align` from zero residual translation and yaw against `links.surfaces`
   of the persistent Union scan. Apply the correction to both origins and points.
3. For the local comparison use 480 s points 1–5 m horizontally from the mean
   with a 960 s neighbour within 5 cm in 3D. This gives 3,060 points, of which
   890 fall between the lowest and highest member in sensor Z. Count the nearest
   neighbour once per fixed point. These comparisons share surfaces and need
   no site transform after the original member selection.
4. For each member, project onto each beam from its interpolated origin. Keep
   positive projections within the stated perpendicular tolerance and endpoints
   at least 1 m and at most 35 m farther along the beam. Count a member once
   per sweep and tolerance.

The [frozen fixed scans](#repeating-the-comparison) and
[persistent Union fit](#frozen-december-inputs-and-poses) are unchanged.
Use the `december`, `road-motion` and `links` JSON files in
`config/experiments/route-slam/` and the
named functions in `tools/route-slam/` at `a475318d1b389bd139c1ac50ec77ad474e091cc4`.
I checked these against the local implementation used for the comparison. The
sweep decoder, interpolation, lattice and alignment agree. The departure used
capture `2026-12-10T021706Z-673e40cf-ffd4-485e-b16a-3b681355fedb`.
These are the additional SHA-256 fingerprints.

| Input                                      | SHA-256                                                            |
| ------------------------------------------ | ------------------------------------------------------------------ |
| Packet-verified member archive, key `z3`   | `4e335747e40162c5026f4010070d5e84c4d5b7e67c5e4d055514480de084b1b1` |
| Steiner raw trajectory and sweeps          | `91da07611b2be7e85692660c2c9889b2e0b20ae39a38fee9321fcbe0050cd684` |
| Tilted departure raw trajectory and sweeps | `175e03d18055ed5aea737f43f9fecaee5e5f6dd9feca0e0896fe1cb5237d6a30` |
| Tilted departure start link                | `e948d5193ac4c0b76a87d5cc7c510cff4fe0de639ffc69a0ce5aa62c53694754` |
| Departure part 1                           | `58c701661593832e6a923c1a91743d3eada8a825500e72b1a7bcf4f4cc66f54b` |
| Departure part 2                           | `27464e9b0d0c61502c5047f958f38038909af24374a7bf5412d69c1cad386e21` |
| Departure part 3                           | `3a540aecf3c044020c064451b074a636bbd19b5ecc45e7abe00c3d007db590b1` |

## Which junctions fit the city grades?

**Check Fillmore first on Union and Steiner first on Broadway.** On 30 December
2026 I compared the slope of each approach with San Francisco Public Works'
[grade sheets](https://bsm.sfdpw.org/subdivision/keymap/keymap.aspx).
The recorded ground rises east from Union. The block east of Fillmore rises
towards Webster, where the following block falls towards Buchanan. The
southern approach also favours Fillmore. The western approach fits Webster
better. Keep both capture names and both registrations on hold.

### Comparing the same returns on Union

The table gives outward grades in per cent. A positive number means uphill
away from the junction. The last column gives the root mean square vertical
residual about the fitted plane, rounded to millimetres. It measures local
scatter only. Each row uses the same returns for all three estimates.

| Side  | Centres | Fillmore sheet | Fillmore persistent | Fillmore settled | Webster sheet | Webster settled | Scatter (mm) |
| ----- | ------: | -------------: | ------------------: | ---------------: | ------------: | --------------: | -----------: |
| East  |      13 |          +1.45 |               +1.66 |            +1.71 |         −1.45 |           +0.76 |           64 |
| West  |      95 |          −3.52 |               −2.79 |            −2.85 |         −1.45 |           −1.90 |           35 |
| South |     140 |         +14.55 |              +14.24 |           +14.17 |        +17.45 |          +14.91 |           31 |
| North |       8 |          −8.36 |                   — |                — |         −8.00 |               — |            — |

The northern points cover just 1.61 m. Webster's persistent hypothesis
(`h6`) provides no southern or northern centres, and only three eastern
ones over 1.04 m. Its 29 western centres give −2.62%. Including it in the
common comparison would leave neither the east nor the south testable.
The [terrain comparison](#where-does-the-ground-disagree) includes all
four hypotheses.

The east result is fragile. Widening the strip from 4 to 5 m either side
gives 26 common points. The three grades in table order become +1.33%,
+1.39% and +0.44%. At 3 m only six points remain. The south and west
preferences persist at both widths. As a check on tilt, adding the signed
east and west grades approximately cancels a uniform pitch along Union.
All three sums are near −1.14 percentage points, against −2.07 at Fillmore
and −2.90 at Webster. The street grades describe whole blocks. The short
patches cannot locate a corner or settle the [opening at
`SF0540018`](#does-the-side-view-settle-the-union-frontage).

### Testing the Broadway starting point

All three [placements from the linked drive](#inputs-for-the-linked-drive)
put the steep rise on the east and much flatter ground on the west.
These are variants of one starting point. The table compares their common
centres with the grades at Steiner. The last column shows the contrasting
pattern one block east at Fillmore.

| Side  | Centres | Steiner sheet | Terrain | Persistent refinement | Settled refinement | Fillmore sheet |
| ----- | ------: | ------------: | ------: | --------------------: | -----------------: | -------------: |
| East  |     134 |        +15.03 |  +15.68 |                +15.60 |             +15.61 |          +2.42 |
| West  |      91 |         −0.97 |   −0.17 |                 −0.10 |              −0.11 |         −15.03 |
| South |     264 |        +18.10 |  +17.23 |                +17.21 |             +17.17 |          +2.26 |
| North |     184 |        −17.82 |  −15.63 |                −15.63 |             −15.59 |         −24.00 |

Across all three widths and placements the east grade ranges from +15.57%
to +15.71% and the west from −0.30% to +0.01%. The north differs from the
Steiner sheet by more than two percentage points at 4 m. The original two
Steiner fits each lack both western and southern points. Both original
Fillmore fits lack western points. None provides a competing four-sided
comparison. The [failed registration and kerb checks](#would-gerardus-accept-this-placement)
still apply. Measure the kerbs across the slope, the corner at `SF0562003`
and a second façade on a different axis, with heights on both sides.

### Repeating the grade check

Use the [frozen scan and pose identities](#frozen-december-inputs-and-poses)
and the [two later scans](#repeating-the-comparison). I checked both kerb
control file hashes, the four scan hashes and all eight starting pose hashes
against those records. Reuse the 652 and 2,201 continuous patch centres from
the 480 and 960 s comparison, before subtracting terrain height. No pose
was fitted to the sheets.

In each fixed control file take the `city_streets` features incident to the
node below. The node is the origin. Use the horizontal chord towards the
other node as the outward axis, reversing a line that ends at the junction.
Use the nearest cardinal direction to name the side.

| Junction          | Node       |
| ----------------- | ---------- |
| Union–Fillmore    | `26667000` |
| Union–Webster     | `26666000` |
| Broadway–Steiner  | `26671000` |
| Broadway–Fillmore | `26670000` |

Keep centres 12–40 m out and at most 4 m from the axis. Intersect the
centre indices across each table's three placements per side. Repeat
with 3 and 5 m half-widths. For each pose fit site height by ordinary
least squares on outward and lateral distance and a constant. Multiply
the outward coefficient by 100. Report a grade only with full rank,
at least ten centres and at least 8 m of longitudinal spread. These
are diagnostic cut-offs. The centres share neighbourhoods and may
include raised surfaces. The checks establish neither survey accuracy
nor present-day paint extents.

Read magnitudes from the printed percentages and signs from the direction
of increasing junction elevation. Use no absolute height from the sheets.

| Public Works grade sheet                                      | Historical check or revision | TIFF SHA-256                                                       |
| ------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------ |
| [022](https://bsm.sfdpw.org/subdmap/subd/Key_Maps/022_gm.tif) | June 1971                    | `94fbd93a7105594eeb07a001428a03a952d3d146f87fb8566f89b8cc7983a7f3` |
| [030](https://bsm.sfdpw.org/subdmap/subd/Key_Maps/030_gm.tif) | June 1977                    | `a98f3842fa48e19b99355bf36e98ebd85302cbdbff8b68d7361a4fa3bd3ecd76` |
| [031](https://bsm.sfdpw.org/subdmap/subd/Key_Maps/031_gm.tif) | November 1977                | `03cc2c29204427ea665527787310f36a91235e6b08f1206fab4c89da473303b7` |

## Does the aerial survey cover the Fillmore kerb?

**The 2025 flight reached the proposed sensor location, but missed the
repeating kerb section.** The earlier [Webster crop](survey-crosswalk-inventory.md#september-2025-airborne-reference-check)
stops about 108 m east of the sensor under the Fillmore hypothesis.
On 31 December 2026 I checked that hypothesis in its own part of the tile.
A separate test at Broadway found that the apparent agreement over ten
metres breaks down on the northern half.

Keep Fillmore first on the Union field list. Keep the recording name
Union–Webster. Neither site has an accepted registration or a published
scene. I changed no pose, street mark or lane.

### What repeated in the two street scans?

I used the [eight fixed placements](#frozen-december-inputs-and-poses)
and the [three Broadway placements from the drive](#inputs-for-the-linked-drive).
In each case I kept the transform unchanged at 480 and 960 seconds.
I tested longer sections than the [one-metre station check](#which-kerb-steps-have-independent-support).
The positions count separate fits of the same returns. They are not
independent observations.

| Position                                      | Sections tested | 2023 airborne steps | Street steps at 480 / 960 s | Repeated street sections | All three agree |
| --------------------------------------------- | --------------: | ------------------: | --------------------------: | -----------------------: | --------------: |
| Union–Fillmore, persistent                    |              28 |                   5 |                       1 / 3 |                        1 |               0 |
| Union–Fillmore, settled                       |              28 |                   5 |                       1 / 2 |                        1 |               0 |
| Union–Webster, persistent                     |              18 |                   3 |                       0 / 0 |                        0 |               0 |
| Union–Webster, settled                        |              17 |                   3 |                       1 / 1 |                        0 |               0 |
| Broadway–Steiner, persistent                  |              13 |                   5 |                       1 / 0 |                        0 |               0 |
| Broadway–Steiner, settled                     |              13 |                   5 |                       0 / 0 |                        0 |               0 |
| Broadway–Fillmore, persistent                 |              26 |                   3 |                       0 / 1 |                        0 |               0 |
| Broadway–Fillmore, settled                    |              24 |                   2 |                       0 / 0 |                        0 |               0 |
| Broadway–Steiner, drive terrain               |               9 |                   2 |                       1 / 1 |                        1 |               0 |
| Broadway–Steiner, drive persistent refinement |               9 |                   2 |                       1 / 1 |                        1 |               0 |
| Broadway–Steiner, drive settled refinement    |               9 |                   2 |                       1 / 1 |                        1 |               0 |

Use the [fixed controls and 3DEP digests](#inputs-for-the-kerb-and-wall-checks)
and the [longer kerb sections](broadway-franklin-placement.md#which-controls-constrain-the-horizontal-fit)
with the following scope. Include DataSF `emxt-b6yg` line strings with
either end of the initial segment within 45 m of the proposed sensor.
Keep airborne class 2 with flag mask 12 clear within 60 m on each horizontal
axis. Use street points within 0.32 m of bilinear terrain. Test both sides
of the line out to 1 m. Require the [step test](beach-buchanan-drive.md#kerbs-independent-of-the-fit)
to pass separately, with matching signs and offsets within four 35 mm
increments of each other. Offsets are positive left of the stored direction.

**Union.** At Fillmore, line `5106`, zero-based vertex 48 starts a
9.851 m section at (−74.2887, 38.1983) in site metres, heading south.
This is a different line from `5106#2` above. The persistent placement
gave steps of −132 and −125 mm at offset −0.315 m. The settled placement
gave −123 and −119 mm at −0.245 m. At these fixed offsets the 2023
airborne steps were only −25 and −9 mm. The initial plane mean squared
error was 0.000882 m², below the required 0.0012 m². Even the repeated
street signal depends on length. In the first half the best persistent
offsets move to −0.630 and −0.595 m. The second half has only 16 and
17 retained street points.

**Broadway.** Check DataSF `5084#2`, vertex 174. It starts at (−48.8287,
46.8235) in site metres and runs north for 9.975 m. Both drive refinements
put a step at +0.315 m in both windows. With the settled refinement,
the apparent agreement at that offset depends on which half one checks.

| Part          | Airborne, 480 s, 960 s retained points | Airborne plane error (m²) | Airborne rise (mm) | Street rises (mm) |
| ------------- | -------------------------------------- | ------------------------: | -----------------: | ----------------: |
| Whole section | 1,181 / 258 / 230                      |                  0.001134 |                 87 |           88 / 85 |
| Southern half | 634 / 218 / 196                        |                  0.000927 |                 86 |           86 / 83 |
| Northern half | 575 / 62 / 41                          |                  0.000897 |                 85 |         215 / 198 |

These fixed-offset estimates describe the disagreement even where the
test fails. None of the three airborne fits meets the initial plane
error threshold. The last street sample also falls short of the required
support. Each half retains the usual 0.10 m margin at either end, so
counts overlap near the middle. Check both ends and an independent
perpendicular kerb alongside the two façade controls.

### Where did the 2025 flight see the street?

I screened the [NOAA Bay–Delta tile index](https://www.fisheries.noaa.gov/inport/item/80225)
against the two candidate sections. At Broadway the nearest indexed polygon
was about 85 m from the section. At Union the whole segment is inside the
tile bounds. A bounding polygon gives no guarantee of returns.

I read [tile 20250927_00131168](https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/14673/zone_3/20250927_00131168.copc.laz)
under CC0 1.0 with laspy 2.6.1 and lazrs 0.7.0. Both reads returned
161,144 points, including 33,659 non-withheld class 2 returns. Ground
GPS times span 31 August to 27 September 2025 UTC. I used the measured
heights on NAVD88. The query used EPSG:6339 bounds (549646, 4183405)
to (549726, 4183485) m. Transform to EPSG:6318 and then the site's
GRS80 axes. For this coverage check subtract the nearby Webster
2010–2025 horizontal displacement of −0.286 m east and +0.440 m north.
The displacement is a local approximation. I did not fit a shift to
the LiDAR.

Of the 28 Fillmore sections, 21 had ground returns in the test strip.
Only `5066` at vertex 72 passed the airborne step test. Neither street
scan showed that step. At `5106` vertex 48 there were **zero** ground
returns in the strip. The closest ground point was 1.90 m from the
segment. The nearest to the street returns in the strip was over
1.4 m away in each window and placement. A new crop of the same flight
cannot resolve that step.

Across the crop, airborne ground minus the one-metre terrain grid had
5th, 50th and 95th percentiles of −0.137, −0.108 and −0.083 m. With the
persistent placement, the two street windows had 13,750 and 13,456
returns within 0.18 m in plan of a ground point. They matched just 4,565
and 4,596 distinct aerial returns. Street minus airborne median height
was +0.115 m in each window. Street samples include raised objects.
Keep these differences as observations and leave the site height alone.

For a repeat query check the 19,986,777 byte object against ETag
`4d11ce187200819da595657a0b544365-3`. Read all octree levels with
`CopcReader.query` and the bounds above. SHA-256 of the returned rows
in query order, with x, y, z, classification, withheld, intensity and
GPS time as little-endian float64 values, is
`cd3ee5fda2e7a32cfb1da4e278597efbbe23a8f3ddd1aff7afad07460d0c9723`.
The tile index SHA-256 is
`8953b7eba276c3940c9ed0712953b072813adcf85731f2ca0dfb4e3bde4c1a5d`.
The [NOAA HTDP](https://geodesy.noaa.gov/TOOLS/Htdp/Htdp.shtml)
Webster receipt SHA-256 is
`8bc8122800142a2f05a3dacff07498b135a4f019d334ce77594bcb5e2cd2de64`.

## What did the same beams see at Union?

**Check both the low frontage and the edge above it.** At the Fillmore
candidate, every disputed direction on `z3` repeatedly reached more than
a metre beyond the mapped outline before and after the event. Higher up,
the scanner repeatedly saw a much closer surface. The two heights favour
different candidates when compared with city footprints. Neither comparison
locates the sensor.

At parcel `SF0540018`, check the [rounded corner](#does-the-side-view-settle-the-union-frontage)
from the side. Include any glazing, recess, posts and overhang, the kerb
and a separate height reference. Look especially between 2.5 and 3 m
above the mapped base. Retain the [independent kerb check](#does-the-aerial-survey-cover-the-fillmore-kerb)
and both street names in the search. I left the recording name, registration,
crossings and lanes unchanged.

### Five observations in VelocityVisualiser

On 31 December 2026 I opened the [Union recording](survey-crosswalk-inventory.md#frozen-inputs-for-the-street-tree-comparison)
in an isolated copy of the run database. The build at
`59e93fb1b044deac1d29115c77566eb8e0486dfe` had the same visualiser sources as
`53e04cce058e6fae5aae15cfcdb255924945010b`. **Use current replay for labels**
identified run `4626e162-12f6-4999-9f85-26e6399ff387`. The Inspector reported
no recorded clip binding. Align attributed the cell to the capture name.
Refreshing Records on Arrow returned **None for this site**.

In the Inspector I stepped through the five capture times below.
The [packet assignments](#do-the-union-boxes-contain-returns-inside-the-footprint)
identify the object as `trk_72543420-6a7a-4c33-9e81-7c30a6cd6f5a`.
Use those assignments for membership. The track selected in the Inspector
was a different object. The last column counts members
at least 0.50 m inside footprint `201006.0012199` at the persistent
Fillmore placement.

| Capture time (ns)   | Assigned | Inside |
| ------------------- | -------: | -----: |
| 1796867972273076330 |      178 |     21 |
| 1796867972373029330 |      171 |     15 |
| 1796867972472977330 |      171 |     13 |
| 1796867972573371330 |      170 |     12 |
| 1796867972672943330 |       30 |      0 |

The cluster measurement times were 51.311–52.244 ms after the frame times.
Searching within 50 ms of each frame found only one matching direction
and range in 720 searches. Even that match came from an earlier rotation.
Within 10 ms of the recorded **measurement** time each member had one
matching raw return on its channel, within 0.0001° and 0.0001 m. Packet
timestamps followed measurement times by 0.019–3.828 ms. These are host
packet times. Individual laser firings occur earlier.

### Can we identify the Union object in the inspector?

**Yes. The recording still cannot settle the junction.** On 31 December
2026 I reopened the run above in VelocityVisualiser at `ef4bc1cbe`.
I selected the cluster under `6f5a car` in the wide view and checked
the full track and run IDs in Track Inspector. They matched the packet
assignments at all five timestamps. The inspector still reported no
recorded clip binding. Align took the cell from the capture name.
Refreshing Arrow returned no registration.

To repeat the selection, pause and click the elapsed time twice to show
frame numbers. Seek to **F6407 of 16662**. Zoom out to include the
points about 24 m along the negative Y axis, near (−3.5, −24.1) m in sensor XY.
Check the full ID above after clicking. Step forward to F6411 and compare
each timestamp with the table. These are source frames 22991–22995.
Selecting this track identifies the series to inspect. It does not turn
the tracker's car label into a physical identification.

I kept the 720 assigned points fixed in sensor coordinates. For each
[frozen Union transform](#frozen-december-inputs-and-poses) I checked
all 478 building polygons. Measure the shortest plan distance to an
outline, positive inside and negative outside. Count points at least
0.50 m inside. For the last two columns, follow the same 61 points
selected under the persistent Fillmore transform. Heights are metres
above the bilinearly interpolated 1 m grid with SHA-256
`68bf59b186036440773b6758e4e3f4591baeae6dccef6b3a1d4bba5b370d312e`.

| Placement              | Inside | At least 0.50 m inside | Median signed distance of the 61 (m) | Median height of the 61 (m) |
| ---------------------- | -----: | ---------------------: | -----------------------------------: | --------------------------: |
| Fillmore persistent h1 |    232 |                     61 |                               +0.732 |                       0.476 |
| Fillmore settled h1    |    249 |                     61 |                               +0.769 |                       0.490 |
| Webster persistent h6  |      0 |                      0 |                               −3.451 |                       0.346 |
| Webster settled h4     |      0 |                      0 |                               −0.847 |                       0.479 |

Every interior point at Fillmore belongs to `201006.0012199`. The
settled placements put the disputed group at nearly the same height
despite the different distances to buildings. Choosing the placement
with the fewest overlaps would favour Webster even if the low space at
Fillmore were open. The [linked drive](#does-the-december-drive-locate-both-recordings)
and [approach grades](#which-junctions-fit-the-city-grades) still make
Fillmore the first corner to check.

#### Could the individual beams be reflections?

At both Fillmore placements all five Union cluster means miss the
[Polk reflection test](survey-crosswalk-inventory.md#could-the-polk-boxes-be-reflections).
I repeated it on individual points. Use the
[Union packet assignments](#repeating-the-union-beam-check) and the
[full-rate North Point and Lombard inputs](survey-crosswalk-inventory.md#does-the-polk-pattern-recur-at-these-two-sites).
Take members at least 0.50 m inside the named polygon and between the
lowest ring vertex and the highest plus the recorded building height.
For each point reflect its XY across the first exterior segment's line
on the ray from the sensor. Compare with every other confirmed car or
bus rectangle with zero misses in that native frame. Report the closest
plan distance over the selected points.

| Site and track                            |    Points tested |           Closest box (m) |
| ----------------------------------------- | ---------------: | ------------------------: |
| Union `z3`, Fillmore persistent / settled |          61 / 61 |             30.08 / 30.02 |
| North Point `3`                           |               40 |                      1.33 |
| North Point `1py`                         |              277 |                     10.20 |
| North Point `4q`, `9i`, `fj`, `11k`       | 5, 262, 134, 172 | 10.30, 10.80, 9.40, 10.19 |
| Lombard `8`, `f`                          |        2,211, 42 |               6.38, 18.18 |

These observations lack the simultaneous match at Polk. A different
surface, optical path or untracked object remains possible. The same
test also found matches during likely sensor movement. At Union, 24 of 126
points on `2gy` came within 0.50 m of another box under the persistent
placement and 20 of 118 under the settled placement. Both comparisons
had matches in two of four frames near 1,660 s. Keep the
[late movement](#which-junction-fits-the-december-recordings) outside
the placement evidence.

### What reached the five public sites?

On 31 December 2026 I compared Arrow's site models, street marks,
proposal IDs, paths, profiles and field references with the five
recording reviews. All five proposal lists matched. I compared the public
placement, vector file and replay header for each available site
with `e8a806941267e6cf48f69a5470ed76c179bd2e4c`. All three headers
name stride-two replays. Preserve the separate full-rate inputs for
the point checks.

| Site                   | Proposals | Arrow spans / stripes | Public spans / stripes | Next observation                                                                                                                                                              |
| ---------------------- | --------: | --------------------: | ---------------------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Union, likely Fillmore |         0 |                 0 / 0 |                No page | Check the kerb and two frontage heights at `SF0540018`.                                                                                                                       |
| Broadway–Steiner       |         0 |                 0 / 0 |                No page | Measure the cross-slope kerbs, corner `SF0562003` and a second face on another axis.                                                                                          |
| Embarcadero–Bryant     |        10 |                3 / 21 |                 3 / 21 | Check the [inland ends](survey-crosswalk-inventory.md#did-a-clear-interval-expose-both-inland-crossings-at-bryant) and repeat the 37 m and 25 m exits in independent traffic. |
| Columbus–North Point   |         4 |                2 / 21 |                  0 / 0 | Check the garage opening, kerb cut and southeast approach.                                                                                                                    |
| Lombard–Broderick      |         7 |                 1 / 8 |                  0 / 0 | Check both road levels, the wall at 2525 and canopy clearance at 2601.                                                                                                        |

Both unpublished routes returned HTTP 404 and both cells lacked an
accepted scan. At Bryant the three public paint arrays matched the
reviewed arrays and all three feature and row IDs matched Arrow. Count
eight stripes on the nine-position east North Point span because the
saved pattern omits index 2. The [field checklist](#what-would-settle-the-five-sites)
still applies. I left the capture names, poses, lane decisions and
exports unchanged.

### Did the outline stop the beam?

Use the [two frozen Fillmore poses](#frozen-december-inputs-and-poses).
Keep the same 61 directions under both. Use the [range comparison](#repeating-the-range-check)
with the median azimuth of all 720 assignments to define each revolution.
Take the closest azimuth on the same channel within 0.11°. Use the
full corrected direction of the matched return to compute the [first
intersection with the footprint](#where-do-the-sightlines-meet-the-mapped-outline).
Count a nonzero return once per block and channel. Compare its horizontal
range with the distance to that intersection.

| Period                    | Revolutions | Returns | Within 0.20 m of outline | Over 1 m beyond | Fewest revolutions over 1 m beyond per direction |
| ------------------------- | ----------: | ------: | -----------------------: | --------------: | -----------------------------------------------: |
| 14–1 s before first frame |         130 |   2,983 |                        0 |           2,834 |                                              122 |
| 1–14 s after last frame   |         130 |   2,978 |                        0 |           2,962 |                                              121 |

Both placements gave the same counts. The last column requires an intercept
within 1 cm of the target in distance along the outline and height above its
base, combined by Euclidean distance. A return can support several directions.
At 0.01° the minima were still 32 and 25 revolutions. In the original comparison
each direction also reached over 0.50 m beyond its **assigned return** on at
least 119 revolutions in each period. These observations argue against a
permanent opaque face across the low sightlines. They cannot distinguish a
recess from transmission through glazing or an incorrect placement.

### Why compare two heights?

At the persistent Fillmore pose the 61 intercepts span 35.336–35.827 m
along the outer ring from vertex zero. Use the unrounded limits. Take all
nonzero returns within 4° of the median target bearing whose intercept
falls on that interval. Use packet times in the two periods above. From
1.1 to 2 m above the mapped base the median horizontal range extended
5.95 m beyond the outline in both periods. From 3 to 4 m it extended
0.46 m. The [480 and 960 s scans](#inputs-for-the-kerb-and-wall-checks)
also showed the upper surface, with medians of 0.447 and 0.453 m from
26 and 27 returns. At 2 to 2.5 m all 25 and 28 returns reached over a
metre beyond the outline. At 2.5 to 3 m only 9 of 19 and 12 of 21 did.
Low returns in those scans often stopped short. These height bands
describe the intercepts, not the heights of the distant returns.

Keep the selected returns fixed across all four transforms. For each
group choose the city footprint with the smallest median horizontal
distance from the points to its outer ring segments. Report unsigned
distances in metres before and after the five observations. The upper
group has 2,730 returns per period. The lower has 3,487 and 3,499.

| Candidate              | Upper footprint | Upper medians | Lower footprint | Lower medians |
| ---------------------- | --------------- | ------------- | --------------- | ------------- |
| Fillmore persistent h1 | 0012199         | 0.325 / 0.325 | 0012199         | 1.031 / 1.030 |
| Fillmore settled h1    | 0012199         | 0.361 / 0.361 | 0012199         | 1.087 / 1.087 |
| Webster persistent h6  | 0021974         | 2.950 / 2.946 | 0015267         | 0.663 / 0.660 |
| Webster settled h4     | 0017779         | 0.996 / 0.995 | 0017779         | 0.137 / 0.135 |

Prefix each footprint with `datasf:ynuv-fyni/201006.`. The selection used
the Fillmore outline. This is a sensitivity check on one patch, with
repeated observations from one sensor. The lower returns could be from a
surface behind the street frontage. Neither height supplies an independent
survey control. The [linked drive](#does-the-december-drive-locate-both-recordings)
still makes Fillmore the first place to check.

### Repeating the Union beam check

Use the [original capture and held-out scans](survey-crosswalk-inventory.md#frozen-inputs-for-the-street-tree-comparison)
and the [angle and firing tables](#frozen-inputs-for-the-north-point-drive).
I verified the extract SHA-256
`adc5ccab04e97786700cb516cb8055ab9a5f06e03c9991a2a98158caca3199ea`.
The clip ID is `4c457c8d-6982-44b8-851c-f01f3bc019f1`. Interface zero
uses nanoseconds. The first data packet is `1796867333872853000` ns and
the replay starts at `1796867333872798330` ns. Use absolute times and
half-open time and height intervals. The 15 s margins around the five
frames include 54,718 packets. The largest host time gap was 24.966 ms.

The replay header followed by the index has SHA-256
`a558e91347816d9bc026353ff4e392e99d67e21dae6e36c7877e4c90b29fbb47`.
The replay used build `caa4b62dc2e64b50ee936a5b78a371aaca729594`,
configuration SHA-256
`247a4a648fa76ddd120d8a0a09a53bf5562571afb7c7777f133cc2121e9bd90b`
and tuning SHA-256
`74bd4288c9b820a47572d578a3836fb07259f01d9918d2467d01e7e1dfad8d2b`.
The assignment receipt SHA-256 is
`15cb9333be9691d517e6f4f15c7218250087611d9623265597d90f51a4339e01`.
Use key `z3` in the [member archive](#repeating-the-side-view-check).
The retained range reader before the clock and window changes has SHA-256
`43d9670cd1673cc8a635e7a38f045b52527a4d6c4892cb995be45c19b8c548e4`.
