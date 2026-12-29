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
