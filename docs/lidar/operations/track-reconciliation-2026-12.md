# Why a completed LiDAR run can disagree with its replay

One synthetic car reached **9 m/s**. The full web replay showed 9 m/s, a failed SQLite
update left 4 m/s in the run table, and dropping every second display frame changed the
exported car maximum even when SQLite was healthy. Compare the same run, pass, population
and speed definition before diagnosing a broken tracker.

- **Status:** Reproduced in software on 16 December 2026. Field prevalence unknown.
- **Scope:** Offline PCAP analysis, the VRLOG 0.5 display stream, SQLite, Tracks and survey exports.
- **Source:** [velocity.report at d44b70e5][base], Linux, Go 1.27.4. No tuning or perception changes.
- **Next:** [Recording and reconciliation plan][plan] and [admin screens][ui].

## Where the paths separate

```mermaid
flowchart TD
    A["PCAP window"] --> B["Optional settling pass"]
    B --> C["Recorded pass"]
    A --> C
    B --> D["RunManager counters and confirmed tracks"]
    C --> D
    C --> E["Publisher and recorder"]
    C --> F["Optional live track history"]
    D --> G["SQLite run, statistics and track rows"]
    E --> H["VRLOG frames and filter sidecar"]
    H --> I["Go scene exporter"]
    G --> J["Admin run list and table"]
    I --> K["Admin replay with original IDs"]
    I --> L["Public parts with local IDs and display stride"]
    F -.-> M["Sensor and time fallback"]
```

| Boundary                                                     | Behaviour in the inspected code                                                                                                                                                                                                                                                                  | Interpretation                                                                                                                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Start][start] and [replay lifecycle][lifecycle]             | An analysis run starts before the optional settling pass. The server drains callbacks, resets the frame builder, grid and tracker, then attaches the recorder. Both passes use the same run manager.                                                                                             | A rotation can be counted twice. Settling tracks can also reach the manager if confirmed. The probe below measured frames only.                                                      |
| [Frame callback][callback] and [adapter][adapter]            | The callback counts even empty rotations and offers confirmed tracks. The adapter asks for active tracks, which include tentative tracks. The display may show predictions. Live observation writes require a match and can be disabled.                                                         | Compare like states. Count non-background rotations, including empty ones. A prediction contributes no new measurement.                                                              |
| [Run manager][manager] and [mutations][writes]               | First sighting inserts once. Subsequent measurements batch for up to a nominal ten wall-clock seconds between flush checks. Statistics come from in-memory summaries. The seen flag precedes insert success. Updates ignore rows affected. A failed final flush can still leave a completed run. | An active run can lag normally. A completed run can have a permanently missing or stale row. A count alone misses the stale case.                                                    |
| [Publisher][publisher] and [completion][lifecycle]           | Recording precedes client queueing. Record errors are logged. Completion precedes recorder stop and path update. Cancellation can take the completion branch.                                                                                                                                    | A dropped client frame does not prove recording loss. Completion alone proves neither coverage nor readable bytes.                                                                   |
| [Tracks page][page], [list][list] and [range query][history] | Run mode reads all run rows. Its scene uses that run's VRLOG. On failure the labelled fallback requests up to 4,000 observations by sensor and time. The list initially filters below five observations and sorts speed by average.                                                              | A missing scene can mix replays. Visible rows, selected-run totals, mean speed and peak speed answer different questions.                                                            |
| [Local scene][local] and [publisher script][batch]           | Admin keeps track IDs at stride 1. The batch path defaults to settling and stride 2 for regular tracks. It resolves a recent run by first basename and creation time. Start returns the tuning fingerprint but no run ID.                                                                        | A bounded time search still cannot prove identity. A second database or similarly named capture can select the wrong run.                                                            |
| [Scene export][scene] and [timeline][timeline]               | Exports round state. A smoothed trail replaces position and velocity, leaving the recorded speed field. The ordinary car summary sees retained frames and their running peaks. Bumper replay peaks have a separate native-rate path.                                                             | A final skipped peak can vanish. A lifetime peak can leak into a cropped interval. A speed from a different estimator cannot be recovered by taking the length of a displayed arrow. |

The [run measurement tests][tests] already cover normal completion, periodic refresh, retry
and label preservation. The [recording contract][format] distinguishes 0.5 display snapshots
from 1.x committed L4 observations. Neither contains every field required to recreate the
other or every SQLite statistic. For example, the adapter writes the current box length
while the run row holds an average. The tracker's lifetime distance and closed occlusion
counters cannot be recovered reliably from a capped trail.

## Reproductions

I ran isolated Go tests twice using a temporary test overlay in the server package. The
fixtures used the repository test database, real recorder, decoder and scene export. No
street PCAP, deployed DB, personal trajectory, tuning experiment or benchmark was involved.
The raw archive volume was unavailable. The observations below are implementation checks.
They establish no vehicle identity or physical accuracy and give no archive-wide error rate.

### First pass and recorded pass

Use [the existing two-pass test][two-pass] with its stub packet reader and snapshot restore.
Start a publisher on loopback, use a real frame adapter and a tracking pipeline frame callback
with the same registered sensor ID. In each reader invocation send three empty rotations at
the same three times, 100 ms apart. Attach a recorder only in the recording-start callback.
Detach and close it on stop, read the run by its ID, then read the VRLOG to EOF. There are
no background snapshots in this fixture.

| Input                               | SQLite total frames | Decoded rotations | Status    |
| ----------------------------------- | ------------------: | ----------------: | --------- |
| 3 settling and 3 recorded callbacks |                   6 |                 3 | completed |

The passes revisited the same times. A matching start and end timestamp would miss the error.
The stub bypasses packet decoding and actual background convergence.

### A missing row and a stale row

Start a fresh run and VRLOG for each case. Offer the same confirmed car ID at two instants
100 ms apart to `RecordFrame`, `RecordTrack` and the recorder. Give the two snapshots
observation counts 1 and 2 and current and running peak speeds 4 and 9 m/s respectively.
There is no bumper estimate. Use the [run scene test helper][helper] to request the gzip
frame chunk, decode both records and compare the last `mspd` with `GetRunTracks` and
`GetRun` after completion. This test supplies matched inputs to both writers directly.
It isolates storage failures from detection, timing, classification and the two-pass case.

For the insert case, install a test-only SQLite trigger before INSERT on
`lidar_run_tracks` raising `ABORT` and remove it immediately after the first offer. For
the update case, reject UPDATE on that table through the final flush. Use only a disposable
test database. Both repeats gave the same values.

| Fault                 | Run status | Reported tracks | Stored rows | SQLite peak | Admin replay peak | Completion error          |
| --------------------- | ---------- | --------------: | ----------: | ----------: | ----------------: | ------------------------- |
| None                  | completed  |               1 |           1 |       9 m/s |             9 m/s | None                      |
| First insert rejected | completed  |               1 |           0 |     Missing |             9 m/s | None                      |
| Final update rejected | completed  |               1 |           1 |       4 m/s |             9 m/s | Returned after completion |

### Changing only playback density

Export the healthy two-rotation fixture twice through `scene.Export` with `KindTracks`,
the entire range, online trail, default public IDs and separate destinations. Read
`vehicle_speed` from each timeline. Both have one car above the 5 mph floor.

| Display stride | Retained rotations | Reported maximum |
| -------------- | -----------------: | ---------------: |
| 1              |                  2 |        20.13 mph |
| 2              |                  1 |         8.95 mph |

The peak is on the last rotation. No later retained frame carries it forward. The test
covers the ordinary tracker path only. A release check should also vary stride for bumper
estimates, class changes, stopped cars, coasting and cropped tracks.

## First check on a real archive

Start with a read-only snapshot of the server's actual database and the corresponding local
VRLOG directory. Confirm the database identity against the service before interpreting an
empty result. Bind the exact run ID. This inventory uses the current schema.

```sql
SELECT r.run_id, r.status, r.total_frames, r.total_tracks,
       COUNT(t.track_id) AS saved_rows,
       r.total_tracks - COUNT(t.track_id) AS count_difference,
       CASE WHEN COALESCE(r.vrlog_path, '') = '' THEN 0 ELSE 1 END AS path_recorded
FROM lidar_runs AS r
LEFT JOIN lidar_run_tracks AS t ON t.run_id = r.run_id
WHERE r.run_id = :run_id
GROUP BY r.run_id, r.status, r.total_frames, r.total_tracks, r.vrlog_path;
```

1. Include one single pass, one settled replay, repeated runs of the same PCAP, a partial
   run and a known export. Record the build, tuning, file digests and selected ranges.
2. Verify a complete decode, count rotations separately from background and compare per-ID
   last confirmed snapshots with the run rows. Reconcile labels, deliberate deletions,
   missing fields and documented exclusions separately from write failures.
3. Compare the exported population by source keys before public remapping. Check method,
   peak time, missingness and support before comparing rounded values. Split unexplained
   failures by build, run mode and site. Preserve every original on mismatch.
4. Report runs checked over eligible runs, matched and missing IDs in both directions,
   differences by field, and unknown cases. An unexplained difference blocks the affected
   export. The [plan][plan] defines the release gate and repair procedure.

[base]: https://github.com/banshee-data/velocity.report/commit/d44b70e5c6477920dfcefb4364c7e08a69d06a99
[plan]: ../../plans/lidar-track-projection-plan.md
[ui]: ../../plans/lidar-track-browser-plan.md
[start]: ../../../internal/lidar/server/playback_handlers.go
[lifecycle]: ../../../internal/lidar/server/datasource_handlers.go
[callback]: ../../../internal/lidar/pipeline/tracking_pipeline.go
[adapter]: ../../../internal/lidar/l9endpoints/adapter.go
[manager]: ../../../internal/lidar/storage/sqlite/run_manager.go
[writes]: ../../../internal/lidar/storage/sqlite/run_mutations.go
[publisher]: ../../../internal/lidar/l9endpoints/publisher.go
[page]: ../../../web/src/routes/lidar/tracks/+page.svelte
[list]: ../../../web/src/lib/components/lidar/TrackList.svelte
[history]: ../../../internal/lidar/storage/sqlite/track_store.go
[local]: ../../../internal/lidar/server/run_scene_api.go
[batch]: ../../../tools/s2-archive/publish-scenes.py
[scene]: ../../../internal/scene/export.go
[timeline]: ../../../internal/scene/timeline.go
[tests]: ../../../internal/lidar/storage/sqlite/run_track_update_test.go
[format]: ../../../data/structures/VRLOG_FORMAT.md
[two-pass]: ../../../internal/lidar/server/datasource_handlers_coverage_extra_test.go
[helper]: ../../../internal/lidar/server/run_scene_api_test.go
