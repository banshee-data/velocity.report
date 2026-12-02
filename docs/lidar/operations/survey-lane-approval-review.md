# Local Gerardus survey lane approvals

This review covers the 24 survey recordings and the corresponding lane proposals in the
local Gerardus store. It records the evidence used for each approval and the remaining work
at sites with uncertain proposals or incomplete coverage.

## Fit review

The survey review bundle pins each proposal revision to its Web replay, accepted placement
and field inputs. The review checked the exact live row and geometry and confirmed that
the registration was current. Ashbury–Downey's existing lanes were included in the census.
The [lane-field workflow](../../plans/lidar-lane-field-batch-plan.md) describes how clips
produce proposals.

For an approval, two separate stationary windows had to supply uniquely aligned forward
traces spanning at least 80% of the proposed line, with five or more supporting Web track
IDs in each window. Neither window could overlap the proposal's field inputs. A second
check required either an exact geometry match to a half-window fit within 0.20 m or support
from at least six observed marking edges and a measured lateral spread of at most 0.30 m.
These are the screening thresholds for this review. The Web track IDs count support within
a recording and can include fragments of the same passage.

Before saving a qualifying proposal, the review checked the directed line against the
available kerbs and wall geometry and screened for another same-direction proposal sharing
more than a third of its line within 0.90 m. Each accepted geometry was then checked against
the saved Gerardus version and its adoption link. Only travel lane geometry was reviewed.
Posted limits and their dates require separate evidence. A reviewed lane covers its
observed span and direction, including at sites where further approaches need measurement.

## Initial site decisions

The first approval batch saved 37 new lanes at 12 sites. Its read-back of all 24 sites confirmed
48 saved travel lanes, including the 11 existing records at Ashbury–Downey,
and found 94 pending proposals and zero rejected proposals. The pending column
counts proposals requiring a human decision or better evidence. The review
left posted limits unset on the new lane records.

| Site                  | Newly approved | Pending | Remaining review                                                                                                             |
| --------------------- | -------------: | ------: | ---------------------------------------------------------------------------------------------------------------------------- |
| Ashbury–Downey        |              0 |       0 | Eleven previously saved lanes.                                                                                               |
| Haight–Divisadero     |              0 |       2 | Both directions have strong traces in the input window. Seek a separate fit or measured lane edges.                          |
| Pierce–Haight         |              0 |       5 | Check the 1.48 m eastbound Haight proposal for width and lane type. The other four need a separate fit.                      |
| Fulton–Divisadero     |              0 |      11 | Repeat the fit for both streets outside the field input window.                                                              |
| California–Leon Baker |              0 |       3 | Repeat the westbound and eastbound fits beyond the input window.                                                             |
| Broadway–Franklin     |              0 |       9 | Seek a separate field window for both approaches.                                                                            |
| Laguna–Eddy           |              0 |       4 | Find disjoint evidence for the four directions.                                                                              |
| Lombard–Broderick     |              5 |       2 | Check the two westbound centrelines that shifted 0.65 m and 2.69 m across field halves.                                      |
| Marina–Broderick      |              0 |       6 | Revisit endpoints and centreline alignment. The longest linked traces span at most about 5% of the proposed lines.           |
| Marina–Webster–Beach  |              0 |       6 | Revisit extent and placement. The linked forward traces cover at most about 3% of the proposed lines.                        |
| Lombard–Laguna        |              8 |       4 | Confirm the Laguna southbound width. Review the western extents of the three remaining Lombard proposals.                    |
| Columbus–North Point  |              0 |       4 | The separate traces repeat. Corroborate the widths and centrelines with measured edges or another fit.                       |
| Embarcadero–Bay       |              1 |       2 | Add lateral evidence for the two south-eastbound proposals.                                                                  |
| Columbus–Broadway     |              6 |       7 | Confirm width and centreline for the remaining Broadway approaches. The 3.86 m eastbound proposal has 0.62 m lateral spread. |
| Van Ness–Sacramento   |              3 |       1 | Check the northbound proposal whose separate traces cover different spans.                                                   |
| Embarcadero–Broadway  |              0 |       2 | Corroborate the centreline and width on both approaches.                                                                     |
| Franklin–McAllister   |              0 |      12 | Obtain a separate window. Several McAllister traces stop well short of the proposed endpoints.                               |
| Hyde–O’Farrell        |              1 |       4 | Confirm width and centreline for the four southbound Hyde proposals.                                                         |
| Bush–Powell           |              4 |       1 | Confirm the remaining eastbound width independently.                                                                         |
| Embarcadero–Folsom    |              3 |       0 | All three current Embarcadero proposals passed. Folsom Street still needs lane evidence.                                     |
| 1st–Mission           |              1 |       4 | Corroborate lateral fit for the remaining south-eastbound proposals.                                                         |
| Embarcadero–Bryant    |              2 |       2 | Confirm width and centreline for the two northbound proposals.                                                               |
| 3rd–Folsom            |              2 |       1 | Refit the north-westbound proposal with 0.32 m half-window disagreement. Folsom Street still needs lane evidence.            |
| Howard–6th            |              1 |       2 | Confirm width on 6th and review the shorter south-westbound Howard trace.                                                    |
| **Total**             |         **37** |  **94** |                                                                                                                              |

Follow-up fit reviews confirmed at least one saved lane at all 24 sites, with 78 saved
records representing 72 distinct directed corridors. That review bundle kept 59 pending
proposals across 21 sites. Coverage is specific to the observed approach and direction.
Folsom Street still needs lane evidence at both Folsom surveys.

## Provenance

The survey review bundle SHA-256 is
`a0b2ab43c40c70d621f273045ae07d70a9f9989dca0ecb3ca92527444013fd14`.
The evidence stays in the attached LiDAR batch `survey-lane-pilot/20261130T062429Z`,
under `operator-acceptance-20261130T193313Z`. The preflight decision receipt
`review-preflight.json` has SHA-256
`dac5314f61dd0159ea86137536ba387385cc1cd4c8619a49a05f147c684a627b`.
The per-site save receipt `approval-receipt.json` has SHA-256
`f19bc2e7e98e06777eb395a88be7c9ef3b6081f89f10612be35cf698ab680eb0`.
The read-back receipt `final-verification.json` has SHA-256
`7d9aaf155a37c84d083c7d327c6496a0469aa9a8342a70ecdaeabecb99961721`.
Gerardus records the author as `Codex (delegated lane review)`.

The follow-up bundle is `verified/visualiser-survey-review.json` under
`survey-calibration-comparison-20261130T225600Z` in the same batch. Its SHA-256 is
`563590fccede5d8a1d1ef49e8216a7adca098a9c05803ea62daf48a3e25b7bea`.

## Web review status

Open **LiDAR → Lane approvals** at `/app/lidar/lane-approvals`. The view reads the current
Gerardus address from Settings and offers site search and filters for Done, Needs human
review and Rejected. A saved lane and the proposal it adopted appear as one row. Saved
lanes without a current proposal also appear in Done. Failed site requests are visible
alongside the counts. VelocityVisualiser remains the editing surface.

## Lane evidence for a debug view

A lane detail view could show the proposed corridor over observed markings, kerbs and
directional replay traces. Count supporting track IDs and show the span they cover in
each window. Link each window to its capture, placement and time range. Show centreline
shift and width difference for separate fits, and flag conflicts such as a line crossing
a measured kerb. Distinguish a window with too little evidence from a measured conflict.

Gerardus already exposes proposal geometry and summary tags through site GeoJSON.
The [proposal RPC](../../../proto/gerardus/align/v1alpha1/align.proto) also returns
lateral track-density profiles. The review bundle carries the window comparisons and
traces. The Web status view uses GeoJSON today.
