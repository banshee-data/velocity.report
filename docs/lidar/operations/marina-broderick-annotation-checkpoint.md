# Marina–Broderick annotation checkpoint

This checkpoint records revisions 95 and 96 of the 90-second Marina–Broderick point annotation.
It gives reviewers the saved pack, replay, measured changes and cases to pick up next.

- **Status:** Revision 96 saved and verified. Human review is in progress.
- **Related:** [Point annotation](point-annotation-tool.md) and the [point annotation and object dataset plan](../../plans/lidar-point-annotation-and-object-dataset-plan.md).

## Frozen recording and annotation

The source is `20260902T1003_80858-12c_marina-broderick.pcapng`, SHA-256
`1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`.
The 90-second clip requests the half-open interval
`[1788368604626857330, 1788368694626857330)` ns around the featured pedestrian passage.
It includes 17 seconds of lead-in and about 10 seconds after the passage.

| Local artefact              | Identifier                                                         |
| --------------------------- | ------------------------------------------------------------------ |
| Visualiser annotation pack  | `foreground-plus-north-approach-roof-90s`                          |
| Annotation pack SHA-256     | `8669a0dc619f99baa53152e20d61bf616eb5d726e18330a1ddf46608149b9fab` |
| Matching replay             | `marina-broderick-pedestrian-90s.vrlog`                            |
| Original foreground pack    | `foreground-90s`                                                   |
| Label journal revision      | 96                                                                 |
| Label journal state SHA-256 | `1750ea382a16135ca9d314a17604c1659e35945dca241cfd6b7311ab793738dc` |

The pack and replay live in the same evidence directory on the attached LiDAR volume. The
local `north-approach-roof-r95` evidence folder holds `checkpoint.json` with the exact paths,
packet receipts and per-frame audit. The revision 95 receipt is under
`priority-exact-surfaces-follow-up-r94` in the same audit directory.

The original foreground comparison matched all 1,416,075 returns in all 899 rotations.
The replay and annotation agreed on every rotation timestamp and source frame ID. The
recorded execution configuration was compared with `main` at `66e4a5ced`. The comparison
covered 121 settings. The only difference was the `l1.data_source` selector, which was PCAP
for the recording and live in the default configuration.

## Priority foreground assignments

Revision 95 began with the 169 rotations below 98% draft coverage or with at least seven
open foreground returns in the tracker height band. The fixed-surface screen compared
2,350 open returns against the same laser in two later sections of the original capture.
It accepted 29 returns across 21 rotations, each with at least four independent scan
witnesses in each later section. Fifteen extend existing fixed surfaces and 14 map to
four distinct fixed patches. The corresponding proposed masks use the `noise` class.

The moving-object screen compared 30 candidates with original firings, neighbouring saved
masks and the later scene. Six had sufficient evidence. Three belong to cars, two to the
existing cyclist ending in `414bc6b`, and one to a pedestrian. At sample 415 two independent
pavement fits put the added cyclist return 0.279 m and 0.281 m above the road. Two other
candidates recurred on fixed surfaces. Twenty-two lower returns lacked independent clearance.

The 35 added original foreground assignments span 26 rotations. Samples 30, 31 and 34
crossed 98% draft coverage.

## Early roof returns on the north approach

Revision 96 follows an upper row towards the sensor at about 6.5 m/s. Laser 16 saw the row
before the tracker acquired it at sample 112. The neighbouring saved masks already associate
that row with the car ending in `60616103` from sample 113. The annotation extends that same
car identity back to the first independently supported roof return at sample 101.

The packet query matched 1,889 recorded foreground returns and decoded 30,242 other local
returns from 20,165 packets in 112 rotations. Same-laser registrations, saved car anchors
and a comparison with two later intervals supported 33 roof selections across 13 rotations.
Sixteen were original foreground and 17 were capture-only returns. Seventeen other
candidates remained open because they lacked motion support or a saved anchor.

The final save changed 13 proposed masks, including 11 new masks, and retained all 57
human-reviewed masks. Visualiser displayed the car as Car 7, with one selected point at
sample 101, five at 110, six at 112 and 16 at 118. Sample 110 crossed 98% draft coverage.
The checkpoint was left open with Car 7 framed at sample 110 and the replay on the same
frame. The alternate annotation window opened its own picker during the final pack load.

## Coverage and review

| Revision | Assigned original foreground | Open original foreground | Open in tracker height band | Rotations below 98% draft coverage |
| -------- | ---------------------------: | -----------------------: | --------------------------: | ---------------------------------: |
| 94       |         1,405,462 (99.2505%) |                   10,613 |                       1,978 |                                 90 |
| 95       |         1,405,497 (99.2530%) |                   10,578 |                       1,953 |                                 87 |
| 96       |         1,405,513 (99.2541%) |                   10,562 |                       1,937 |                                 86 |

Revision 96 contains 13,805 proposed masks. Visualiser showed 1.55% reviewed across its
full annotation domain, which includes supplemental points. The table measures draft
coverage of the recorded foreground and uses 1,416,075 as its denominator.

## Resume the review

| Samples    | Evidence to resolve                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 61, 65, 67 | These sparse early scans have the highest unassigned share. Compare isolated lower returns with the saved cyclist and the measured road surface. |
| 175–178    | Establish an owner for the separated upper returns beside the saved unknown object.                                                              |
| 396–397    | Check the elevated laser-38 row for continuity through the larger vehicle's occlusion.                                                           |
| 582–583    | Check the lower and elevated kerbside rows for a fixed-surface match or an independently observed moving identity.                               |
| 646–647    | Compare the small open group near the cyclist with the local pavement measurements.                                                              |
| 875–876    | Check the late returns outside the tracker height band against the nearest saved objects.                                                        |

The local checkpoint also lists the held roof candidates individually by sample.
