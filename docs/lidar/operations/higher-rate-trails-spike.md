# Full-rate trail playback spike

A local viewer prototype compared held and linearly interpolated box centres using the same
recorded window. This report records its historical results and a numerical recheck on the
refreshed publication.

- **Status:** Playback prototype screened locally. The refreshed clip has a separate numerical comparison below.
- **Plan:** [Higher-rate LiDAR trails](../../plans/lidar-higher-rate-trails-plan.md).

## Inputs and method

For the historical comparison, use the [clip at revision 3b33542c](https://github.com/banshee-data/velocity.report/tree/3b33542c221827dcd95bbe30b270190e3e7bb3e2/public_html/src/scenes/columbus-broadway/assets/clip/part-000)
and its sibling full survey at `assets/part-000`. Read gzipped NDJSON chunks in index order.
Use even ordinals as the decimated control. For each odd ordinal compare the preceding held
position and the elapsed-time linear estimate with the withheld row. Match unique same-ID
tracks across the three frames and use their published box centres. Use the same anchor type,
source, estimate revision and support guards as the A plan. Report nearest-rank quantiles in
metres. For payload sizes retain only frame ID, timestamp and tracks, then gzip each original
chunk independently for each stride. In the local viewer the foreground overlay used the exact
recorded pose and the between-rotation tip was dashed.

The input is the published clip from absolute start `1788380436986210330` ns and source VRLOG
SHA-256 `07875172a384ccc7c28ef46857fc22da45f0013bd6551e3dcfec03d0b9dee07d`. Its tuning hash
is `sha256:c927ea3afe40a1be0fb1812083763d05a37269c7bfe6fe1098f91866fdec570d`.
The probe's gzip counts exclude foreground points and use identical input chunk boundaries
for both arms.

## Comparison

The clip retains 301 frames. Keeping even ordinals leaves 151. The tracks-only gzip comparison
is 317,799 versus 177,333 bytes, a 79% increase for stride 1 on this window. Evaluating at 50 ms
after each full-rate anchor found at least one eligible track in each of the 300 intervals
and produced 11,435 interpolated tips. This is an eligibility check on committed rows.

For the error screen, the target is the omitted tracker row between two same-ID retained rows.
The browser's linear anchor calculation is evaluated at that row's capture timestamp, using
the retained endpoints. Hold uses the earlier endpoint. The probe requires all three positions
to share compatible anchor and continuity information. This test deliberately spans two native
intervals to test reconstruction. The local prototype interpolated only within a single native interval
up to 125 ms.

| Compared rows                      | Paired / withheld | Hold p50 / p95 / p99 (m) | Linear p50 / p95 / p99 (m) |
| ---------------------------------- | ----------------- | ------------------------ | -------------------------- |
| All compatible rows                | 5,643 / 5,792     | 0.120 / 0.827 / 1.945    | 0.014 / 0.391 / 1.137      |
| Compatible rows with speed ≥ 1 m/s | 2,907             | 0.225 / 0.902 / 2.024    | 0.020 / 0.357 / 1.078      |

The remaining metre-scale tail warrants review of the source box centres and ID assignments.
The pairing excludes 149 withheld rows without a compatible triple. The legacy clip has no
per-row observation-support field, so eligibility here means adjacent compatible records with
unknown measurement support. The probe has no building map. The viewer's building mask still
applies when the page supplies one.

The headless Chromium check mounted the viewer against the recorded clip and sought to
2.050 s. A sample box was at 11.86 m east in hold mode and 12.92 m east with interpolation.
The linear view drew an interpolated tip and returned to the 11.86 m recorded pose when the
foreground overlay was enabled. Prototype reader tests covered cross-chunk look-ahead, an unavailable
future chunk and part-end behaviour. Prototype renderer tests covered capture-time weighting, stable
anchors, duplicate IDs, long intervals, coast support, estimate revisions and the building mask.
The locally built prototype page also passed a browser smoke check for the default URL and both spike
URLs. The default loaded the full survey and both spike URLs loaded the same 30 s clip.

## Paired export and outlier review

The opening 30.000747 s of the published stride-two survey and the stride-one clip have the
same VRLOG hash, start time, build, tuning hash and estimator. Comparing every even ordinal in
the clip with the first 151 survey frames gave 151 identical source rotation IDs and capture
timestamps. Within each frame, match the full track payload after removing the export-local
ID, retaining multiplicity. Every payload matched uniquely. The resulting ID pairs gave a
consistent one-to-one mapping across all 200 IDs and 5,843 shared track rows. This verifies
retention at the publication boundary for this window. The largest full-rate interval was
101.968 ms.

At 50 ms after each left endpoint, the tip screen accepted 11,435 of 11,608 left-end track
rows (98.5%) before a building mask. In the separate withheld-row screen, 73 of the 149
unscored rows had no preceding same-ID endpoint and 76 had no following endpoint. Each counted
row had the other endpoint. These counts describe ID presence in the file. All per-row
observation ages remain unknown.

Of the 5,643 paired withheld rows, linear had a larger horizontal error than hold on 725.
Its error exceeded 1 m on 86. A comparison at the filter position gave an error below 0.25 m
on ten of those 86. Two examples provide different tests for an estimator change.

| Capture offset and clip ID | Linear box error | Hold box error | Linear filter-position error | Diagnostic                                                                                                                                                |
| -------------------------- | ---------------: | -------------: | ---------------------------: | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.899934 s, `1d`           |           3.70 m |         3.60 m |                       0.23 m | Published width across rotations 66455–66457 was 1.93, 9.11, 1.75 m. Inspect the cluster and fitted box at the middle rotation.                           |
| 15.699939 s, `1j`          |           1.62 m |         0.12 m |                       1.48 m | Both anchors show a substantial midpoint discrepancy. Inspect the next association and compare its returns before attributing this to motion or identity. |

For reproduction, read odd clip ordinals with a unique ID present in both adjacent frames,
weight the endpoints by the target timestamp, and compute horizontal Euclidean distance to the
withheld row, first for `bx/by`, then for `x/y`. This diagnoses disagreement with a recorded
estimate over a roughly 200 ms bracket. The local prototype evaluates roughly 100 ms brackets.
Neither test observes the true vehicle pose at an intermediate 50 ms tick.

## Recheck on the pre53 publication

At repository revision `c22bd503`, the refreshed Columbus clip has the same start and 301
frames. Its VRLOG digest is `9537dfc4d5b669a6e216d61bc09ec6c7a11b1da525e977f48f86ae812914476d`
and its producer is `8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16`. Running the same prototype
probe on these inputs paired 5,457 of 5,614 withheld rows. Hold and linear p95 were 0.819 m
and 0.305 m respectively, with p99 of 1.548 m and 1.048 m. Tracks-only gzip counts were
311,131 bytes at stride one and 172,029 bytes at stride two. Both runs compare exported
estimates. Differences between runs also include changes to track membership and pairing.
Use the historical source for the local IDs in the outlier table.
[Refreshed clip header](../../../public_html/src/scenes/columbus-broadway/assets/clip/part-000/header.json),
[release and association evidence](student-t-survey-refresh.md).

## Decision and remaining tasks

Keep A opt-in during the proposed port. The shared-export check settles the stride question on Columbus. Use the source
filter record and cluster evidence for the two named outliers and for observation age.
Acquire paired full-rate turn, stop and occlusion windows at other sites, review the gap
and slow-chunk cases, and measure desktop and phone presentation timing before choosing
a default. Source-level verification requires the archived VRLOG and its filter sidecar.
