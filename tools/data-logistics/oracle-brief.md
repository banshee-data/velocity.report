# Oracle brief: is data-logistics the right architecture?

A question set for an outside reviewer. Attach [data_logistics.py](data_logistics.py),
[growth.py](growth.py) and the
[local evidence storage policy](../../docs/platform/operations/local-evidence-storage.md).
We want a candid verdict, including "throw it away and use X".

## Situation

One macOS workstation (Apple silicon, APFS, 460 GiB internal SSD) runs many coding-agent
sessions in parallel (Claude Code and Codex). Each session makes git worktrees and scratch
folders: under `/private/tmp`, `~/.codex/worktrees` and `<repo>/.claude/worktrees`.
Each holds a 0.5 to 4 GiB checkout, Go and pnpm caches, and replay output.
Nobody owns their cleanup.

Over two weeks the internal disk went from 2 GiB free to 93 GiB, back down to 4 GiB, up to
35 GiB, then down to 2 GiB. `/private/tmp` alone grew from about 0 to 53 GiB in a few days,
across roughly 1,800 folders. Each recovery was done by hand, with throwaway shell scripts.

Storage available:

| Store          | What it is                        | Measured speed             | Role                               |
| -------------- | --------------------------------- | -------------------------- | ---------------------------------- |
| Internal SSD   | APFS, 460 GiB                     | fast                       | work in progress                   |
| `lidar`        | 2 TB USB 3 HDD, HFS+              | 27 MB/s read, 9 MB/s write | required evidence, must stay local |
| NAS `arrow`    | TrueNAS (ZFS), SMB shares, 18 TiB | about 30 MB/s via SMB      | archive only                       |
| Two USB 2 HDDs | exFAT, 1.2 TiB and 0.6 TiB free   | 33 MB/s, about 70 IOPS     | unused so far                      |

Policy constraints: required evidence must stay readable with the NAS disconnected. Every
copy is verified by an independent SHA-256 re-read before an original is removed. The user,
not an agent, performs deletions.

## What we built

- `data_logistics.py` scans candidate roots. For each folder it records size, newest mtime,
  git state (uncommitted changes, unpushed commits, PR state from `gh`) and `lsof` users.
  A curses picker sends each folder to lidar, the NAS, both, or "delete" (git checkouts whose
  work is all on a remote only). The tool then runs rsync, hashes both sides, re-checks
  mtimes and `lsof`, removes the original and writes a receipt.
- `growth.py` records folder sizes into a SQLite file on a timer. Samples are thinned to
  hourly for 2 days, daily for 14 days, weekly for 13 weeks and quarterly for about two
  years. It shows growth over 1 hour, 24 hours and 7 days, plus whole-volume usage.

## Questions

### 1. Architecture

1. Is a user-space scanner plus picker the right shape at all? Or is the real problem that
   agent sessions create unbounded scratch with no owner or lifetime? If so, the fix is at
   creation time: per-session quotas, TTLs, or a single scratch root with an expiry policy.
2. If you keep a tool, what should be the source of truth for "safe to remove"? Today it is
   heuristics: git state, PR state, mtime and `lsof`. Is there a sounder signal, such as a
   lease file written by the session, a process tree or a launchd job label?
3. Copy, verify, then delete is implemented by hand (rsync plus our own SHA-256 manifests).
   Should that be delegated to an existing tool that already handles verification and
   resumption, for example `rclone check` or `rclone copy --checksum`, git-annex, DVC, or
   restic or borg snapshots?

### 2. OS-level accounting instead of scanning

4. **APFS:** would a dedicated APFS volume for agent scratch, created with
   `diskutil apfs addVolume … -quota … -reserve …`, give cheap, exact accounting through
   `df`? Would it give a hard ceiling that protects the system volume? What are the pitfalls:
   snapshots, purgeable space, Spotlight, and Time Machine local snapshots counting against
   the container?
5. **Growth without rescans:** can FSEvents (`fseventsd`, or `fs_usage` for live tracing)
   attribute write volume to folders and processes, so the tool learns what is growing
   without walking 50 GiB every 15 minutes? Is Endpoint Security or `fs_usage` practical
   for a background accountant, or too heavy?
6. **Existing indexed `du` tools:** do `duc`, `ncdu --export`, `gdu`, `dua` or `diskus`
   already cover the size history and growth view? Is there anything maintained that keeps
   time-series directory sizes?
7. **Agent-specific:** do Claude Code and Codex have supported settings for the worktree and
   tmp location, or for cleanup and TTL? Should scratch move to a volume we can quota?

### 3. Storage pools and dataset moves

8. Is the internal-disk, USB-HDD, NAS hierarchy sensible, or should the attached HDDs be
   pooled? For example: one large ZFS pool (OpenZFS on macOS) or APFS volumes, or turning
   the NAS into the working tier through iSCSI or NFS rather than SMB. What gives verified,
   resumable moves for datasets: `zfs send`/`recv` with checksums end to end, versus file
   copies over SMB?
9. On the NAS side, should each dataset be its own ZFS dataset with `quota`/`refquota`, so
   `zfs list -o used,usedbysnapshots` gives accounting for free? Would that make our
   manifest-and-receipt layer redundant?
10. Are exFAT USB 2 drives worth using at all, at about 70 IOPS with no checksums? Or only
    as cold, write-once copies?

### 4. Growth database design

11. Is the thinning schedule sensible: hourly for 2 days, daily for 14 days, weekly for
    13 weeks, quarterly for 8 quarters? Should we keep the newest sample in each bucket,
    as now, or the maximum?
12. Would an RRD-style store such as RRDtool or Whisper, or a node-exporter textfile plus
    Prometheus, be a better substrate than a hand-thinned SQLite table?

### 5. Risks we may be missing

13. What failure modes in "copy, verify, remove" are not covered by our checks? Examples:
    APFS clones and sparse files (a copy can be larger than its source), hard links,
    extended attributes and resource forks, SMB name mangling of `"?:` characters (already
    seen once), files that are open but not reported by `lsof`, and git worktrees whose
    admin entry outlives the folder.
14. Is it a mistake to let one tool both delete git worktrees and move arbitrary folders?
    Should those be two tools with different trust levels?

## What a useful answer looks like

A recommendation, ranked: keep, reshape or replace. Name the replacement where one exists,
with the concrete macOS or TrueNAS commands. Then list the two or three changes with the
largest effect on "the internal disk never fills again without warning".
