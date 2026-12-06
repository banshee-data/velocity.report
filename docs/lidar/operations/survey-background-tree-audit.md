# Roadside background tree audit

The survey's **LiDAR background** layer draws unlabelled settled grid returns.
Its **Street geometry** layer draws tree features from Gerardus. A tree shown
in both layers can look like one detection even when the installed vectors
used a different source for its canopy.

## Corpus workflow

1. Restore the prepared Gerardus site bundles, cell databases and referenced
   scan blobs to the local working volume. Verify the restore with the NAS
   disconnected. Set the local working store and working output paths there.
2. Use the survey assets that correspond to the archived captures. Each site
   needs `assets/background/background.json.gz`, `assets/placement.json` and
   the existing vectors with the same accepted record. For missing source scans,
   replay the verified static PCAP locally and export its settled snapshot
   as ASC through the [snapshot API](../../../scripts/api/lidar/export_snapshot.sh).
   Register and review that background through the Alignment pane or
   Gerardus CLI. Give distinct captures stable capture references.
3. Run [the updated Gerardus](https://github.com/banshee-data/gerardus/pull/248)
   against the local working store. The tree layer
   classifies accepted **background** scans individually. It reconciles repeat
   fits by trunk base and keeps the best-supported measurement. The row
   records the contributing scan and its accepted registration. The fit
   estimates local ground, trunk axis and diameter, and visible canopy from
   roadside returns. A pole or unresolved trunk candidate stays out of the
   tree layer.
4. Audit the web background, inspect the derived tree rows, and stage the
   regenerated public vectors and their placement sidecars. The runner follows
   the current accepted pose for the survey's original scan. Compare the
   per-site counts before promotion.

```sh
# Serve the restored working store in its own terminal.
gerardus --offline --data-dir "$GERARDUS_WORKING" serve \
  --listen 127.0.0.1:50061 --no-warm

# Run once for a representative site, then omit the site argument for the corpus.
python3 tools/s2-archive/survey-trees.py columbus-broadway \
  --assets-root "$SURVEY_ASSETS" --grid-index "$ARCHIVE_TREE_GRID_INDEX" \
  --stage "$LIDAR_WORKING/survey-trees/staged" \
  > "$LIDAR_WORKING/survey-trees/audit.jsonl"
```

`--assets-root` can point at a mounted archive or a staged survey asset root.
`--grid-index` is optional. Use it to compare the browser's thinned grid with
the original settled ASC. It is a JSON object keyed by survey ID. Each value
has an `asc` path relative to that index or an absolute path and a
`record_id` identifying the accepted placement for **that capture**. Verify
the association from the capture and replay metadata before using it. The
runner checks the record binding and gives each missing or ambiguous site an
`incomplete` result. It writes one JSON record per site, keeps going after
site-specific errors, and exits nonzero if any site was incomplete.

Add `--fit "$GERARDUS_WORKING"` to compare a baseline and a trunk-target
registration with identical starting hints. Point the server and CLI at the
same copy of the store. The baseline uses Gerardus's existing absolute
reference and checks. The second run adds measured returns on the fitted
trunks of independent accepted backgrounds. A site with a single capture can
still contribute a tree to its export and will report
`no_independent_trunks` for its own fit. The report identifies target row
revisions supplied before reference voxel thinning and how many of the
corresponding tree identities appear in the export. A supplied target count
gives reference coverage. Individual ICP correspondences and registration
accuracy require separate measurements.

Review paired registration proposals and compare held-out ground and façade
checks, rank, and the pose change before accepting any pose. Validate trunk
diameter and centre with independent nearby views or field measurements and
review likely poles, thin trunks, steep streets and overlapping canopies.
Canopy size describes the observed extent from the roadside, with occlusion
and seasonal variation. Inspect the staged gzip in the survey renderer with
**Street geometry** and **LiDAR background** enabled together. Promote reviewed
vectors through the normal scene publication workflow. Preserve the original
evidence and generated audit beside the local working store.

## Published asset baseline

The checked-in collection has 25 background assets and 24 accepted vector
exports. The legacy exports include 103 proposed tree features. Their canopy
classification used aerial evidence and the background grid has no semantic
labels. None of those exports identifies a roadside-only tree or an explicit
trunk registration target. Existing generic ICP could still use points on
trunks without a semantic count.

### Roadside-only pass

The audit read the 0.25 m browser grids and accepted placement matrices from
velocity.report commit `50b6ee3f03c0b9210f7e6a269a4274e3037415e7`. The
`roadside-background-v1` classifier used those roadside returns and the
accepted level frame. Across 24 placed surveys and 550,954 exported returns,
it fitted **30 cylinder candidates** and classified **13 trees with visible
canopy**. SoMa had a background but lacked an accepted site placement.

Three detections paired with an existing tree feature. The audit paired
trunk bases in the same site frame, nearest first, within 1 m horizontally
and at most once per base. The matches show spatial agreement with three of
the legacy geometries. The installed export carries no evidence that those
legacy rows came from this classifier. The Gerardus source revision for the
roadside pass is `7833e73`.

| Survey with a cylinder candidate | Fitted cylinders | Classified trees |
| -------------------------------- | ---------------: | ---------------: | 0 |
| 3rd–Folsom | 4 | 3 | 1 |
| Bush–Powell | 2 | 2 | 1 |
| California–Lyon–Baker | 2 | 1 | 0 |
| Columbus–Broadway | 1 | 1 | 0 |
| Columbus–North Point | 1 | 0 | 0 |
| Embarcadero–Bay | 1 | 1 | 0 |
| Embarcadero–Broadway | 1 | 0 | 0 |
| Embarcadero–Bryant | 1 | 0 | 0 |
| Embarcadero–Folsom | 2 | 0 | 0 |
| Franklin–McAllister | 6 | 3 | 1 |
| Fulton–Divisadero | 2 | 1 | 0 |
| Laguna–Eddy | 1 | 0 | 0 |
| Lombard–Broderick | 1 | 0 | 0 |
| Lombard–Laguna | 1 | 0 | 0 |
| Marina–Broderick | 2 | 1 | 0 |
| Pierce–Haight | 1 | 0 | 0 |
| Van Ness–Sacramento | 1 | 0 | 0 |

The other seven placed surveys yielded zero cylinders. These are detections
on the thinned web asset. The full-resolution recall, field dimensions and
effect on pose accuracy remain unmeasured. The NAS archive and prepared
Gerardus working store were unavailable for this run. The web build and
browser check loaded both survey assets at 3rd–Folsom. The tree export and
renderer tests checked transformed canopy centre, leaning trunk and width
with known fixture dimensions.
