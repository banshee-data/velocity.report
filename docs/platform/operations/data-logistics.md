# Data logistics: moving folders off the internal disk

`make data-logistics` frees internal-disk space when agent worktrees, `/private/tmp` and
scratch folders fill it. It lists the candidates, you pick which ones go where, and it copies
each one to the lidar volume, the NAS or both. A folder is removed from the internal disk only
after every copy has been verified.

It follows the [local evidence storage policy](local-evidence-storage.md): required evidence
belongs on lidar, and the NAS is an archive. Send a folder to the NAS alone only when no local
work needs it.

Before an unattended build, new checkout, or replay, use the
[storage preflight](../../plans/platform-agent-storage-plan.md#configure-the-first-check)
to check peak growth on each destination. The picker and the growth report are separate
tools and do not enforce those limits.

For a sealed batch of optional files, use the [archive review](archive-review.md). It runs
a read-only rsync preview and leaves every source in place.

## Quick start

```bash
make data-logistics-scan                   # read-only table: size, idle time, git and PR state
make data-logistics                        # curses picker
make data-logistics ARGS='--min-mb 1000'   # only folders of 1 GB or more
make data-logistics-worktrees-dry          # agent worktrees of 500 MB+: check every step
make data-logistics-worktrees              # the same, for real
```

Candidates are the top-level folders, 100 MB or larger, under each root:

- `/private/tmp`, where Codex and agent scratch checkouts land
- `~/.codex/worktrees`
- `~/code/velocity.report/.claude/worktrees`
- `~/vr-scratch`

To change the roots, add `--root DIR` once per root, or set `DATA_LOGISTICS_ROOTS` to a
colon-separated list.

## What the table shows

Each row shows the folder's size, how long since anything inside it changed, and, for git
checkouts, the branch, uncommitted changes, commits that are on no remote, and the branch's
pull request (looked up with `gh`, one call per repository).

| Colour | Meaning                                                                         |
| ------ | ------------------------------------------------------------------------------- |
| green  | idle: nothing changed recently, no open PR, nothing uncommitted or unpushed     |
| yellow | possibly active: changed within `--recent-hours` (24 by default), open PR, work |
| red    | a process has a file open inside it                                             |

You can still select a yellow row. The picker shows why it looks active, and the copy
re-checks at the last moment.

## Picker keys

| Key   | Action                                                                      |
| ----- | --------------------------------------------------------------------------- |
| `l`   | copy to lidar, verify, remove the original                                  |
| `n`   | copy to the NAS, verify, remove the original                                |
| `b`   | copy to both, verify both, remove the original                              |
| `w`   | git checkouts: save only the uncommitted work to lidar, remove the checkout |
| `x`   | remove without copying: only for git checkouts whose work is on a remote    |
| space | clear the row's choice (pressing the same key again also clears it)         |
| `I`   | mark every idle row for lidar                                               |
| `h`   | hide rows that look active                                                  |
| Enter | review the selection; then `y` runs it, `s` saves the plan and quits        |
| `q`   | quit without changing anything                                              |

`x` is refused for folders that are not git checkouts, and for any checkout with
uncommitted changes, commits on no remote, or an open pull request. Branches and commits
stay in the main repository. A linked worktree is removed with `git worktree remove`, so its
entry in `git worktree list` goes as well.

## Choosing an action for a git checkout

A checkout is mostly files that are already on GitHub. Copying it whole is slow: a worktree
holds 50,000 or more small files, and over SMB each one costs several network round trips,
so one checkout can take hours to reach the NAS. Pick by what the checkout holds:

| Checkout state                                | Key | Time                       |
| --------------------------------------------- | --- | -------------------------- |
| clean, every commit on a remote, no open PR   | `x` | seconds                    |
| some uncommitted files or unpushed commits    | `w` | seconds to a minute        |
| ignored build output or data you need to keep | `l` | minutes; the NAS is slower |

`w` writes `<lidar dest>/<folder name>.work/` and verifies it before removing the checkout:

| File              | Contents                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| `files.tar`       | every modified, added and untracked file as it was on disk                                        |
| `changes.patch`   | `git diff HEAD --binary`, for applying to a fresh checkout                                        |
| `staged.patch`    | `git diff --cached --binary`: the index, which can differ from the file on disk                   |
| `unpushed.bundle` | commits on no remote (for a standalone clone, from every local ref: branches, tags, notes, stash) |
| `info.json`       | source path, repository, branch, `HEAD` and each saved file's SHA-256                             |

`files.tar` also records the checkout root and the folders above each saved file, so `tar -xpf` restores a private
folder's mode. It is read back and every file's hash and folder's mode is checked; the bundle passes
`git bundle verify`, and its pack is read in full with `git index-pack`, since `verify` alone
checks only that the bundle's prerequisite commits exist. Ignored files (build output, caches) are not saved. Use `l` for a
checkout whose ignored files matter. Standalone clone stash commits are saved in the bundle;
linked worktree stashes stay in the main repository. A full move of a linked worktree
refuses staged changes because its copied `.git` file does not contain the index. Use `w`
to preserve the staged patch, or commit the changes before doing a full move.
`x` and `w` refuse a standalone clone whose LFS store holds any object, pushed or not: a
push with `--no-verify` sends commits without their LFS files, so a pushed branch does not
prove the remote has them, and a bundle keeps only LFS pointers. Use `l` to copy the whole
checkout, `.git/lfs` included.
`x` and `w` also refuse a checkout with a rebase, merge, cherry-pick, revert or bisect in
progress (a moved linked worktree is refused too): an autostash and the operation's state
live only in its git directory. Finish or abort it first.
The store checked is `.git/lfs` and, if set, the one `lfs.storage` names; a store that
cannot be read counts as holding content.
`x` and `w` refuse a checkout with tracked files marked assume-unchanged or skip-worktree
(and present on disk): `git status` cannot show edits to them. Both patches are written as
plain diffs (no external diff helper or textconv) and checked to apply to `HEAD`, and a
commit made while `w` runs keeps the checkout.
`x` and `w` refuse any checkout with submodules, initialised or kept in `.git/modules` after
`git submodule deinit`: their commits live in the
checkout's own git directory, which may hold submodule commits no remote has. Use `l`.
`w` refuses a checkout whose submodule or nested repository has changes, because those are
whole directories the patch and file list do not capture; use `l` for those.
`w` also refuses a checkout where a changed file, or a folder holding one, carries extended attributes (other than the
few macOS adds itself, such as `com.apple.provenance` and `com.apple.quarantine`):
`files.tar` would not keep them. Use `l`. With `core.filemode=false`, `x` and `w` also refuse a tracked file whose executable bit
differs from git's: git status hides that change. `x` and `w` likewise refuse when an unchanged
tracked file, or a directory holding one, carries such an attribute (a resource fork, Finder
info or a `user.*` tag): git status does not see it and the remote does not hold it; both
check again just before removal. `w` refuses when the unpushed commits cannot be
listed, and before removal it compares `HEAD`, those commits, and the staged and unstaged
diffs with what it saved, so a deletion made after the save keeps the checkout.

### Restore a saved checkout

Restore into a fresh directory, never over existing work. Set `archive` to the absolute
path of the trusted `.work` folder and `repository` to the original remote. The bundle can
be absent when all commits are on the remote. Use the recorded HEAD, not the current remote
branch tip. Stop if any command fails.

```bash
(
  set -eu
  head=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["head"])' "$archive/info.json")
  git clone --no-checkout -- "$repository" restored
  cd restored
  bundle="$archive/unpushed.bundle"
  if [ -f "$bundle" ]; then
    heads=$(git bundle list-heads "$bundle")
    while read -r _ ref; do
      case "$ref" in
        HEAD) git fetch "$bundle" HEAD:refs/data-logistics-recovered/HEAD ;;
        refs/*) git fetch "$bundle" "$ref:refs/data-logistics-recovered/${ref#refs/}" ;;
      esac
    done <<< "$heads"
  fi
  git switch --detach "$head"
  if [ -s "$archive/changes.patch" ]; then
    git apply --whitespace=nowarn "$archive/changes.patch"
  fi
  if [ -s "$archive/staged.patch" ]; then
    git apply --cached --whitespace=nowarn "$archive/staged.patch"
  fi
  tar -xpf "$archive/files.tar"
  git status --short --untracked-files=all
)
```

The working-tree patch restores tracked deletions; the staged patch restores the index
without overwriting working files. Extracting the tar last restores exact saved bytes and
untracked files. To resume on a branch, run `git switch -c <new-branch>` from `restored`.
Use `git for-each-ref refs/data-logistics-recovered/` to find other saved tips. For example,
`git stash store refs/data-logistics-recovered/data-logistics-stash/0` restores the newest
bundled stash to the stash list; store older entries first if you want the original order.

## What a move does

For each selected folder, in order:

1. Refuse if a process has a file open inside it, if `lsof` cannot run (unknown counts as in
   use), or if a destination volume is not mounted. Read the folder's git state again rather
   than trusting the scan or a saved plan: a checkout that has gained uncommitted files or
   commits since then is judged on what it holds now.
2. Pick a destination name nothing has used: `<folder name>`, or `<folder name>-2` and so on
   if an earlier offload of a same-named folder is already there. An atomic lock directory
   in each destination prevents concurrent offloads from choosing the same name. If a crash
   leaves `.data-logistics-offload.lock` behind, remove the empty directory only after checking
   that no offload is still running. Nothing is overwritten.
3. Hash every file in the source (SHA-256). Symlinks are recorded by target, not followed.
4. Copy to each destination with `ditto` on macOS (`rsync -aX` elsewhere), which keeps symlinks,
   modes, times and extended attributes. On the NAS, a folder with 2,000 files or more is written
   instead as one uncompressed `<name>.tar`, which turns hours of per-file round trips into
   one sequential write. `--no-pack` turns this off. Copies to lidar are always plain folders.
5. Re-read and hash every destination file (or every file inside the tar), and compare it
   with the source manifest. Any missing or different file keeps the source. Permission
   bits of every file and directory are part of the manifest too: `chmod` does not change
   modification times, so only this comparison catches a mode changed during the copy.
   Extended attributes, the folder's own included, are part of the manifest (except the
   few macOS adds itself, such as `com.apple.provenance`; a resource fork counts), so one that did not survive the copy keeps the source. A tar cannot hold
   them: a folder with such attributes is kept rather than packed; use `l` or `--no-pack`.
   A named pipe, socket or device keeps the folder: reading one can block, and no copy holds
   it.
6. For a linked worktree, write `<name>.unpushed.bundle` beside each copy when it has commits
   on no remote. The copy's `.git` is only a pointer into the main repository, and a detached
   `HEAD`'s commits would otherwise become unreachable once the worktree is removed.
7. Write `<name>.data-logistics-receipt.json` next to each copy. It holds the manifest, the
   source path, branch, `HEAD` and the times.
8. Keep the source if anything inside it changed after the copy started, or if a process
   now has a file open in it. The whole source is hashed again and compared with what was
   verified, which also catches a file moved in with an old timestamp. For `x`, check the git state once more.
9. Remove the source, and append the receipt to
   `~/.local/state/data-logistics/receipts.jsonl`.

Each folder is reported as `REMOVED` or `KEPT` with the reason. Internal free space is shown
before and after.

The default destinations are `/Volumes/lidar/offload/internal-<date>` and
`/Volumes/banshee-results/internal-offload-<date>`. Override them per run with
`--lidar-dest` and `--nas-dest`, or set them per machine in `local.mk`:

```make
DATA_LOGISTICS_LIDAR = /Volumes/lidar/offload/internal
DATA_LOGISTICS_NAS = /Volumes/banshee-results/internal-offload
```

## Saved plans

Pressing `s` in the review screen writes the plan to
`~/.local/state/data-logistics/plan-<time>.json`. The plan lists each folder, its destination
and its git state at scan time, plus the destination roots and the roots searched for
symlinks into the folders, which `apply` searches again. Run it later, or check it first:

```bash
/usr/bin/python3 tools/data-logistics/data_logistics.py apply PLAN.json --dry-run
/usr/bin/python3 tools/data-logistics/data_logistics.py apply PLAN.json
```

Every check runs again when a plan is applied, so a folder that became active since the
scan is kept.

## Which folders are growing

`make data-logistics-growth` shows which folders are growing, and how fast. It records folder
sizes in `~/.local/state/data-logistics/sizes.sqlite3` (`DATA_LOGISTICS_DB` overrides it),
rescans every 15 minutes (`--every` changes this), and shows the change over the last hour, day
and week. Press `s` to change the sort, `r` to rescan now and `q` to quit.

```bash
/usr/bin/python3 tools/data-logistics/growth.py record          # one scan, for launchd or cron
/usr/bin/python3 tools/data-logistics/growth.py report --json   # growth from recorded samples
/usr/bin/python3 tools/data-logistics/growth.py watch --depth 2 # also each folder's children
```

Old samples are thinned so the file stays small:

| Sample age       | Samples kept |
| ---------------- | ------------ |
| up to 2 days     | hourly       |
| up to 14 days    | daily        |
| up to 13 weeks   | weekly       |
| up to 8 quarters | quarterly    |

Anything older than 8 quarters (about two years) is dropped.

## Limits

- Hashing reads every byte twice per destination. A NAS copy over SMB runs at network speed,
  and lidar is a USB disk that other jobs share. Unpack a NAS `.tar` with `tar -xf` before
  using its files.
- Before running a plan, the tool indexes the symlinks under the scan roots, `~/code` and
  `~/.local/state` (`DATA_LOGISTICS_REF_ROOTS` replaces that list) and keeps any folder that a
  link from outside it points into: moving it would leave the link dangling. A repository
  elsewhere that borrows objects from one inside the folder (`objects/info/alternates`)
  counts as such a link, as does a checkout elsewhere whose `.git` file points into it.
  A checkout's `.git` file is followed to its git directory, wherever that is kept, so a
  `--shared` clone made with `--separate-git-dir` counts as a borrower too.
  A repository elsewhere whose `lfs.storage` names a store inside the folder counts as well,
  as does a storage symlink inside its git directory (such as `.git/lfs` or
  `.git/objects/pack`) that leads into the folder. So does a checkout elsewhere whose
  submodule URL (its config, or `.gitmodules` for a submodule not yet initialised) names the
  folder by absolute path, or relative to a local default remote (`url = ../supplier.git`):
  `git submodule update --init` would fetch from it. Such URLs are read after Git's
  `url.<base>.insteadOf` rewrites. A relative
  `core.hooksPath` is read from both the working tree and the git directory, where receive
  hooks run. A linked worktree that is offline still counts through its admin directory:
  its hooks, attributes, excludes and template files, and its `lfs.storage` (a relative
  one read from the common git directory).
  The index is
  taken again just before each folder is removed, so a link made during a long copy also
  keeps it. It does not
  search databases, indexes or configuration for paths. If other work refers to a folder that
  way, trace and update those references first, as the
  [storage policy](local-evidence-storage.md#cleanup-and-moves) describes.
- A repository that owns linked worktrees outside the selected folder is kept, whatever
  the action: those worktrees keep their commits and index in its `.git`. The same holds for a
  submodule repository kept in its `.git/modules`, even after `git submodule deinit`. Remove or move
  them first.
- The same holds for git checkouts nested anywhere inside the selected folder: one whose
  git directory lies outside it (a linked worktree or submodule of another repository), or a
  nested repository with worktrees outside it, keeps the whole folder. A self-contained
  nested repository is copied with the rest; `x` and `w` refuse any nested checkout, since
  they would not keep its commits. A linked worktree moved
  together with its repository, and a clone borrowing objects from one beside it
  (`git clone --shared`, `objects/info/alternates`), record absolute paths, as does a
  symlink with an absolute target inside the folder; a relative symlink leading outside it
  (`../evidence`) is made absolute in the copy, and an absolute `lfs.storage` inside the
  folder (in a checkout's or a bare store's config) is pointed at the copy; a relative one
  leading out of the folder is made absolute so the copy still finds the same store, and one
  that climbs out and comes back in by the folder's old pathname is pointed at the copy. The same
  applies to `core.worktree` in a checkout's or bare store's config. `w` refuses a changed symlink whose target depends on where
  the checkout is (absolute inside it, or relative out of it); use `l`. In each copy
  those pointers are rewritten to the destination (the source's are never touched, and
  extended attributes a rewrite drops are put back and read back) and
  checked to resolve there before the source goes; such a folder is not packed into a tar,
  which cannot be repaired. A relative `objects/info/alternates` entry that climbs out of the
  folder, even one that comes back in by the folder's old pathname, keeps the source. So does
  a submodule URL in `.gitmodules` or a superproject's config naming a supplier inside the
  folder by absolute path, also once an `insteadOf` alias is expanded (`git submodule sync`
  would restore it), and a `commit.template`,
  attributes or excludes file that no longer resolves to the same file from the copy.
- `x` and `w` refuse a standalone clone with annotated tags no remote has
  (`git ls-remote --tags`, asked only when annotated tags exist): a tag object can be local
  even when the commit it names is pushed. The same holds for any ref to a tag object, blob or
  tree, a remote-tracking one included unless its remote advertises that object. Push the
  tags or use `l`.
- `--dry-run` works in the picker as well as with `apply`: the plan is saved and every check
  runs, but nothing is copied or removed.
- Git state that cannot be read (a failed `git status` or `rev-list`) counts as unknown, and
  `x` and `w` are refused. Edits inside a submodule count as uncommitted work, and untracked files count even where
  `status.showUntrackedFiles=no` hides them from `git status`.
- `x`, `w` and moves of a linked worktree first check each remote-tracking branch against
  its server (`git ls-remote --heads`): a branch deleted or force-pushed since the last fetch
  could hide commits the remote no longer has, and so could a ref whose remote is unreachable
  or no longer configured (an orphan `refs/remotes/pr/503`). It refuses only when such refs
  are the sole remote refs covering commits the folder would lose: for a linked worktree, HEAD's
  history; for a standalone clone, every local ref and the stale branch's own commits. A
  branch deleted after its PR merged therefore no longer keeps every worktree of the
  repository. When it does refuse, run `git fetch --prune` and scan again.
- `gh` must be signed in for the PR column. Without it the column is blank, and `x` treats
  the branch as having no open PR, so its other checks (uncommitted, unpushed) still apply.

Code and tests: [tools/data-logistics](../../../tools/data-logistics/).
