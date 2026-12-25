# Reviewing archive batches on Hydra and Arrow

Use stock rsync for a sealed batch of optional copies. A small [review script](../../../tools/data-logistics/archive_review.py)
checks the operator's list and runs `rsync --dry-run`. It cannot promote, remove or publish
anything. No timer is enabled. Each rollout stage requires the operator’s approval.

## What the machines can hold

The December 24, 2026 survey sampled mounts, open files visible to the account, the Git
registry, project directories and existing receipts. It did not traverse private photo
libraries or inspect the contents of disk images. Sizes overlap. Use the live
[storage guard](../../plans/platform-agent-storage-plan.md) before planning each batch.

| Store                             | Observed space and use                                                                                                                                                                               | Decision                                                                                                                                                                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hydra internal APFS               | About 52.5 GiB free. The primary checkout occupied 42 GiB including 18.8 GiB under Claude worktrees. The two Codex worktree roots occupied 16.5 GiB together.                                        | Keep source, small live databases and warm builds here. There were 45 internal linked checkouts against a limit of eight, four on lidar and 25 stale registrations. Preserve them all.                                 |
| Direct USB lidar, journalled HFS+ | About 570 MiB free. The volume UUID matched the configured pin. A 10-second guard lookup timed out. A separate lookup took 14 seconds.                                                               | Hold writes. Diagnose the sampler separately. A successful manual lookup cannot override a failed guard.                                                                                                               |
| WD_BLACK and Dolphin, USB exFAT   | About 1.1 TiB and 572 GiB free. WD_BLACK holds a pre53 survey with capture, replay, recording and publication records.                                                                               | Optional extra archives only. Different allocation units, 1 MiB and 128 KiB respectively, penalise small files. Neither contributes to the local budget.                                                               |
| Arrow worker                      | Root had 550,920,192 bytes available and `/srv` had 24,919,040,000.                                                                                                                                  | Avoid root staging. Keep build inputs and active attempts on the worker.                                                                                                                                               |
| Arrow NFSv3 via the worker        | `arrow-local:/mnt/arrow/banshee/captures` read-only and `arrow-local:/mnt/arrow/banshee/results` read-write, both hard mounts. Both reported 19,195,483,914,240 bytes available at the first sample. | Count this shared headroom once. No SMB archive was mounted on Hydra. Direct NAS SSH refused the connection. Effective dataset and writer quotas remain unknown. The results root was world-writable. Block transfers. |

Hydra's guard uses critical, admission and recovery thresholds of 32, 48 and 64 GiB
internally and 64, 128 and 192 GiB on lidar. At the observed free space, even returning
all three compiler caches would leave about **58.6 GiB** on lidar. Allow roughly another
69.4 GiB before admission plus the job peak, or 133.4 GiB for recovery. Prefer sizing a
larger directly attached SSD for retained data, the next campaign and migration overlap.
Keep the old disk for rollback. Do not redirect active evidence to the NAS.

For bounded SLAM scratch, a new 16 GiB APFS image on the directly attached WD_BLACK
passed a synthetic SQLite WAL checkpoint, SHA-256 readback and symlink check after
detaching and remounting it read-only. Recheck both the backing drive and the APFS
volume identity and free space before using it. Limit it to disposable outputs that
can be regenerated. This drill did not exercise a full replay or registration workload.

### Priorities and evidence

1. Review the three November Xcode compilation caches first. The two earlier receipts
   cover exactly 21 files under `CompilationCache.noindex`. The Xcode property lists name
   the visualiser project. No visible handle used these three roots. A different December
   build was still mapped by the visualiser. Keep all neighbouring logs, verification
   folders, builds, annotations and databases. The operator manifest stays beside the
   local harness receipts, outside Git.
2. Review the internal visualiser build and DerivedData directories (about 2.9 GiB
   together) separately from the active external build. Keep one warm build and local
   dependencies including the 4.8 GiB Go module store. A successful offline rebuild
   is still required. Review scratch after 24 hours or 8 GiB and native outputs at
   12 GiB, following the existing disk budget. Review alone saves zero bytes.
3. Leave the 64 GiB Docker image, two November evidence images (about 73 GiB together),
   other build images, loose recordings and database backups intact. Their contents,
   users and independent recovery have not been established. A disk image may contain
   the last copy of a volume even when the engine is stopped.

| Xcode review batch                    |  Logical bytes | Allocated bytes on lidar |
| ------------------------------------- | -------------: | -----------------------: |
| Main recheck, DerivedData             | 26,843,545,600 |           26,843,545,600 |
| Following review, build-apfs-metadata | 26,843,545,600 |           26,843,545,600 |
| Following review, build               |  8,589,942,992 |            8,589,950,976 |
| Total conditional ceiling             | 62,277,034,192 |           62,277,042,176 |

Between 00:54:31 and 01:08:53 UTC, the supervised verifier hashed all 21 local files,
checked the exact NFS export and read both existing receipts and all 21 Zstandard
objects through the worker. It decoded the 2,109,335 bytes of compressed payload
in memory. All decoded lengths and SHA-256 hashes matched the live sources and
prior records. Both receipt files matched their local copies. A final check found
unchanged source identities, sizes, change and modification times and volume UUID.
The three non-empty duplicate groups contained two 1 GiB files, two 16 GiB files
and three 8 GiB files. Their 33 GiB of repeated logical content overlaps the ceiling
above. Both before and after, the volume reported 598,130,688 bytes free.

The watcher subsequently recognised the volume and reported critical pressure.
This readback established content equality for the listed files. It did not establish
a rebuild, a restore of permissions, exclusive access or safe retirement. No bytes
were copied into a new archive or reclaimed.

In the two internal visualiser build directories, 49 Swift package repository pack
files yielded 27 distinct SHA-256 hashes. The 22 exact pairs had different inodes
and repeated 218,276,002 logical bytes (218,324,992 allocated bytes on one side).
Both build directories had December 23 writes. Keep the package repositories
intact. The byte count cannot distinguish APFS block sharing or predict recovery.

### What stays local

The configured capture root contains 190 top-level September files (133,747,078,028
bytes), 45 later files under `s2/Captures` (29,126,204,412 bytes), and four Kirk
recordings (14,128,426,332 bytes). The separate HF checkout has 25 raw LiDAR files
(74,668,227,468 bytes), labels and processed scene exports. A sampled Ashbury export
declares tracks and gzip chunks. The November scene verification record covers 24
recordings and 36,757,700,785 bytes, including two direct originals. Preserve those
VRLOGs with headers, indices, chunks, filter records, tuning and run receipts.
These counts describe different sets. Never sum them as recoverable duplicates.

Keep both `sf-street-speeds` Git checkouts and original landing areas, including all
24 [controlled inputs](../../../data/experiments/corpora/README.md). The two verification
receipts agree on the ordered catalogue and 19,101,219,180 bytes. That says nothing
about equality of whole releases. Route differences, stubs, superseded exports and
unassigned files to the catalogue owner. The reconciliation scans completed on December 24 matched 23 of 25 raw LiDAR
paths by length and SHA-256 across the two checkouts (71,541,701,036 bytes).
Kirk was absent at the corresponding checkout path on Arrow, despite its verified
original. Franklin–McAllister had equal lengths but different hashes. Keep both
versions even when only a section comment differs. All 23 matching files belong to
required mirrors. None is a recovery candidate.

The internal server database listed three capture roots on lidar and 622 non-null
run recording paths. None of eight LiDAR path columns named the two November
compiler jobs or their cache directory. That limited read-only query cannot exclude
other databases, indirect links or future build dependencies.

Trace `local.mk`, launch configuration, symlinks, capture profiles, dataset indexes,
SQLite rows, WALs and referenced blobs together. The sensor data link reaches the
lidar offload tree. The Gerardus recovery workspace describes a partial cell store,
with active databases on APFS and prepared inputs and backups on lidar. Follow
[local evidence storage](local-evidence-storage.md) for the complete dependency and
disconnected cold-start checks. An absent NAS must leave review and replay usable.

## Which tool does what?

| Question                  | Scheduled rsync with a ready directory                                                     | rsync with manifest review (recommended)                                                                                   | ZFS snapshots and send                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Selection                 | Producer owns age, flags and a private ready tree. Static filters select names and types.  | Explicit file list, class, close time, archive decision and content pins. Reject any extra file.                           | Whole dataset at a point in time. No file policy.                                                                               |
| Conflict and interruption | Private partial directory can help retries. Skipping existing paths can conceal conflicts. | Compare existing bytes first. Stop on a partial, mismatch or error. Resume only the same verified batch.                   | Consistent snapshot. A resumable receive needs compatible endpoints and a saved token.                                          |
| Audit and immutability    | Itemised output describes changes. A writable tree can change later.                       | Independent SHA-256 readback and a separately protected receipt before promotion. The current script emits a preview only. | Read-only versions while retained. Administrative destruction remains possible. File receipts still needed.                     |
| Retention and restore     | Ordinary files, simplest restore. No version history unless explicitly kept.               | Immutable batch names, selectable restores and per-file provenance. Extra reads and policy checks cost time.               | Fast local rollback or replication to a separate pool. Retained blocks consume space. No protection from loss of the sole pool. |

A ready directory alone works when its producer can prove every admission rule.
Here a capture, annotation, unfinished replay and disposable cache can share a parent.
Stock filters cannot establish that a reviewer released just one of them. The wrapper
therefore reviews a bounded manifest. Leave copying to rsync and scheduling to the OS.
[Worker hygiene](worker-hygiene.md) remains useful for Linux process and NFS checks.
Its copy and removal commands and the [interactive picker](data-logistics.md) are
outside this workflow.

## Admission rules

| Class or state                                                                                                                                                                     | Earliest review and action                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Raw, unique or required evidence, cohort or HF trees, labels, receipts, active databases and their dependencies                                                                    | Pinned indefinitely. Never evict through this workflow. A separate approved archival copy retains all originals.                                                                                                                              |
| Live or unresolved worktree, unpublished changes, annotation in progress, open or mapped file, writer, quarantine, unknown owner, missing manifest, failed or partial verification | Hold regardless of age. Resolve with the owner.                                                                                                                                                                                               |
| Completed reproducible cache                                                                                                                                                       | After 14 full days from recorded closure, require explicit `archive`, an isolated batch, no users and an identified offline recipe. This spans two weekly cycles and excludes the recent active review build. Prefer rebuilding cheap caches. |
| Retired processed export                                                                                                                                                           | After 30 full days, require explicit `archive`, complete provenance and owner confirmation that review is finished. The November and December reviews overlap, so a month triggers review only.                                               |
| Verified duplicate                                                                                                                                                                 | Both hashes and lengths match, the complete relative file set agrees, and the source stayed unchanged. Keep local pending restore and retention review.                                                                                       |
| Eligible for local eviction                                                                                                                                                        | Manual decision only after dependency tracing, offline restore or rebuild, fresh verification, no open handles, explicit retirement and operator approval of exact paths. Required local evidence always stays.                               |
| Manual exception                                                                                                                                                                   | Record the owner, reason, scope, expiry and approver. Reassess at expiry. No automatic release.                                                                                                                                               |

A producer finishes in a private spool, closes and flushes files, then renames the
batch into `ready` on **the same filesystem**. Do this for new optional exports only.
Keep live work and original captures in place. `stage`, `retain`, `pinned`,
`in-use` and `quarantine` all block admission. A later modification invalidates the
close time. Review `find`, `du`, `stat`, open handles and the producer's lock together.
On Linux include mappings and bind aliases. A user-level `lsof` snapshot cannot prove
system-wide quiescence. Require exclusive producer handoff before any future transfer.

## Rehearse one sealed batch

Use Python 3.11 or later. Keep a small, operator-reviewed JSON file on the internal
disk outside Git. Use absolute physical paths to existing private directories,
separate volumes and the exact mount identities. On macOS pin the volume UUID or
the literal SMB source from `mount` without credentials. On Linux pin the filesystem
UUID or exact NFS export. Verify endpoint, account and access independently. Never
create a directory at a missing mount. This illustrative row describes seven bytes
containing `example` without a newline.

```json
{
  "version": 1,
  "source": ["/source/ready/run-1", "SOURCE-UUID"],
  "stage": ["/mnt/results/private/incoming/run-1", "arrow-local:/mnt/arrow/banshee/results"],
  "files": [
    {
      "path": "site/summary.txt",
      "class": "processed",
      "policy": "archive",
      "closed_utc": "2026-11-01T00:00:00Z",
      "bytes": 7,
      "sha256": "50d858e0985ecc7f60418aaf0cc5ab587f42c2570a884095a9e8ccacd0f6545c"
    }
  ]
}
```

```sh
git vr-watch status
git vr-storage --internal-gib 1 -- /opt/homebrew/bin/python3 -I -B \
  tools/data-logistics/archive_review.py "$plan" "$source" "$stage"
```

The Mac command assumes a read-only source and internal reporting. Include any actual
write targets and peak in the guard budget. On Linux use the distribution Python and
the same script and arguments after worker preflight. A non-zero exit holds the batch.
The script locks the local plan, reads both inventories, verifies SHA-256, rejects
conflicts and checks identities again after the preview. It rejects file and
directory paths that collide after Unicode normalisation and case folding.
This also catches aliases between a file and a parent directory. Existing
staged paths must match the source spelling and entry type exactly. `missing` lists proposed
copies and `matching` lists existing stage files. Neither is an archive receipt.
The script cannot infer ownership, absence of readers, available quota, a tested
recipe or consent. Supply only closed, trusted batches. No automatic discovery of
eligible files in live trees.

The equivalent preview for a reviewed NUL-delimited list of regular relative paths is

```sh
/usr/bin/rsync --dry-run --itemize-changes --relative --times \
  --from0 --files-from=- --ignore-existing --partial-dir=.rsync-partial \
  --bwlimit=8192 "$source/" "$stage/" < "$list0"
```

Hydra on macOS 27.3.1 reported openrsync protocol 29, compatible with rsync 2.6.9.
Its installed `man 1 rsync` delegates to `man 1 openrsync`
(`/usr/share/man/man1/openrsync.1`). The [Apple manual](https://github.com/apple-oss-distributions/rsync/blob/main/openrsync/openrsync.1)
and [upstream rsync(1)](https://download.samba.org/pub/rsync/rsync.1) describe
different implementations. The preview above ran locally. Debian 13 on arrow-worker
had no rsync package installed. Before using SSH transport, require an approved
installation, inspect both ends with `rsync --version`, `rsync --help` and the installed
manual, then repeat the fixtures across the actual pair. A direct mounted path uses
only the local binary.

- Use the explicit list and prefix each name with `./`. Avoid recursive expansion,
  link following and blanket archive mode. Static filters can exclude extra patterns,
  but they cannot select closed or released evidence. `--times` covers modification
  times only. Save modes, ownership, times and required extended metadata in the
  manifest or a tested sealed tar bundle. Reject a destination that cannot preserve
  required metadata. Use tar for many small immutable members only when the extra
  space and full restore test are affordable.
- `--ignore-existing` silently skips a conflict. Independently hash every existing
  file first, including same-size files. `--checksum` changes selection. Neither
  produces the required SHA-256 receipt. Do not use `--delete`, `--inplace`, append
  or `--remove-source-files`. Even quiescent inputs require later readback,
  dependency checks and separate approval.
- Keep partials private and on the receiving filesystem. A hidden partial stops
  this review. Inspect it before resuming the same sealed batch under the same lock.
  A fresh, separately named stage is safe if reuse cannot be proved. Local whole-file
  mode can restart a file from zero. Never depend on delta reuse or promise modern
  in-place partial handling with protocol 29. Check every exit status including
  partial transfers and vanished files. Preserve failed stages for investigation.

### What the local drill caught

On Hydra, bare names beginning with `#` or `;` disappeared from a NUL-delimited
list even with exit status zero. The `./` prefix preserved both. A six-file fixture
also covered spaces, a backslash, a newline, a nested 2,000,000-byte file and an
unlisted control. Interrupting the throttled copy returned 20. Retrying returned
zero but left a hidden partial beside the completed file. Reject that whole stage.
For this implementation use a fresh private stage after interruption. The fresh
copy and separate restore matched all six SHA-256 hashes and excluded the control.
This tested local temporary directories. The NAS path and ACLs still need a drill.

## Timers and promotion gates

1. **Report only.** After approval, run the command above once daily in a quiet
   window. Use a user LaunchAgent with a fixed `WorkingDirectory`, absolute
   `ProgramArguments`, `StartCalendarInterval` at 03:15 local time and no `KeepAlive`.
   On Linux use a oneshot service with `ExecStart` pointing to the same preview,
   a systemd timer with `OnCalendar=*-*-* 03:45:00 UTC` and `Persistent=false`.
   Use a fixed low-privilege account and private local logs. One job per source and
   stage, one reviewed plan per pair. Keep a single host responsible for promotion.
   Check exit status, report holds and stale success over 26 hours via the existing
   operator monitor or systemd `OnFailure`. Test delivery before trusting a timer.
2. **Bound the first copy trial.** Require separate approval. Cap at 256 files,
   1 GiB and 8 MiB/s with one writer. This limits a trial to less than one typical
   2.9 GB site export and roughly two minutes of payload at the cap. Check the lesser
   of filesystem space and remaining effective dataset, user and group quotas.
   Require two batch sizes for overlap plus 128 GiB reserve on the archive, enough
   for two batches the size of the observed 58 GiB backlog. Account separately for
   metadata, snapshots and staging. Unknown quota, a wrong mount, an exposed stage
   or inability to create exclusively blocks copying. Never relax the guard to fit.
3. **Copy only.** A future approved job must hold the producer lock, recheck activity
   and pins, hash sources before transfer, and run stock rsync into a fresh private
   incoming directory. Compare the complete relative file set, sizes, metadata and
   independent destination SHA-256 reads. Recheck source device, inode, size, change
   and modification times and SHA-256, plus both mount identities. Publish with a
   tested atomic no-replace rename on the same filesystem. Refuse unsupported shares.
   A check followed by ordinary rename is unsafe. Reopen final paths and verify again.
   A hard NFS call may outlive a timeout. Alert and prevent overlapping retries.
4. **Record each transition.** Use unique, create-exclusive event files outside Git.
   Include batch and policy version, host, tool version, operator, owner, UTC times,
   source and destination identities and paths, per-file metadata, lengths and hashes,
   free space before and after, exit status, previous event digest and reason. Record
   reviewed, staged, verified, promoted and restored events separately, or a hold.
   Retain the originals and a separately administered write-once copy of the ledger.
   Hash chaining alone cannot prevent replacement. Require this protection before
   unattended promotion. A repeated batch must verify the existing receipt and
   contents or stop on conflict. Never overwrite a receipt.
5. **Restore before release.** Restore into an empty private directory on a verified
   local device with sufficient budget. Check all members against the independent
   manifest, including decoded bytes for compressed objects. Test application reads,
   local inputs and a cold start with NAS access absent. Record the outcome. Retain
   required evidence locally and keep eviction outside every scheduled job.

### Scheduler examples for review

These examples deliberately run the preview only. Use a reviewed, stable checkout
and one sealed batch, with its plan outside the repository. Substitute approved paths
and supply a private log destination before installing anything. The macOS example
uses the existing Git alias. For a Linux host the service manager can run the same
Python command directly. Do not load either while the storage holds remain.

```xml
<plist version="1.0">
<dict>
  <key>Label</key><string>report.velocity.archive-review</string>
  <key>WorkingDirectory</key><string>/path/to/velocity.report</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/git</string><string>vr-storage</string>
    <string>--internal-gib</string><string>1</string><string>--</string>
    <string>/opt/homebrew/bin/python3</string><string>-I</string><string>-B</string>
    <string>tools/data-logistics/archive_review.py</string>
    <string>/private/path/plan.json</string><string>/path/to/ready/run-1</string>
    <string>/path/to/incoming/run-1</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>15</integer></dict>
</dict>
</plist>
```

For a systemd user service named `archive-review.service` and a matching timer,
the two unit files would contain

```ini
[Service]
Type=oneshot
WorkingDirectory=/path/to/velocity.report
ExecStart=/usr/bin/python3 -I -B tools/data-logistics/archive_review.py /private/path/plan.json /path/to/ready/run-1 /path/to/incoming/run-1
UMask=0077
```

```ini
[Timer]
OnCalendar=*-*-* 03:45:00 UTC
Persistent=false
Unit=archive-review.service
```

## Sharing and recovery

- Group exact duplicates by byte count and SHA-256. Count a shared inode once. Use
  hard links or `--link-dest` only for verified immutable files on one filesystem.
  Changing one alias changes the others, including metadata. Keep mutable worktrees
  independent. A [Git worktree](https://git-scm.com/docs/git-worktree) already shares
  objects. Preserve references, indexes, detached tips, staged, unstaged, untracked
  and ignored files, local configuration, submodules and LFS objects. Test a bundle
  in an empty repository and recover the separate working state before relying on it.
  Git maintenance or garbage collection addresses the object store only. Defer it
  until writers stop, recovery is proven and temporary pack space is budgeted.
- Keep the [Hub and Xet caches](https://huggingface.co/docs/huggingface_hub/guides/manage-cache)
  and Git LFS objects distinct from checkout bytes. A pointer, a cached chunk or a
  remote revision alone cannot restore unpublished data. Do not prune these stores.
- [APFS clones](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/APFS_Guide/Features/Features.html)
  share unchanged blocks on the same volume. Neither HFS+ nor exFAT provides this
  APFS facility. [OpenZFS block cloning](https://openzfs.github.io/openzfs-docs/Basic%20Concepts/Data%20Storage/Block%20Cloning.html)
  requires filesystem support and a caller that requests sharing. It does not find
  duplicates. Arrow feature flags and clone support through the export are unverified.
  Avoid global [deduplication](https://openzfs.github.io/openzfs-docs/Basic%20Concepts/Data%20Storage/Deduplication.html)
  and its lookup and memory cost. Measure compression, actual allocation and
  snapshot-held bytes independently. A second directory or a snapshot can help
  restore a file. Use [ZFS send](https://openzfs.github.io/openzfs-docs/man/master/8/zfs-send.8.html)
  to independent storage for protection against loss of the pool.

## Acceptance checks

Run `python3 -m unittest discover -s tools/data-logistics -p test_archive_review.py`.
Fixtures cover the installed preview when available, mocked mounts, partial transfers,
changed sources, incorrect digests, protected inputs, symlinks and dirty worktrees.
Before rollout, exercise a real disconnection on disposable storage, concurrent writers,
quota exhaustion, interrupted retry, exact metadata restore and a conflicting promotion.
Verify alarms, immutable receipts and an offline cold start. Compare free bytes again
after any separately approved operator action. No timer, NAS change or deletion is
part of this review.
