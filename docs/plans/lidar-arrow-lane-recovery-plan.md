# Recover the survey lanes and protect Gerardus on Arrow

Recover the original street painter decisions, starting with Embarcadero–Broadway.
Make every subsequent decision recoverable even if the production disk or the
Visualiser review machine is lost.

- **Status:** Export guard implemented. The recovery and backup rollout remain proposed. Recovery, deployment and publication are separate operations.
- **Owners:** The Gerardus maintainer owns history and restore. The survey reviewer owns placement, passage evidence and export comparison. The Arrow operator owns backups, alerts and cutover.
- **Related:** [Survey lane exports](lidar-survey-lane-exports-plan.md), [survey review queue](https://github.com/banshee-data/velocity.report/blob/50a01bf7bc1b480ff28bd580cb8a0a8ed74785b9/docs/plans/lidar-survey-lane-review-completion-plan.md) and [local evidence storage](../platform/operations/local-evidence-storage.md)

## What needs recovering

[PR #1594](https://github.com/banshee-data/velocity.report/pull/1594) traced 137 public lane paths.
The archived comparison found 132 missing IDs on 26 of 27 public surveys, including 80
paths with review windows. Refresh those counts before each batch. Keep Ashbury–Downey as
a control. Preserve its additional native marks even where the web scene uses only five.
[Corpus comparison and exceptions](https://github.com/banshee-data/velocity.report/blob/bab49d947b7b65cbcb4d79d6bc20b3411a5ce385/docs/lidar/operations/survey-crosswalk-inventory.md#would-fresh-street-vectors-keep-the-public-lanes)

At Embarcadero–Broadway, both Arrow's native `ListStreetUse` and its site-frame
`street_use` GeoJSON returned three crossing surfaces and zero travel lanes.
The December painter ran against an isolated store. The evidence establishes a
difference between stores. Whether Arrow ever held these revisions remains open.
A nightly copy of Arrow alone would miss work saved only on another machine.
[PR #1616](https://github.com/banshee-data/velocity.report/pull/1616) ·
[Original junction review](https://github.com/banshee-data/velocity.report/blob/bab49d947b7b65cbcb4d79d6bc20b3411a5ce385/docs/lidar/operations/survey-box-lifecycle-audit.md#priority-junction-gap-review)

## Order of work

| Order | Owner and deliverable                                                                                                                        | Stop condition                                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 1     | Survey reviewer freezes the pilot package and records the read-only Arrow comparison.                                                        | Missing WAL, receipt, hash or registration identity.                        |
| 2     | Gerardus maintainer builds the offline import and the survey exporter tests. The Arrow operator prepares the independent backup in parallel. | Unknown dependency, conflicting decision or failed restore of the baseline. |
| 3     | A second operator restores the baseline, rehearses import and undo, then repeats the import on the restored copy.                            | Any unexplained difference, missing evidence or failed undo.                |
| 4     | After separate authorisation, the Arrow operator applies the reviewed pilot and proves recovery from the new independent copy.               | Preserve the previous generation until read-back and the drill pass.        |
| 5     | Survey reviewer repeats the comparison for each remaining site, with separate decisions on history, timing and publication.                  | Hold each unresolved site with the precise missing input recorded.          |

## Step 1. Recover the missing history

Start with a dry run. Keep the public assets pinned throughout. Implement and test
the selective importer in Gerardus and the comparison in velocity.report. The first
deliverable is a reproducible comparison on an isolated copy. A live change requires
a verified pre-change recovery set, a tested undo and a separately authorised window.

### 1.1 Freeze and identify both sides

- [ ] On a current checkout containing [#1618](https://github.com/banshee-data/velocity.report/pull/1618),
      record the commit and set `GERARDUS_URL` to the intended read endpoint. Run the checks
      below. A non-zero exit can mean unavailable data. Record each failed request separately
      from a successful response with missing IDs.
- [ ] For every site, capture both native and GeoJSON results, the accepted scan and record,
      sensor and site frames, model, bundle, matrix, proposal decisions, all current street-use
      heads and public part headers. Hash the published placement and compressed vectors before
      any comparison. Record the source server, data generation, reviewer and UTC capture time.
- [ ] Pin the source archive on the attached LiDAR drive. Preserve the database and its
      matching WAL together, plus the receipts and referenced evidence. Hash the originals
      and a second independent copy. Use a disposable working copy for SQLite recovery.
      Check capacity first, including WAL, staging, verification and rollback space.
- [ ] Obtain a consistent, verified baseline of Arrow using the safeguards in
      [step 2](#step-2-make-arrow-backups-independently-restorable). Restore it to an
      isolated endpoint with a separate data root and no production writes. Record every
      historical head and removal for the affected IDs. A current-list query omits history.

```sh
python3 tools/s2-archive/scene-vectors.py --check-lane-sources embarcadero-broadway
python3 tools/s2-archive/scene-vectors.py --check-lane-sources
```

Use these pilot identifiers to detect a wrong input before rehearsing a merge.

| Check                               | Expected value for the investigated release                        |
| ----------------------------------- | ------------------------------------------------------------------ |
| Site, L16 and parent cell           | `embarcadero-broadway`, `8085805e5`, `8085805c`                    |
| Accepted record                     | `gms:01M67BVJCNT7A4DSBZKRX5GJEG`                                   |
| Accepted scan SHA-256               | `05c2ae72860d6c5286678dce666290d35530d8473c08704ae6ddb1aa0c0e0969` |
| Published model and bundle prefixes | `0fcee30a`, `3dbf3281`                                             |
| Arrow model and bundle prefixes     | `f7e67dc4`, `831f2cac`                                             |
| Published placement SHA-256         | `2efc5918430f1e5a0946b60ed44086e48b53614b2028dc1375009b8d9aeab66c` |
| Published vectors SHA-256           | `23a000201243bddbde5fb4e03acad7ef724d5fb159d3a9b23311134caedea685` |
| Final corpus agreement SHA-256      | `08248b8c8857376194345a456f56145eff4563d349f7f50b87460369c5bdc792` |
| Painter read-back SHA-256           | `257a5f06acfb4525c7ec9dda4e40d526019ed56a073d46199d7f017dd6008a75` |
| Isolated SQLite file SHA-256        | `e601f05feccf15c89394d32a32bf2a1347fc70c31ae0d3eb9f191d5a769bd1a8` |
| Matching WAL SHA-256                | `ed608d821c5a2d88daa551d584de42adb7e254a69865c698a07f945012e3ede5` |
| Native edit receipts SHA-256        | `a4a57b1cea7e378b6752b63463bfbde76e250e868afc6b7547b22459fae3992b` |

The evidence root is `visualiser-lane-parity-20261202a/individual-lane-review-20261202`
under `/Volumes/lidar/evidence`. Resolve the following paths relative to that root.

- `placement-release-20261202/final-corpus-agreement.json` binds the site, pose and
  `lane_response_sha256` to `final-corpus-inputs/embarcadero-broadway.geojson` beside it.
- Under `release-gap-review-20261202/embarcadero-broadway`, compare `saved/after.geojson`
  byte for byte with that input. Check `saved/reviews.ndjson` against each native revision.
  Use `web/receipt.json` with the archived placement and vectors to reproduce
  [#1396](https://github.com/banshee-data/velocity.report/pull/1396).
- The same directory contains `refreshed-data/cells/8085805c.sqlite` and
  `8085805c.sqlite-wal`. The main file alone yielded one lane revision. Reading the 141
  committed WAL frames as well yielded twelve revisions for ten features. All twelve
  matched native save responses on IDs, vertices, tags, authors and times. The lane
  table passed its foreign-key check. The isolated store had 9,536 foreign-key
  violations in `observed_features`. Quarantine that source and extract only verified
  lane history. Require a clean integrity and foreign-key check on the destination.

#### Embarcadero–Broadway offline recovery on 2 January 2027

The four proposal profile blobs missing from the archived store were reproduced with Gerardus
`0.2.0+683b09dac4bc` and the original whole and half recording fields. The refreshed reference
bundle produced eleven proposals and matched model `lanes:85034c97…`. It reproduced the three
missing profile blobs used by current proposal heads. The original pre-refresh bundle matched
its preparation receipt and produced five proposals under model `lanes:292d77e5…`. It reproduced
the fourth blob, used by the superseded proposal row `gms:01M8VTA0AJGD8NY70Q1DVWZ4W6`.
All four matched the original content hashes exactly. The checked-in defaults and the accepted
scan and record were the same for both reproductions.

On a disposable copy of Arrow snapshot `20270101T122046Z-snapshot-8ba93b3a3425`, the rehearsal
added 25 original proposal revisions and 12 original lane revisions. The second application added
zero rows. SQLite integrity and referential checks passed. Native `ListStreetUse` returned ten
lane heads with the original feature and row IDs, all vertices, authors, timestamps and tags.
The three crossing records matched the baseline exactly. Opening an independently copied
baseline through a separate local Gerardus endpoint returned those three crossings and zero
lanes. Site-frame GeoJSON using the pinned Arrow site descriptor kept the three crossing
outlines. Projecting the ten lanes with the published placement matched all 57 ordered display
vertices and their lane identity properties. The normal lane-source check reported zero of ten
missing. The production importer, concurrent-writer and interrupted-apply checks, independent
maintenance drill, VV reopen and isolated full export remain open.

The corpus readback found 36 exact missing native lane receipts across four sites and 111
December geometry matches. The freeze retains 88 missing feature-window intervals across
80 lanes with the exact original recording fingerprints and part starts. Some windows begin
300 or 330 ns before their matching part start. Keep the original bounds. The ten pilot lanes
carry no window fields in the current public replay, so the rehearsal leaves them without
windows. The source evidence supports no transfer of the old windows to that replay.

The hash manifest, restored test database, source receipts and independent native readbacks
are retained as `drill-receipt.json` and its referenced files under the attached LiDAR volume's
`lane-recovery-20270102/embarcadero-broadway-verified-drill` directory. The existing public
exports and all live Arrow rows stayed in place. See the
[published crossing screenshot checks](../lidar/operations/survey-crosswalk-inventory.md#retained-browser-views-on-2-january-2027).

#### Twenty-four scoped lanes across seven surveys

The early December store contains the original rows and proposal histories for two reviewed
3rd–Folsom lanes and one Columbus–North Point lane. Their author, time, tags and every native
vertex matched the saved review responses. Arrow snapshot
`20270101T122046Z-snapshot-8ba93b3a3425` contains both original whole-run lane fields. The
two cells passed SQLite integrity and foreign-key checks, and both cell hashes matched the
snapshot manifest. The field-cell blobs also matched their stored content hashes.

In disposable copies of those cells, the pilot imported the three original lane rows and their
three proposal rows. Repeating the import added no rows. Native Gerardus `ListStreetUse`
returned both 3rd–Folsom heads and the North Point head. The existing two North Point crossing
surfaces stayed in the snapshot. Using the published registration and recording headers, the
window-retention function reproduced all three original half-open intervals exactly, including
the recording hashes and nanosecond bounds. The scoped rehearsal did not reopen the site in
VelocityVisualiser or build a complete scene export.

Six scoped Columbus–Broadway lane rows and their proposals match the retained review responses.
Their two field records were recovered from the write-ahead log of the earlier focus database.
Both field-cell blob hashes and both complete field IDs matched. Their registration record
also exists in the frozen Arrow cell. A separate rehearsal imported the two field rows, six
proposal rows and six lane rows. A second application added zero rows. Native Gerardus returned
all six heads, and window retention reproduced their six original recording-bound intervals.
The source database and its matching log were copied and hashed before inspection.

For 1st–Mission, the original database and matching write-ahead log contain the native lane
row, two proposal revisions and the original mutation response. Both field blobs matched their
content IDs. On the isolated snapshot, one field already existed with the same content and a
different upload time. The rehearsal preserved the destination time and imported the second
field, both proposal revisions and the lane row. A repeated application added no rows. Native
Gerardus returned the lane head and the exporter retained its original recording-bound window.
The physically held placement remains open. The copied source pair and isolated proof are in
`first-mission-original` and `first-mission-scoped-rehearsal` under the same evidence root.

At Broadway–Franklin, five native lane rows matched the published directed geometry and
identity properties. The original database and write-ahead log contain the five mutation
responses and ten proposal revisions. Both field blobs and all ten proposal profile blobs
matched their content IDs. The isolated destination retained its existing equivalent field,
imported the second field, the ten proposal revisions and five lane rows. A repeat added no
rows. Native Gerardus returned all five lane heads, and the window-retention check preserved
all five published recording intervals. The source pair and the isolated proof are retained
in `broadway-franklin-original` and `broadway-franklin-scoped-rehearsal` under the same
evidence root. The comparison does not qualify the survey placement.

At Lombard–Broderick, five lane rows match the published directed geometry and identity.
The source database and matching write-ahead log contain the original five mutation responses,
ten proposal revisions and two fields. The field and proposal profile blobs matched their
content IDs. The isolated destination kept its existing equivalent field, imported the second
field, ten proposal revisions and five lane rows, and retained the existing crossing surface.
Repeating the import added no rows. Gerardus returned all five heads, and the window-retention
check preserved all five recording intervals. The source and proof are retained in
`lombard-broderick-original` and `lombard-broderick-scoped-rehearsal` under the same evidence
root. The separate placement and frontage checks remain open.

At Bush–Powell, four lane rows match the published geometry and identity. The original
database and matching write-ahead log contain four mutation responses, eight proposal
revisions and two fields. All field and proposal profile blobs matched their content IDs.
The isolated destination retained its existing equivalent field, imported the second field,
eight proposal revisions and four lane rows. A repeat added no rows. Native Gerardus returned
all four heads and the window-retention check preserved their four recording intervals. The
source and proof are retained in `bush-powell-original` and `bush-powell-scoped-rehearsal`
under the same evidence root. The survey placement and physical approach checks remain open.

The other unscoped rows still need their proposal histories. One Columbus–Broadway receipt
does not match the current published geometry and remains unresolved.

The frozen cell hashes, copied field blobs, source chain, isolated native readbacks, exact
window checks and test scripts are retained under `lane-recovery-20270102/scoped-lane-rehearsal`
on the attached LiDAR volume. The Columbus–Broadway evidence is in the adjacent
`columbus-broadway-scoped-rehearsal` directory. The live service and public scenes were unchanged. The production
importer, independent restore drill and full export checks remain required.

The following SHA-256 digests identify the local rehearsal receipts. Each receipt lists the
hashes of its staged database, source comparison, native readback, window proof and referenced
blobs. The paths are relative to `work/survey-registration-review-20261214/lane-recovery-20270102`
on the attached LiDAR volume.

| Rehearsal receipt                                 | SHA-256                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| `first-mission-scoped-rehearsal/receipt.json`     | `8d5504f7f5bc3957c0ce2fd542ae5f100fc79335c9454bc5b3c6457002b0ac19` |
| `scoped-lane-rehearsal/receipt.json`              | `4f7bf4a99360b061ffcee62b896dda1180f7219d2ac5e5ff8a323e2b43e8cefa` |
| `columbus-broadway-scoped-rehearsal/receipt.json` | `0a7c1849f8379429d746206480271f52591ef620631065bdd546015ece22ce80` |
| `broadway-franklin-scoped-rehearsal/receipt.json` | `53847046e28d2218e4e20d213af0f04c7e8175c6dded5dda812b25b40141052e` |
| `bush-powell-scoped-rehearsal/receipt.json`       | `e128683362307a34b256cd47d4a102d16467649e2a478230b8505b5c70db25fd` |
| `lombard-broderick-scoped-rehearsal/receipt.json` | `3d62c3ff843d2029106c9548fd39c4caf1e5346cfd7c9bbe83cfec3e87474262` |

#### Early native rows across the public corpus

The December isolated store contains 67 original lane feature IDs that are missing on the
current Arrow readback. For each archived current head, project the native vertices with the
published sensor-to-site placement and compare the directed line at export precision and the
lane identity properties. Fifty-four heads match across 20 sites. Every matching public path
has a reviewed window. The twenty-four rehearsed above are included in that count. The remaining 13
heads differ in geometry or lane identity and need their later revisions investigated.

| Survey                | Archived IDs | Match public lane | Differ |
| --------------------- | -----------: | ----------------: | -----: |
| 1st-mission           |            1 |                 1 |      0 |
| 3rd-folsom            |            2 |                 2 |      0 |
| broadway-franklin     |            5 |                 5 |      0 |
| bush-powell           |            4 |                 4 |      0 |
| california-leon-baker |            2 |                 2 |      0 |
| columbus-broadway     |            6 |                 6 |      0 |
| columbus-north-point  |            1 |                 1 |      0 |
| embarcadero-bay       |            1 |                 1 |      0 |
| embarcadero-broadway  |            1 |                 0 |      1 |
| embarcadero-bryant    |            2 |                 2 |      0 |
| embarcadero-folsom    |            3 |                 3 |      0 |
| franklin-mcallister   |            6 |                 6 |      0 |
| fulton-divisadero     |            6 |                 6 |      0 |
| haight-divisadero     |            1 |                 1 |      0 |
| howard-6th            |            1 |                 1 |      0 |
| hyde-ofarrell         |            1 |                 1 |      0 |
| laguna-eddy           |            1 |                 1 |      0 |
| lombard-broderick     |            5 |                 5 |      0 |
| lombard-laguna        |            8 |                 0 |      8 |
| marina-broderick      |            3 |                 0 |      3 |
| marina-webster-beach  |            2 |                 2 |      0 |
| pierce-haight         |            2 |                 2 |      0 |
| van-ness-sacramento   |            3 |                 2 |      1 |

The current Gerardus `GetLaneField` response includes all archived proposal field IDs for
44 of the matching lanes across 17 sites. This is a current aggregate-field identity check.
It does not establish that every historical proposal revision or field blob can be restored.
The six Columbus–Broadway candidates and four other lanes have different current aggregate
field IDs. The separate Columbus–Broadway rehearsal recovered its original field records.

A matching line and ID do not establish an approval history. Each remaining candidate needs
its native decision chain, proposal dependencies, accepted registration, original recording
scope and destination conflict checks before import. Recovered paths are not yet available on
Arrow. The per-feature comparison, source database hashes and verification scripts are retained
in `lane-recovery-20270102/early-archive-geometry.json` and adjacent files on the attached
LiDAR volume.

### 1.2 Build a selective, repeatable import

- [ ] Add a dry-run planner in Gerardus. Read a closed, consistent source copy. For each
      exact site and feature ID, walk `edited_features.supersedes_row` to its root.
      Validate every native line, original tags, kind, author, edit time, note, removal
      flag and predecessor. Compare rows to the native receipts. Preserve each source
      request ID as provenance. Keep the destination mutation log and sync state intact.
- [ ] Resolve proposal references against their original IDs and model. Eight pilot heads
      have proposal tags. The two manual junction connections have evidence in the save
      notes. Preserve that distinction. Flag missing dependencies, duplicate adoption or
      conflicting rejections. Preserve unknown speed limits. Never assign a nearby proposal
      or reapprove an edit to manufacture a match.
- [ ] Emit a local manifest binding the source hashes, destination baseline and expected
      heads, proposed row digests, approvals and affected site. Require the survey reviewer
      to resolve each conflict. Re-read the baseline under exclusive maintenance ownership
      immediately before applying. A changed head invalidates the plan.
- [ ] Implement an explicit history-preserving import in a single transaction per cell.
      The ordinary editor allocates IDs on creation and requires an existing head on
      update. Replaying create requests would issue different IDs. Insert verified
      ancestors before descendants and record the import digest and outcome atomically.
      Keep the original approval author distinct from the recovery operator. Repeating
      the same manifest must produce zero further changes.

| Destination finding                                                                                    | Action                                                                            |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| No history and no equivalent live mark                                                                 | Stage the verified chain with its original IDs.                                   |
| Identical chain or matching prefix                                                                     | Skip identical rows. Append only a proved missing suffix with the expected head.  |
| Local history extends the source                                                                       | Preserve the newer head and compare it separately with the export.                |
| Tombstone, divergent branch, conflicting ID, unresolved dependency or equivalent mark under another ID | Hold the affected cell. Record both histories for review.                         |
| Only a public polyline survives                                                                        | Preserve it for display and seek the native record. Leave approval recovery open. |

For the pilot, expect eleven accepted edit receipts plus the original November row.
Feature `gms:01M8Q59HW7JR7YPMXZBJZJ3FHW` has the chain ending in
`WCMNWB`, `E0CQEP`, then `6A9XC7`. Keep the seven-vertex final path. A script
must compare full IDs. The suffixes below let a reviewer check the receipt quickly.

| Feature suffix | Current row suffix | Street and direction | Length (m) | Historical supporting periods |
| -------------- | ------------------ | -------------------- | ---------: | ----------------------------- |
| ZJ3FHW         | 6A9XC7             | Embarcadero NW       |      48.47 | 1, 2, 3                       |
| TF23GS         | 22ETCC             | Embarcadero SE       |      86.20 | 1–4                           |
| 5BVPBH         | ARJVHX             | Embarcadero SE       |      88.47 | 1–4                           |
| T3YRYJ         | B9VNFX             | Embarcadero NW       |      72.02 | 1, 2, 4                       |
| SHW8B2         | V5R9QV             | Embarcadero NW       |      78.00 | 1, 2, 3                       |
| SA9ZMJ         | KFRGM7             | Embarcadero NW       |      43.00 | 1–4                           |
| TV0QYX         | WKPV9E             | Broadway SW          |      41.56 | 1, 2, 3                       |
| PHHN7M         | TDVPAT             | Broadway NE          |      45.75 | 1–4                           |
| 47M623         | 27QN46             | NW inner connection  |      33.02 | 1–4                           |
| R7K5NV         | BNRJ2K             | NW outer connection  |      25.66 | 1–4                           |

### 1.3 Prove the export and review playback independently

- [ ] Read back the candidate through both APIs. Check exactly ten current lanes and
      all twelve historical revisions. Compare every other mark, proposal decision,
      registration and unrelated site in the cell with the baseline. Compare the three
      crossing IDs, source revisions, outlines and paint arrays, including the 9, 12 and
      7 stripes. Reopen the site in VelocityVisualiser against the isolated server.
- [ ] In memory, use `scene_features` on the recovered site coordinates. Subtract the
      published `sensor_to_site` translation, then multiply by the transposed rotation.
      Repeat with the named Arrow scan using `into_sensor`. Compare the complete directed
      geometry at export precision and every retained property. The pilot reproduced all
      57 ordered vertices at centimetre precision under both transforms. Recheck this
      whenever a bundle changes. Preserve the source registration and the public assets.
- [ ] Build a candidate with `build_collection` on isolated inputs. Compare ground,
      reference layers, placement and crossings to the pinned release. Explain every
      difference. Run the source check against the isolated endpoint. A matching ID list
      alone cannot establish geometry, revision lineage or time coverage.

The old review used VRLOG `3f5e9cc9…`. The replay refreshed in
[#1411](https://github.com/banshee-data/velocity.report/pull/1411) uses `ba7523af…`.
Both parts start at `1788387769666945330` ns. The registration clip uses `8d5c03b3…`.
Read the full hashes from the receipts and part headers. The prior
[window receipt](https://github.com/banshee-data/velocity.report/blob/becbe1dd87b06fbcd2050ff6c3834e8df3f1636c/public_html/src/scenes/embarcadero-broadway/assets/vectors/reviewed-lanes.json)
covered the earlier five-vertex line. Zero windows transferred in the replay check.

- [ ] Preserve the ten absent `reviewed_lane_windows` fields for the existing legacy
      display. An explicit empty list disables a lane for that recording. Keep the
      36 historical lane/period matches as evidence for review. Exclude period five,
      which lacked vehicle cells. Never substitute a new recording hash on old intervals.
- [ ] For new scope, join applied forward passages to the exact replay and stationary
      intervals. Inspect each path's endpoints, width, heading and junction movement
      in the painter. Use the survey queue's two-window passage and independent-half
      criteria. Confirm the two connectors individually. Record unresolved ends.
- [ ] Bind each accepted interval to the site, pose, exact feature revision, ordered
      geometry, lane identity, full VRLOG SHA-256 and part start. Use decimal-string
      nanoseconds and half-open intervals. Reopen the candidate in the local player and
      check drawing, picking and approach matching immediately before, at and after
      each boundary. Record geometry recovery and replay qualification separately.

The importer needs the original site-frame coordinates. Only the private recovery
manifest carries the native revision chain. The public exporter rounds coordinates
and omits the author and proposal IDs. Join the two by feature ID and a digest of
the reviewed geometry and properties. Keep the existing public schema.

### 1.4 Test failure and undo before any live batch

| Regression                                                                                                  | Required result                                                                                                    |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Missing WAL, truncated copy, wrong cell, broken predecessor or changed payload under an existing row ID     | Fail the pilot comparison before import.                                                                           |
| Matching prefix, duplicate retry, interrupted transaction or concurrent edit                                | Append only the suffix once. Roll back on interruption or changed head.                                            |
| Same ID with an older shape, reversed vertices, changed width, direction, limits or mismatched pose         | Require an explicit reviewed change before replacement.                                                            |
| Delete one or all lanes, substitute a proposal, lose one interval, widen a window or change absent to empty | Reject an unreviewed change in both direct export and staged publication.                                          |
| Header mismatch, invalid timestamps, duplicate window or a seek exactly at the end                          | Reject malformed inputs, deduplicate exact intervals and keep out-of-scope paths inactive.                         |
| Original ten lanes and three crossings together                                                             | Match all directed coordinates, lane properties, crossing revisions and paint. Leave published file hashes intact. |

Use native Gerardus transaction tests, `tools/s2-archive/test_scene_vectors.py`,
`test_publish_scenes.py` and the player window and approach tests. Use small authored
fixtures in Git and the real receipts locally. The original replacement guard refused
all ten individual deletions. It accepted an older line under the same ID, a reversed
line and a reduction from two windows to one in isolated tests. The updated
guard compares the ordered geometry, properties, pose identifiers, heading and
vertical axis. It compares the set of recording intervals exactly on refresh.
Only an explicit `--lane-review` receipt can add scope. Existing intervals must
survive. A deliberate replacement of geometry or retirement of scope requires
separate review outside this refresh path.

At `9eb392c2a` the new check accepted unchanged candidates for all 27 published
vector files, covering 137 lanes including 85 with review windows. At the pilot
it rejected all ten individual deletions and all ten reversals in memory.
These checks exercise the export guard. They cannot establish the state of Arrow,
validate native history or qualify a new recording.

- [ ] For a future authorised cutover, fence writers, pin the verified pre-change
      generation and compare the approved manifest again. Apply to a staged generation.
      Verify before activation and again before reopening writes. On failure, reactivate
      the verified predecessor under the maintenance journal and repeat read-back.
      Preserve the failed generation. If later edits exist, stop and reconcile them
      before any rewind. Reconcile sync identity and client caches after a history rewind.
- [ ] Take and independently verify a post-change recovery set. Require a second run
      with zero mutations. Keep publication separate. Expand by site only after the
      [restore drill](#23-rehearse-loss-and-measure-recovery) passes. Reconcile all
      137 baseline paths against current heads, qualifying each as already present,
      recovered, superseded, disputed or missing evidence. Preserve the later
      Lombard–Laguna fit and historical Marina and Van Ness placements. Track all
      85 previously scoped features and their original intervals separately.

## Step 2. Make Arrow backups independently restorable

Extend Gerardus's [deployment tooling](https://github.com/banshee-data/Gerardus/blob/main/docs/DEPLOY.md#snapshots-and-backups)
and [recovery work](https://github.com/banshee-data/Gerardus/blob/main/docs/plans/LAUNCH-RECOVERY.md#rec-04).
The documented `gerardus-snapshot.timer` runs at 04:17 in the host timezone.
The script stops the service, backs up databases, resumes service if previously active,
verifies using live blobs and keeps 14 snapshots by default. These are repository defaults.
Confirm the installed release, timer, storage roots and last successful verification on
`arrow-worker` before relying on them. Production data and backups may share a NAS.

### 2.1 Audit and build the recovery set

- [ ] The Arrow operator records the installed versions, unit overrides, clock and
      timer state, last three runs, source and destination mount identities, actual free
      space and last recoverable generation. Inspect `gerardus-deploy status`,
      `systemctl list-timers --all gerardus-snapshot.timer` and the journal for
      `gerardus-snapshot.service`. Check for missing mounts and unexpected empty roots.
- [ ] Use the [Arrow ZFS runbook and operator prompt](https://github.com/banshee-data/gerardus/blob/main/docs/ARROW-ZFS.md)
      from [Gerardus #269](https://github.com/banshee-data/gerardus/pull/269).
      Verify the actual export and dataset on the pool owner. Stop for a shared
      parent dataset, unaccounted child mounts or unfenced writers. Test the
      restricted hook on scratch first. The worker's `gerardus-deploy zfs-cut`
      uses the maintenance lock, journal and service check. Capture a held snapshot
      of the whole dedicated dataset and restart before replication. Check health.
- [ ] Cover all cell and map databases, native history and tombstones, approvals,
      registrations, mutation receipts, referenced scan blobs, field inputs and exact
      historical site bundles. Resolve symlinks to pinned content. Include the matching
      binary or reproducible release identifier, database versions, source fingerprints,
      algorithm versions and non-secret root mappings. Verify retrieval for independently
      retained evidence. Include the survey receipt catalogue and pending handoffs.
- [ ] Hash the frozen source and the received generation independently. Record relative path, byte count and
      SHA-256 per object, UTC cut time, source generation, expected site and table
      counts, per-site head digests and the digest of the database manifest. Reject
      duplicate paths, traversal, partial transfers and mismatched dependency hashes.
      Run `gerardus --data-dir <restored-data> db check --blobs` on an isolated
      receiver clone with no access to the live store. Check maps, historical bundles and review receipts separately.
- [ ] Copy to a separately administered destination outside the production storage
      failure domain. The operator must record the actual target, capacity, access
      policy and restore credentials location before enabling rotation. Use an
      append-only writer, separate restore access and restricted deletion. Verify on
      the receiving side, then durably mark the generation complete. Failed jobs
      retain the previous verified chain. Protect pre-change copies from the existing
      age-based pruning. Keep local replay and validation inputs on attached LiDAR
      storage so the independent restore can be exercised with the NAS unavailable.

Leave the existing database timer in place during the pilot. Use a separate job
outside its window. Send one full ZFS baseline to an encrypted independent pool.
Send only changes with `zfs send -i` from the last common held snapshot, matched
by GUID. Inspect the dry-run size, transferred bytes, space used by snapshots and
written blocks. A snapshot or test clone shares unchanged blocks on its own pool.
Keep repeated database dumps outside the protected dataset. Do not enable pool
deduplication or force a receive. Pin both sides of recovery and the last good
generation. Verify the receiver offline before counting a cut. Record the last
verified cut time, manifest digest and acknowledgement outside Arrow. Alert on
age and capacity independently of the sender. No automatic pruning during rollout.

### 2.2 Close the gap between an isolated edit and Arrow

- [ ] At each accepted Visualiser save, capture the original feature and row IDs,
      predecessor, source store, site, recording and placement, tags, native geometry,
      operator decision and receipt digest in a protected local handoff. Record the
      referenced evidence by immutable identifier. Keep raw tracks on the review host.
- [ ] Show **pending transfer** until the receiving store returns the intended head
      through both native and GeoJSON reads. Record its acknowledgement and the first
      independent backup generation containing that decision. Retry by manifest ID.
      Surface rejected, superseded and conflicting rows for review.
- [ ] Compare the handoff catalogue, Arrow heads and published lane inventory nightly
      and before each export. Alert on lost or changed decisions, stale handoffs and
      unexplained additions or removals. Keep a crossing-only refresh scoped to the
      reviewed crossing. A discrepancy blocks replacement of the affected survey.

The following are proposed operating targets. Confirm capacity and measured timings
with the Arrow operator before rollout.

| Control           | Initial target and response                                                                                                                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Capture           | Propose 06:17 and 18:17 host time after the pilot, plus cuts before and after imports, migrations, restores and bulk edits. Require an independently verified copy of a review batch before closing it.                                                                  |
| Maximum data loss | 24 hours on the independent store. On a missed cut, retry within one hour and check remaining transfer time. Protect each pending handoff on a second device before releasing the review machine.                                                                        |
| Retention         | Keep 14 verified daily, eight weekly and twelve monthly generations. Pin the last known-good chain and open recovery baselines. Prune only after a newer independent copy passes and no retained manifest needs the objects.                                             |
| Alerting          | Name the on-call operator and delivery route. Warn at 20 hours, escalate at 24 hours and page immediately on failed verification, missing mounts, failed restart, stale inventory or copy failure. Have an independent monitor check freshness if the host goes offline. |
| Recovery time     | Restore service and verify the full survey inventory within four hours of declaring an incident. Measure from declaration through independent client read-back.                                                                                                          |

### 2.3 Rehearse loss and measure recovery

- [ ] Before rollout, monthly thereafter and after format or storage changes, restore
      the independent generation on empty isolated storage. Disconnect the production
      NAS and prevent the test service from contacting production. Check the manifest,
      database integrity, foreign keys and schemas, then open a pinned scan, a historical
      bundle, a map and an approval chain through the restored service.
- [ ] Compare every site's head digest, counts and proposal decisions. Re-run the pilot
      export comparison, including ten lanes, three crossings and 28 stripes after
      recovery. For the pre-recovery generation expect the original three crossings
      and the separately protected lane package. Prove the same selective merge can
      recover the missing revisions. Rehearse returning to the pre-change generation.
- [ ] Exercise missing and corrupt blobs, incomplete WAL evidence, interrupted copy,
      exhausted disk, expired destination access, unavailable mounts, a stopped timer,
      verification failure, interrupted activation and two simultaneous jobs. Test
      cells-only, maps-only, mixed and unexpectedly empty sources. Confirm alerts
      reach the operator, incomplete copies stay ineligible and the previous good
      generation still restores. A failed restore keeps the candidate offline.
- [ ] A second operator records the generation and release digests, backup age,
      observed loss interval, elapsed recovery time, outage, coverage differences,
      retry result and undo outcome. File a human-readable drill summary in the
      owning repository. Keep raw manifests and snapshots outside Git. Close the
      work only after the independent drill meets both targets and all discrepancies
      have an owner and disposition.
