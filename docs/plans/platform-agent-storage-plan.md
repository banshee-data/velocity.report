# Disk budgets for unattended work

Keep short builds fast and leave room to checkpoint a long run. This plan covers one Mac
running several agents against the same repository. Its first control is an opt-in check
before a job starts. Automatic monitoring and hard quotas are follow-up work.

- **Status:** In progress
- **Canonical:** [Data logistics](../platform/operations/data-logistics.md)

## Where the space went

The December 2026 audit used Git's worktree inventory, per-checkout status, allocated
sizes, open files, and the local data-logistics receipts. These are point-in-time
measurements. Shared blocks, snapshots, sparse files, and hard links mean a directory
total can differ from the space a removal returns. Measure free space again after each
approved change. Several rows below overlap.

| Measurement             | Finding                                                                                                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Previous worktree moves | Five removal receipts from 5–6 December cover 284,246 files. The matching plan estimated 6.61 GiB. Fourteen further planned folders still existed.                                     |
| Branch backup and trim  | A verified NAS bundle covered 799 branch tips. The trim removed 497 merged local refs. All 71 checkout paths in the backup inventory were still registered. Three more had been added. |
| Live checkouts          | One primary, 48 linked on the internal disk (43.8 GiB), and four linked on the evidence drive (2.2 GiB). The largest internal one occupied 4.53 GiB.                                   |
| Stale registrations     | Of 21 prunable entries, 20 still had directories with about 0.93 GiB of files. Pruning metadata leaves those files behind.                                                             |
| Seven-day sweep         | Seven candidates totalled about 7.7 GiB. Four tips matched merged PRs. Three need a separate history review. Ignored files, unpushed commits, and open handles still need checking.    |
| Internal disk           | About 40.7 GiB free on 460 GiB. The checkout's native build and test directories occupied 5.4 GiB. System temporary storage held 18.4 GiB, including linked checkouts.                 |
| Attached lidar drive    | About 4.1 GiB free on 1.8 TiB. The work directory occupied 178 GiB, evidence 252 GiB, the recording directory 122 GiB, and a Docker disk image 64 GiB.                                 |
| Other storage           | Two attached exFAT volumes had about 1.1 TiB and 572 GiB free. The SMB archive had about 17 TiB free. None of that capacity contributes to either local reserve.                       |

The primary checkout read captures from the attached volume. Its relative recording,
plot, and annotation paths also reached that volume through a symlink. A linked checkout
can resolve the same relative paths to a different device. Resolve every output path
before budgeting a run. The live server held a separate internal SQLite database and
its WAL open.

## Restore headroom first

Keep new campaigns, scene publication, bulk copies to lidar, and new checkouts on hold.
Read-only review, bounded maintenance, and reuse of an idle checkout can continue under
supervision. The first recovery targets are **64 GiB free internally** and **192 GiB free
on lidar**. At the audit these required roughly 24 GiB and 188 GiB respectively. The
checkout sweep alone cannot do this.

1. Protect temporary recordings immediately. A temporary parent held 4.5 GiB of replay
   data beside a broken checkout. Establish ownership, completeness, and another verified
   local copy before retiring any part. A temporary path can expire independently of Git.
2. Review finished native jobs first. Two test DerivedData directories accounted for
   4.9 GiB. Check processes, retain the requested test evidence, and confirm the local
   build recipe and cached inputs. Inspect the 5.4 GiB in the primary checkout separately.
   Keep the latest successful build warm. A 2.1 GiB temporary branch verification folder
   also deserves a check for unique audit records before retirement.
3. Recheck the seven worktrees. Start with the four merged heads from #1036, #1401,
   #1410, and #1443. Check ignored material even on a clean branch. Keep the native
   review proposal, ARM64 build work, and road preview until their unique work is
   accounted for. Preserve the survey-lane edits. Check every residual temporary
   directory against its original commit before pruning registration metadata.
4. On lidar, inspect build caches separately from the inputs and results in each work
   directory. The largest three were about 73, 39, and 37 GiB. The first contained
   evidence disk images. Treat every image as opaque until its contents and consumers
   are identified. The Docker daemon was unavailable, so its image's reclaimable space
   is unknown. Check the engine's disk location, volumes, and build cache before using
   its own maintenance tools. An incomplete archive of the Docker image cannot be
   used for recovery. Three inactive Xcode compiler caches outside the current build
   directories account for 58 GiB of the measured total. Even recovering them all
   would leave about 62 GiB free on lidar, below the 128 GiB reserve.
5. Arrange more directly attached capacity if these checks cannot restore the reserve.
   A dedicated 4 TB or larger SSD is the starting proposal. Size it against the full
   retained dependency set, the next campaign's peak, and migration overlap. Verify the
   recovered copy before switching the mount. Keep the old volume intact for rollback.

Use [data logistics](../platform/operations/data-logistics.md) for inspection. The
worktree-only picker defaults to the Claude folder. Include both Codex roots, temporary
trees, and sibling checkouts in the inventory. Its move actions can remove the source.
Keep unattended maintenance read-only. The user reviews and applies any removals under
the [free-space procedure](../../.claude/skills/free-space/SKILL.md).

## Budget each phase

These are initial operating limits. Review them after a week of measured high-water
marks. Give each phase a worst-case additional allocation on **each** destination.
Include downloads, unpacking, caches, compiler intermediates, WAL growth, temporary
copies, verification, and the space to finish a checkpoint. Round up to whole GiB.
An unknown peak requires a bounded pilot or a smaller batch before unattended use.

| Resource                  | Normal target                            | Hold new work                                                                       | During a running phase                                                                        |
| ------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Internal SSD              | At least 64 GiB free                     | Projected free below 48 GiB                                                         | At 48 GiB stop admitting phases. At 32 GiB checkpoint the owned writer and escalate.          |
| Attached lidar            | At least 192 GiB free                    | Projected free below 128 GiB, wrong identity, missing directory, or read-only mount | At 128 GiB end the batch at its next safe boundary. At 64 GiB request an immediate safe stop. |
| Internal linked checkouts | Four active, two review slots, two spare | More than eight or over 16 GiB combined, including predicted growth                 | Review any one over 2 GiB. Route bulky build products outside the checkout.                   |
| Heavy writers             | One foreground phase per account         | Another guarded command holds the lock                                              | Keep independent reading, editing, and remote CI available.                                   |

The primary checkout is outside the linked quota. Its writes still count against free
space. At 48 linked checkouts the backlog is 40 above the limit. Reuse a clean, idle
checkout only with its previous branch preserved and after checking ignored files,
open handles, and the owning session. Do not create disposable checkouts in temporary
storage or evidence folders. For read-only comparison, prefer Git objects and diffs.

## Configure the first check

Use the [data-logistics preflight](../../tools/data-logistics/preflight.py) from a
checkout containing this change. The Make target accepts machine overrides in the
untracked `local.mk`. The four values are `AGENT_INTERNAL_FLOOR`, `AGENT_LIDAR_FLOOR`,
`AGENT_MAX_LINKED`, and `AGENT_MAX_LINKED_GIB`. Each checkout has its own `local.mk`.
Keep one reviewed profile outside the worktrees and include it in each local override.
Pin `VR_LIDAR_UUID` in the launch environment after manually verifying the intended
disk with `diskutil info /Volumes/lidar`. Never learn the expected identity from the
current mount on each launch.

```bash
make agent-storage-check ARGS='--internal-gib 2 --new-worktree --linked-gib 2'
make agent-storage-check ARGS='--internal-gib 12 --linked-gib 1'
make agent-storage-check ARGS='--internal-gib 4 --lidar-gib 80 --lidar-output /Volumes/lidar/evidence'
make agent-storage-check ARGS='--internal-gib 12 -- make test-mac'
```

The figures illustrate syntax. Estimate the actual command before use. Include
`--linked-gib` for any growth inside linked checkouts. It is part of the internal
estimate. Add `--new-worktree` before adding a checkout. Supply each actual, existing
lidar output directory with a separate `--lidar-output`. Check resolved
`LIDAR_VRLOG_DIR`, `LIDAR_PLOTS_DIR`, `LIDAR_ANNOTATION_DIR`, the database, and any
staging area. Keep `LIDAR_PCAP_DIR` separate. Do not create a substitute mount directory.

A check without a command makes no reservation. With `--`, the launcher takes a
non-blocking per-user lock before checking and passes the lock descriptor to the
foreground command. Wrap the outermost phase only. Keep the descriptor open and avoid
detaching children. Invoke the Python script directly with an argument vector for
paths with spaces or generated commands. Make's `ARGS` is for trusted shell input.
A failed check must stop the launcher. Make and the Python script both return non-zero
on a hold. Neither removes data.

This is admission control for participating commands. Direct Git, IDE, application,
and shell writes bypass it. It checks declared paths and estimates at launch. It
cannot police later writes or reserve blocks against other processes. A setup script
runs too late to prevent the checkout that invoked it. Arrange the check in the
parent launcher, before allocating the checkout, then again before each heavy phase.
Keep recovery tools usable when the policy refuses a job.

## Activate the optional Make profile

Place the [Make include](../../tools/data-logistics/agent-storage.mk) and the matching
preflight script together in a trusted, local directory outside disposable checkouts.
Include the Make file at the end of the checkout's untracked `local.mk`, after setting
the paths, limits, and pinned UUID. The include checks selected explicit Make goals
before any parallel prerequisites run. The two goal lists in that file are authoritative.
Help, status, recovery, and unrelated targets remain available.

The profile assumes 12 GiB of additional internal use for a build and 2 GiB within a
linked tree. Set `AGENT_INTERNAL_GIB` and `AGENT_LINKED_GIB` to the real peaks before
larger jobs. LiDAR writers require an explicit `AGENT_LIDAR_GIB` estimate. Include
temporary and final outputs for all goals if invoking more than one. For the foreground
lock, put the whole Make command after the launcher's `--`. The Make include alone
checks capacity without acquiring the foreground lock.

The audited Mac uses a private copy in the common Git directory. The repository-local
`git vr-storage` alias runs the preflight. The `git vr-worktree-add` alias budgets
2 GiB for a new checkout and wraps `git worktree add`. If the checkout needs more,
use the launcher with the larger estimates and the Git command after `--`. Other
checkouts need their own include for the Make checks. Keep the installed copy in sync
when updating the script. Roll back by removing the local include and these two aliases
after stopping launchers. There is no system-wide Git hook.

## Keep fast work local

| Area                     | What to change                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build products           | Keep one warm native build and one test slot on fast local storage. Key by toolchain and checkout. Use `MAC_TEST_DERIVED_DATA`, `VISUALISER_BUILD_DIR`, `IOS_BUILD_DIR`, and `IOS_PERCEPTION_BUILD_DIR` per job. Never share a mutable output directory between concurrent builds. Review at 12 GiB combined.                         |
| Dependencies             | Reuse the matching web cache with `make activate-web-cache`. Check lockfiles and runtime versions first. Keep one Go build cache and one pnpm store per compatible toolchain. Inspect project-local stores, virtual environments, and duplicate downloads before eviction. Preserve offline module sources, models, and build inputs. |
| Scratch and logs         | Give each job a named private `TMPDIR`, owner, peak, and expiry. Review scratch at 8 GiB or 24 hours after completion. Rotate diagnostic logs at 50 MiB with three generations. Preserve failure evidence and index any retained outputs before retiring scratch.                                                                     |
| Databases and recordings | Monitor the database, WAL, referenced blobs, recording chunks, packs, and sidecars together. Stop the owner or use a supported consistent backup. Never remove an open WAL or assume a dated database is redundant.                                                                                                                   |
| Other growth             | The scan found 10.1 GiB of simulator state, 12.4 GiB in the user's Library cache directory, 6.1 GiB in home caches, and 4.1 GiB in the library's pnpm directory. Use application controls to review runtimes, profiles, extensions, and caches. Preserve sessions, credentials, and project state.                                    |

## Offload without slowing the pipeline

- Keep source, the hot compiler cache, and small active databases on the internal SSD.
  For a hard upper bound on disposable output, provision a separate quota-limited APFS
  scratch volume on a fast local SSD. Start at 32 GiB for a single writer. An internal
  APFS volume shares the container's free space, so retain the internal reserve check.
  Never reformat an occupied drive as part of cleanup.
- Keep all required large working files and evidence on the directly attached lidar
  volume under the [local evidence policy](../platform/operations/local-evidence-storage.md).
  Send retired data to the verified Arrow archive. Reserve spare exFAT drives for optional extra copies. Avoid live repositories,
  databases, package stores, or sole copies there. Preserve links and permissions inside
  a portable archive where needed. Never divert failed writes to another drive.
- Stop writers or take a consistent snapshot. Inventory source paths, links, indexes,
  database references, and blobs. Check the exact destination identity, writable mount,
  capacity, and peak overlap. Copy into a new directory, re-read every destination file,
  compare the complete path, size, and SHA-256 manifest, and test a restore. Keep receipts
  outside Git. Failed or partial copies leave the source intact.
- Queue optional final archives for the NAS after the job. Pack many small files locally
  if the space budget permits. Verify bundles by restoring into an empty repository and
  comparing refs. Save dirty files, index changes, ignored evidence, and detached work
  separately. A bundle of branch tips covers none of those by itself.
- After a local migration, update configuration and embedded paths, then cold-start
  replay, review, and alignment with the NAS disconnected. Keep originals until the
  operator approves retirement. An archive receipt alone never releases local evidence.

## Rollout and proof

- [x] Measure the existing inventory and add an opt-in check with regression tests.
- [ ] Reclaim or provision capacity. Confirm both recovery targets with fresh free-space readings and reduce the checkout backlog by review.
- [ ] Route unattended launchers through the check. Test a second concurrent job, a missing or wrong disk, a full destination, and a failed copy with a disposable fixture.
- [ ] Sample volume free space every 30 seconds during jobs. Use the last five minutes of growth to warn if a reserve is less than 15 minutes away. Alert once per threshold, pause the queue, and checkpoint only owned jobs through supported controls. Never kill unrelated processes.
- [ ] Record directory sizes hourly with `tools/data-logistics/growth.py record` and compare `report` over one hour, one day, and seven days. Include both Codex roots, Claude worktrees, scratch, and dedicated build roots. Keep the slow scan outside the launch path. Record volume identity and errors so a missing disk cannot look like recovered space.
- [ ] Test a bounded overnight run with the NAS offline. Check free-space minima, throughput against a warm build, recovery from interruption, alarm delivery, and manual resume above the recovery targets. Enable unattended publication only after this passes.
