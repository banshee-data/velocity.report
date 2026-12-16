#!/usr/bin/env python3
"""data-logistics: free internal-disk space by moving folders to lidar and/or the NAS.

Scans the folders that fill the internal disk (agent worktrees, scratch areas, /private/tmp),
shows each one's size, how recently it changed and its git state (branch, uncommitted work,
unpushed commits, pull request), and lets you pick folders in a curses list and choose where
each goes:

    lidar   copy to the directly attached lidar volume, verify, remove the original
    nas     copy to the NAS archive share, verify, remove the original
    both    copy to both, verify both, remove the original
    save    git checkouts: save only the uncommitted files and unpushed commits to lidar,
            verify, remove the checkout (seconds, where a full copy takes hours)
    delete  remove without copying - only for git worktrees whose work is safe on a remote

A folder with many files is written to the NAS as one .tar rather than file by file: over
SMB each small file costs several network round trips, so a 50,000-file checkout copies at
a few files a second but packs in minutes.

A folder is removed only after every copy verified by SHA-256 (the source is hashed, each
destination is re-read and hashed independently), nothing in it changed after the copy
started, and no process has a file open inside it. Anything else is kept, with the reason.

    data_logistics.py                  curses picker (default)
    data_logistics.py scan [--json]    print the candidate table
    data_logistics.py apply PLAN.json  run a saved plan (--dry-run checks only)

Policy: required evidence belongs on lidar (docs/platform/operations/local-evidence-storage.md).
The NAS is an archive, so a NAS-only move is for material no local work needs.
Standard library only; runs with the system python3.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import shutil
import stat
import subprocess
import sys
import time
from collections import deque
from contextlib import ExitStack
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional, Set, Tuple

HOME = Path.home()
DEFAULT_ROOTS = [
    "/private/tmp",
    str(HOME / ".codex/worktrees"),
    str(HOME / "code/velocity.report/.claude/worktrees"),
    str(HOME / "vr-scratch"),
]
TODAY = dt.date.today().strftime("%Y%m%d")
DEFAULT_LIDAR = f"/Volumes/lidar/offload/internal-{TODAY}"
DEFAULT_NAS = f"/Volumes/banshee-results/internal-offload-{TODAY}"
STATE_DIR = HOME / ".local/state/data-logistics"
DESTS = ("lidar", "nas", "both", "save", "delete")
PACK_MIN_FILES = 2000  # NAS copies of folders with at least this many files are packed
# Untracked entries that do not count as uncommitted work: links agents make to shared caches,
# matched by final path component (web/node_modules) or by whole relative path.
IGNORED_UNTRACKED = ("node_modules", "_site", ".claude/launch.json")


def ignored_status(line: str) -> bool:
    """True for an untracked `git status --porcelain` entry that is only an agent's cache
    link. A tracked file at such a path (this repository tracks .claude/launch.json) always
    counts as work when modified or deleted."""
    if not line.startswith("??"):
        return False
    path = line[3:].strip().strip('"').rstrip("/")
    return path in IGNORED_UNTRACKED or os.path.basename(path) in IGNORED_UNTRACKED


# --------------------------------------------------------------------------- scanning


@dataclass
class GitInfo:
    branch: str = ""
    dirty: int = 0  # uncommitted changes, ignoring IGNORED_UNTRACKED
    unpushed: int = 0  # commits reachable from HEAD that are on no remote
    last_commit: float = 0.0
    pr: str = ""  # OPEN / MERGED / CLOSED / "" (none or unknown)
    worktree: bool = False  # a linked worktree (.git is a file)
    repo: str = ""  # main repository's top level, for linked worktrees
    error: str = ""  # a git command whose answer the safety checks need failed
    # Worktrees registered to this repository outside the folder: they depend on its .git.
    linked: List[str] = field(default_factory=list)
    lfs_objects: bool = False  # a standalone clone holding Git LFS content in .git/lfs
    # Submodules: initialised ones, and any repository retained in .git/modules (a
    # deinitialised one keeps its objects there), which can hold commits no remote has.
    submodules: int = 0
    # A rebase, merge, cherry-pick, revert or bisect in progress: its state (an autostash
    # commit, the original branch) lives only in this checkout's git directory.
    operation: str = ""
    # Non-commit tags no remote has: tag, blob and tree objects need a separate check.
    unpushed_tags: int = 0
    # Tracked files marked assume-unchanged or skip-worktree that exist on disk: git status
    # does not report edits to them, so their contents are unknown.
    hidden: int = 0


@dataclass
class Candidate:
    path: str
    size: int = 0
    files: int = 0
    newest: float = 0.0  # newest mtime of anything inside
    git: Optional[GitInfo] = None
    in_use: List[str] = field(default_factory=list)  # processes with files open inside

    @property
    def name(self) -> str:
        return Path(self.path).name


def allocated(st: os.stat_result) -> int:
    """Bytes a file occupies on disk. A sparse file can occupy none, whatever its length;
    st_size is only a fallback for platforms with no st_blocks."""
    blocks = getattr(st, "st_blocks", None)
    return blocks * 512 if blocks is not None else st.st_size


def walk_stats(root: str) -> Tuple[int, int, float]:
    """Allocated bytes, file count and newest mtime under root, without following links."""
    size = files = 0
    newest = 0.0
    stack = [root]
    while stack:
        d = stack.pop()
        try:
            it = os.scandir(d)
        except OSError:
            continue
        with it:
            for e in it:
                try:
                    st = e.stat(follow_symlinks=False)
                except OSError:
                    continue
                newest = max(newest, st.st_mtime)
                size += allocated(st)
                if e.is_dir(follow_symlinks=False):
                    stack.append(e.path)
                else:
                    files += 1
    return size, files, newest


def run(
    cmd: List[str], cwd: Optional[str] = None, timeout: int = 60
) -> Tuple[int, str]:
    try:
        p = subprocess.run(
            cmd,
            cwd=cwd,
            capture_output=True,
            timeout=timeout,
            stdin=subprocess.DEVNULL,
            env=dict(os.environ, GIT_OPTIONAL_LOCKS="0"),
        )
        # Decoded without newline translation (text=True would turn a \r inside a
        # NUL-delimited path into \n), and undecodable bytes kept as surrogates so the
        # path round-trips through os functions.
        return p.returncode, p.stdout.decode("utf-8", "surrogateescape")
    except (OSError, subprocess.TimeoutExpired):
        return 1, ""


def linked_private_refs_problem(path: str) -> str:
    """Refs Git deletes with a linked worktree are not in its shared history bundle."""
    rc, refs = run(
        [
            "git",
            "for-each-ref",
            "--format=%(refname)",
            "refs/worktree",
            "refs/bisect",
            "refs/rewritten",
        ],
        cwd=path,
    )
    if rc:
        return "could not inspect private linked worktree refs"
    if refs:
        return (
            "linked worktree has private refs not kept by removal; preserve them first"
        )
    return ""


def git_info(path: str, prs: Callable[[str], Dict[str, str]]) -> Optional[GitInfo]:
    """Git state of a checkout at path, or None if path is not the top of one."""
    dotgit = Path(path, ".git")
    if not dotgit.exists():
        return None
    rc, top = run(["git", "rev-parse", "--show-toplevel"], cwd=path)
    if rc or os.path.realpath(top.strip()) != os.path.realpath(path):
        return None
    g = GitInfo(worktree=dotgit.is_file())
    if g.worktree:
        g.error = linked_private_refs_problem(path) or linked_admin_lfs_problem(path)
    g.branch = run(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=path)[1].strip()
    # Submodules are inspected: an edit inside one shows as " M module" and counts as work.
    # --untracked-files=all overrides a status.showUntrackedFiles=no setting that would
    # otherwise hide untracked work from this check.
    rc, st = run(["git", "status", "--porcelain", "--untracked-files=all"], cwd=path)
    if rc:
        g.error = g.error or "git status failed"
    g.dirty = sum(1 for line in st.splitlines() if line and not ignored_status(line))
    stashes = [] if g.worktree else stash_commits(path)
    rc, n = run(
        ["git", "rev-list", "--count", *unpushed_refs(g.worktree, stashes)], cwd=path
    )
    if rc or not n.strip().isdigit():
        g.error = g.error or "git rev-list failed"
    g.unpushed = int(n.strip()) if n.strip().isdigit() else 0
    _, ct = run(["git", "log", "-1", "--format=%ct"], cwd=path)
    g.last_commit = float(ct.strip() or 0)
    _, common = run(
        ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], cwd=path
    )
    g.repo = str(Path(common.strip()).parent) if common.strip() else path
    g.hidden = len(hidden_tracked(path))
    g.operation = operation_in_progress(path)
    rc, sm = run(["git", "submodule", "status", "--recursive"], cwd=path)
    if rc:
        g.error = g.error or "git submodule status failed"
    g.submodules = sum(
        1 for line in sm.splitlines() if line and not line.startswith("-")
    )
    if not g.worktree:
        g.unpushed_tags = unpublished_tags(path)
        if g.unpushed_tags < 0:
            g.error = g.error or "git ls-remote failed"
        g.linked = external_worktrees(path)
        g.lfs_objects = has_lfs_objects(path, common.strip())
    # --absolute-git-dir points to this linked worktree's own admin, not the
    # common store. Deinitialization leaves its private module objects there.
    retained = checkout_retained_modules(path)
    if retained < 0:
        g.error = g.error or "cannot read checkout git modules"
    g.submodules = max(g.submodules, retained)
    if g.branch and g.branch != "HEAD":
        g.pr = prs(g.repo).get(g.branch, "")
    return g


def stale_remote_refs(path: str, worktree: bool = False) -> str:
    """A problem if a remote-tracking ref cannot be shown to match its server (deleted or
    force-pushed since the last fetch, its remote unreachable or unconfigured, or a ref
    that names no remote branch) and that hides commits lost with the folder, else "".
    Commits are judged unpushed against those tracking refs, so a stale one could hide
    commits the remote no longer has. One that hides none of this folder's commits is
    harmless: a linked worktree loses only HEAD's history, so a repository-wide stale ref
    for some other branch must not keep every worktree. A standalone clone loses every ref,
    the stale ones included, so there a stale ref is refused unless live refs cover it.
    """
    rc, out = run(
        ["git", "for-each-ref", "--format=%(objectname) %(refname)", "refs/remotes"],
        cwd=path,
    )
    if rc:
        return "cannot list remote-tracking refs"
    local: Dict[str, Dict[str, str]] = {}
    # Unverified ref -> why, in the order found. git rev-list --remotes trusts them all.
    unverified: Dict[str, str] = {}
    for line in out.splitlines():
        sha, ref = line.split(" ", 1)
        parts = ref.split("/", 3)  # refs, remotes, <remote>, <branch>
        if len(parts) != 4:
            # One this check cannot map to a remote branch (a custom refspec's
            # refs/remotes/main) cannot be verified.
            unverified[ref] = "does not name a remote branch, so it cannot be verified"
            continue
        local.setdefault(parts[2], {})[parts[3]] = sha
    # A remote inside the folder itself (origin = ., or a bare backup under .git) goes
    # with it, so its tracking refs prove nothing about what survives removal.
    endpoints = _effective_local_remotes(path)
    if endpoints is None:
        return "cannot read the remote URLs to check where they lead"
    root = os.path.realpath(path)
    for (remote, _push), targets in sorted(endpoints.items()):
        if remote in local and any(_inside(t, root) for t in targets):
            return (
                f"remote {remote} is inside the folder, so its branches do not show "
                "the commits survive - push them elsewhere or use l"
            )
    env = dict(
        os.environ, GIT_TERMINAL_PROMPT="0", GIT_SSH_COMMAND="ssh -o BatchMode=yes"
    )
    for remote, branches in local.items():
        unreachable = (
            f"cannot be checked: remote {remote} is unreachable or not configured"
        )
        try:
            p = subprocess.run(
                ["git", "ls-remote", "--heads", remote],
                cwd=path,
                capture_output=True,
                timeout=60,
                stdin=subprocess.DEVNULL,
                env=env,
            )
        except (OSError, subprocess.TimeoutExpired):
            p = None
        if p is None or p.returncode:
            for branch in sorted(branches):
                unverified[f"refs/remotes/{remote}/{branch}"] = unreachable
            continue
        server = {}
        for ln in p.stdout.decode("utf-8", "surrogateescape").splitlines():
            sha, ref = ln.split("\t", 1)
            server[ref[len("refs/heads/") :]] = sha
        for branch, sha in sorted(branches.items()):
            # A regular ref can also be called HEAD (not all such refs are symbolic).
            # git rev-list --remotes excludes it too, so prove its tip is published.
            current = (
                sha in server.values()
                if branch == "HEAD"
                else server.get(branch) == sha
            )
            if not current:
                unverified[f"refs/remotes/{remote}/{branch}"] = (
                    "is stale (deleted or moved on the remote)"
                )
    if not unverified:
        return ""
    hidden = _hidden_by_stale(path, worktree, list(unverified))
    if hidden == 0:
        return ""
    ref, why = next(iter(unverified.items()))
    name = ref[len("refs/remotes/") :] if ref.count("/") >= 3 else ref
    more = f" (and {len(unverified) - 1} more)" if len(unverified) > 1 else ""
    what = (
        "and the commits it may cover cannot be counted"
        if hidden < 0
        else f"and it is the only remote ref covering {hidden} commit(s) here"
    )
    fix = (
        "run git fetch --prune and scan again"
        if why.startswith("is stale")
        else f"push those commits or delete {ref} (git update-ref -d), then scan again"
    )
    return f"{name} {why}{more}, {what} - {fix}"


def _hidden_by_stale(path: str, worktree: bool, stale: List[str]) -> int:
    """How many commits lost with the folder only the stale tracking refs exclude: the
    unpushed count against live tracking refs alone, less the count against all of them
    (what git_info reports). -1 if git cannot say."""
    rc, out = run(
        ["git", "for-each-ref", "--format=%(refname)", "refs/remotes"], cwd=path
    )
    if rc:
        return -1
    dead = set(stale)
    live = [r for r in out.splitlines() if r and r not in dead]
    revs = unpushed_refs(worktree, [] if worktree else stash_commits(path))
    tips = revs[: revs.index("--not")]
    counts = []
    for exclude in (live, ["--remotes"]):
        rc, out = run(
            ["git", "rev-list", "--count", *tips, "--not", *exclude, "--"], cwd=path
        )
        if rc or not out.strip().isdigit():
            return -1
        counts.append(int(out))
    return counts[0] - counts[1]


def unpublished_tags(path: str) -> int:
    """Refs to non-commit objects not advertised by a remote, or -1 on failure.

    Commit reachability cannot preserve a tag object, blob or tree, whether its ref is a
    tag or in any other namespace (refs/archive/...). Require the matching ref and object
    rather than an unrelated ref on the same object. A remote-tracking ref copies a server
    ref under a name the refspec chose, so for one the object must be advertised by that
    remote under any name; one that maps to no remote (refs/remotes/flat) cannot be.
    """
    rc, out = run(
        ["git", "for-each-ref", "--format=%(objectname) %(objecttype) %(refname)"],
        cwd=path,
    )
    if rc:
        return -1
    rows = [
        (object_id, ref)
        for object_id, object_type, ref in (
            line.split(" ", 2) for line in out.splitlines()
        )
        if object_type != "commit"
    ]
    tags = {(o, ref) for o, ref in rows if not ref.startswith("refs/remotes/")}
    tracked = [
        (o, ref.split("/", 3)[2] if ref.count("/") >= 3 else "")
        for o, ref in rows
        if ref.startswith("refs/remotes/")
    ]
    if not tags and not tracked:
        return 0
    advertised: Dict[str, Set[str]] = {}
    rc, remotes = run(["git", "remote"], cwd=path)
    if rc:
        return -1
    published = set()
    env = dict(
        os.environ, GIT_TERMINAL_PROMPT="0", GIT_SSH_COMMAND="ssh -o BatchMode=yes"
    )
    # A remote inside the checkout (self = .) goes with it: its tags prove nothing.
    endpoints = _effective_local_remotes(path)
    if endpoints is None:
        return -1
    root = os.path.realpath(path)
    for r in remotes.split():
        if any(_inside(t, root) for t in endpoints.get((r, False), [])):
            continue
        try:
            p = subprocess.run(
                ["git", "ls-remote", r],
                cwd=path,
                capture_output=True,
                timeout=60,
                stdin=subprocess.DEVNULL,
                env=env,
            )
        except (OSError, subprocess.TimeoutExpired):
            return -1
        if p.returncode:
            return -1
        lines = [tuple(ln.split()) for ln in p.stdout.decode().splitlines() if ln]
        published.update(lines)
        advertised[r] = {ln[0] for ln in lines}
    return len(tags - published) + sum(
        o not in advertised.get(r, set()) for o, r in tracked
    )


OPERATION_MARKERS = (
    ("rebase-merge", "rebase"),
    ("rebase-apply", "rebase or am"),
    ("MERGE_HEAD", "merge"),
    ("CHERRY_PICK_HEAD", "cherry-pick"),
    ("REVERT_HEAD", "revert"),
    ("sequencer", "cherry-pick or revert sequence"),
    ("BISECT_LOG", "bisect"),
)


def operation_in_progress(path: str) -> str:
    """The git operation paused in this checkout, from its own git directory, or ""."""
    rc, gd = run(["git", "rev-parse", "--path-format=absolute", "--git-dir"], cwd=path)
    if rc or not gd.strip():
        return "unknown (git rev-parse --git-dir failed)"
    for marker, name in OPERATION_MARKERS:
        if os.path.lexists(os.path.join(gd.strip(), marker)):
            return name
    return ""


def retained_modules(git_dir: str) -> int:
    """Submodule repositories kept under git_dir/modules (initialised or not), counted by
    their HEAD files at any depth; -1 if the directory cannot be read."""
    root = os.path.join(git_dir, "modules")
    if not os.path.lexists(root):
        return 0
    count, failed = 0, []
    for d, dirs, files in os.walk(root, onerror=failed.append):
        if "HEAD" in files and "objects" in dirs:
            count += 1
            dirs[:] = [x for x in dirs if x == "modules"]  # nested submodules only
    return -1 if failed else count


def checkout_retained_modules(path: str) -> int:
    rc, admin = run(["git", "rev-parse", "--absolute-git-dir"], cwd=path)
    return -1 if rc else retained_modules(admin.removesuffix("\n"))


def has_lfs_objects(path: str, git_dir: str) -> bool:
    """True if the clone's Git LFS store holds any object, or its location cannot be told.

    The store is <git dir>/lfs unless lfs.storage moves it; a relative lfs.storage is
    relative to the git directory (git lfs help config)."""
    # NUL-terminated and unstripped: whitespace at either end is part of the path.
    rc, storage = run(["git", "config", "--null", "--get", "lfs.storage"], cwd=path)
    if rc not in (0, 1):  # 1 means unset; anything else is a config that cannot be read
        return True
    stores = [os.path.join(git_dir or os.path.join(path, ".git"), "lfs")]
    storage = storage.split("\0")[0]
    if rc == 0 and storage:
        custom = os.path.expanduser(storage)
        stores.append(os.path.join(git_dir, custom) if git_dir else custom)
    for store in stores:
        objects = os.path.join(store, "objects")
        try:
            if any(os.scandir(objects)):
                return True
        except FileNotFoundError:
            continue
        except OSError:
            return True  # present but unreadable: assume it holds content
    return False


def hidden_tracked(path: str) -> List[str]:
    """Tracked files whose edits git status cannot see: assume-unchanged (lower-case tag in
    `git ls-files -v`) or skip-worktree (S), and present on disk. A sparse checkout's absent
    skip-worktree files hold nothing and are not counted."""
    rc, out = run(["git", "ls-files", "-v", "-z"], cwd=path)
    if rc:
        return ["(git ls-files failed)"]
    found = []
    for entry in out.split("\0"):
        if len(entry) < 3:
            continue
        tag, name = entry[0], entry[2:]
        if (tag.islower() or tag == "S") and os.path.lexists(os.path.join(path, name)):
            found.append(name)
    return found


def external_worktrees(path: str, selected_root: Optional[str] = None) -> List[str]:
    """Registered worktrees outside the selected folder (by default the repo), present
    or not. They keep their commits and index in this Git store, so it must not go first.
    """
    # -z: a path may itself contain a newline, which would split a line-based record.
    rc, out = run(["git", "worktree", "list", "--porcelain", "-z"], cwd=path)
    if rc:
        return ["(git worktree list failed)"]
    real = os.path.realpath(selected_root or path)
    found = []
    for record in out.split("\0\0"):
        fields = record.split("\0")
        if not fields or not fields[0].startswith("worktree "):
            continue
        wt = os.path.realpath(fields[0][len("worktree ") :])
        locked = any(f == "locked" or f.startswith("locked ") for f in fields[1:])
        available = os.path.exists(wt)
        # A registration outside the folder counts whether or not its directory is
        # there now: an offline volume (locked or not) leaves its index and private
        # state in this Git store. Run git worktree prune yourself to drop a dead one.
        if not _inside(wt, real) or (locked and not available):
            found.append(wt)

    return found


def _inside(path: str, root: str) -> bool:
    return path == root or path.startswith(root + os.sep)


def nested_checkouts(src: str) -> List[Tuple[str, str]]:
    """Nested Git checkouts and bare stores, with their first dependency outside src
    ("" when they have none). A nested linked worktree or submodule whose git directory is
    elsewhere would be stranded by the move, as would an outside worktree of a nested
    repository. Read from the .git files themselves: a folder can hold many checkouts, and
    git_info() inspects only the top one."""
    root = os.path.realpath(src)
    found: List[Tuple[str, str]] = []
    for d, dirs, files in os.walk(root):
        if ".git" in dirs:
            dirs.remove(".git")  # never descend into a git directory
            if d != root:
                found.append((d, _outside_worktree(os.path.join(d, ".git"), root)))
            else:
                # git_info() checks only the top repository's worktrees, not those of
                # the submodule repositories kept in its .git/modules.
                why = _module_outside_worktrees(os.path.join(d, ".git"), root)
                if why:
                    found.append((d, why))
        elif ".git" in files and d != root:
            found.append((d, _outside_gitdir(d, root)))
        elif "HEAD" in files and "objects" in dirs:
            # A bare Git store has its admin directories at the root, not under .git.
            # Even without worktrees it can hold history not captured by Save Work.
            outside = external_worktrees(d, root) if "worktrees" in dirs else []
            found.append(
                (d, f"{d} has outside worktree {outside[0]}" if outside else "")
            )
            dirs[:] = [n for n in dirs if n not in ("objects", "refs", "worktrees")]
    return found


def inner_worktrees(src: str) -> List[Tuple[str, str]]:
    """(worktree, its administrative git directory) relative paths of linked worktrees inside
    src whose repository is inside src too. Git records both links as absolute paths, so a
    copy needs repairing."""
    root = os.path.realpath(src)
    pairs = []
    for d, why in nested_checkouts(root):
        dotgit = os.path.join(d, ".git")
        if why or not os.path.isfile(dotgit):
            continue
        with open(dotgit, encoding="utf-8", errors="surrogateescape") as f:
            line = f.readline().strip()
        text = line[len("gitdir:") :].strip()
        gd = os.path.realpath(os.path.join(d, text))
        linked = os.path.basename(os.path.dirname(gd)) == "worktrees"
        # A submodule's pointer is relative and follows the copy, unless it climbs out of
        # src and back in by its old pathname: then the copy would still name the source.
        if (
            not linked
            and not os.path.isabs(text)
            and not _climbs_out(dotgit, text, root)
        ):
            continue
        # A linked worktree, or a checkout made with --separate-git-dir whose git
        # directory is elsewhere inside src: either way the pointer is absolute.
        pairs.append((os.path.relpath(d, root), os.path.relpath(gd, root)))
    return pairs


def _shared(path: str, real: str) -> str:
    """A problem if writing path in the copy at real would write somewhere else: path (or
    a directory on the way) is a symlink out of the copy, so a repair would change the
    source's or another repository's file. "" when the write stays in the copy."""
    if _inside(os.path.realpath(path), real):
        return ""
    return (
        f"{os.path.relpath(path, real)} in the copy is a link to "
        f"{os.path.realpath(path)}; repairing it would change that file - keep the "
        "source"
    )


def repair_worktrees(dest: str, pairs: List[Tuple[str, str]]) -> str:
    """Point copied worktrees and their administrative directories at each other under dest
    by rewriting the two pointer files in the copy (git worktree repair would follow the
    copy's old pointer and rewrite the source). Then check each resolves inside dest.
    Returns a problem, or ""."""
    real = os.path.realpath(dest)
    for wt_rel, admin_rel in pairs:
        wt, admin = os.path.join(real, wt_rel), os.path.join(real, admin_rel)
        for target in (
            os.path.join(wt, ".git"),
            os.path.join(admin, "gitdir"),
            os.path.join(admin, "config"),
        ):
            problem = _shared(target, real)
            if problem:
                return problem
        with open(os.path.join(wt, ".git"), "w") as f:
            f.write(f"gitdir: {admin}\n")
        if os.path.basename(os.path.dirname(admin)) == "worktrees":
            with open(os.path.join(admin, "gitdir"), "w") as f:
                f.write(os.path.join(wt, ".git") + "\n")
        else:  # a separate git directory: its core.worktree, if set, names the checkout
            cfg = os.path.join(admin, "config")
            rc0, cw = run(
                ["git", "config", "--includes", "--file", cfg, "--get", "core.worktree"]
            )
            if rc0 == 0 and os.path.isabs(cw.strip()):
                run(["git", "config", "--file", cfg, "core.worktree", wt])
        rc, gd = run(
            ["git", "rev-parse", "--path-format=absolute", "--git-dir"], cwd=wt
        )
        rc2, common = run(
            ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], cwd=wt
        )
        if (
            rc
            or rc2
            or os.path.realpath(gd.strip()) != os.path.realpath(admin)
            or not _inside(os.path.realpath(common.strip()), real)
        ):
            return f"could not repair the copied checkout {wt_rel} to its git directory"
    return ""


def _link_repair(link: str, root: str) -> str:
    """Where a copy of link (inside root) must point instead, or "" if its text stays valid
    at the destination. An absolute target inside root must follow the copy; a relative one
    that leaves root (../evidence) must become absolute, as its target stays put."""
    return _link_target_repair(os.path.dirname(link), os.readlink(link), root)


def _link_target_repair(parent: str, text: str, root: str) -> str:
    # Follow each symlink before processing a following "..", as the filesystem does.
    # normpath alone can select an existing but different sibling.
    target = os.path.join(parent, text)
    resolved = os.path.realpath(target)
    lexical = os.path.normpath(target)
    if resolved != lexical:
        return resolved
    if os.path.isabs(text):
        return resolved if _inside(resolved, root) else ""
    # A relative path can leave the checkout and return via its current name;
    # even an internal final target then stops working after renaming the folder.
    for part in Path(text).parts:
        parent = os.path.normpath(os.path.join(parent, part))
        if not _inside(parent, root):
            return resolved
    return "" if _inside(resolved, root) else resolved


def inner_absolute_links(src: str) -> List[str]:
    """Symlinks inside src whose copy would point somewhere else: an absolute target inside
    src (it would point back at the source), a relative target outside src, or a
    chained target whose resolved path differs from its lexical path."""
    root = os.path.realpath(src)
    found = []
    for d, dirs, files in os.walk(root):
        for name in dirs + files:
            p = os.path.join(d, name)
            if os.path.islink(p) and _link_repair(p, root):
                found.append(os.path.relpath(p, root))
    return found


def repair_links(src: str, dest: str, links: List[str]) -> str:
    """Re-point each such link in the copy (inside targets to the same place under dest,
    outside ones to their absolute path), and check every one whose source target exists
    resolves there. Returns a problem, or ""."""
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for rel in links:
        source_link = os.path.join(root, rel)
        target = _link_repair(source_link, root)
        if not target:
            continue
        new = (
            os.path.join(real, os.path.relpath(target, root))
            if _inside(target, root)
            else target
        )
        p = os.path.join(real, rel)
        # The link's own extended attributes were verified on the copy; recreating it
        # would drop them, so carry them over and check they arrived.
        attrs = xattrs(p)
        os.unlink(p)
        os.symlink(new, p)
        for name, value in attrs.items():
            set_link_xattr(p, name, value)
        if xattrs(p) != attrs:
            return (
                f"could not keep the extended attributes of the repaired symlink {rel}"
            )
        if os.path.exists(source_link) and (
            not os.path.exists(p) or os.path.realpath(p) != new
        ):
            return f"could not repair the copied symlink {rel}"
    return ""


def restore_xattrs(src: str, dest: str, man: Dict[str, str]) -> str:
    """Give each repaired file in dest back the extended attributes man recorded for it
    in src, and check they read back. Returns a problem, or ""."""
    for key, digest in man.items():
        if XATTR_KEY not in key:
            continue
        rel, name = key.split(XATTR_KEY, 1)
        p = os.path.join(dest, rel)
        if hashlib.sha256(xattrs(p).get(name, b"\0missing")).hexdigest() == digest:
            continue
        value = xattrs(os.path.join(src, rel)).get(name)
        if value is not None:
            set_link_xattr(p, name, value)
        got = xattrs(p).get(name)
        if got is None or hashlib.sha256(got).hexdigest() != digest:
            return (
                f"a repair dropped the extended attribute {name} of {rel} in the copy "
                "- keep the source"
            )
    return ""


def _git_configs(root: str) -> List[str]:
    """config files of the repositories in root: its own and each nested checkout's
    .git/config, and each bare store's config (kept at the store's top level)."""
    found = []
    for d in dict.fromkeys([root] + [d for d, _ in nested_checkouts(root)]):
        cfg = os.path.join(d, ".git", "config")
        if os.path.isfile(cfg):
            found.append(cfg)
        elif os.path.isfile(os.path.join(d, ".git")):
            rc, admin = run(
                ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
                cwd=d,
            )
            admin = os.path.realpath(admin.removesuffix("\n"))
            cfg = os.path.join(admin, "config")
            if not rc and _inside(admin, root) and os.path.isfile(cfg):
                found.append(cfg)
        elif (
            os.path.isfile(os.path.join(d, "HEAD"))
            and os.path.isdir(os.path.join(d, "objects"))
            and os.path.isfile(os.path.join(d, "config"))
        ):
            found.append(os.path.join(d, "config"))
    # Submodule repositories retained in a git directory's modules/ (deinitialised ones
    # have no working-tree .git pointer to find them by), nested modules included.
    for cfg in list(found):
        found += _module_configs(os.path.dirname(cfg))
    return list(dict.fromkeys(found))


def _module_configs(git_dir: str) -> List[str]:
    """config files of the module repositories under git_dir/modules, recursively."""
    modules = os.path.join(git_dir, "modules")
    if not os.path.isdir(modules) or os.path.islink(modules):
        return []
    found = []
    for d, dirs, files in os.walk(modules):
        if "HEAD" in files and "objects" in dirs:
            if "config" in files:
                found.append(os.path.join(d, "config"))
            found += _module_configs(d)
            dirs[:] = []
    return found


def _include_scope_configs(root: str) -> List[str]:
    """Local and enabled worktree config roots that are actually copied."""
    configs = _git_configs(root)
    scoped = [wt for cfg in configs if (wt := _worktree_config(cfg))]
    for _, admin_rel in inner_worktrees(root):
        if os.path.basename(os.path.dirname(admin_rel)) != "worktrees":
            continue
        admin = os.path.join(root, admin_rel)
        wt = os.path.join(admin, "config.worktree")
        if not os.path.isfile(wt):
            continue
        rc, enabled = run(
            [
                "git",
                "--git-dir",
                admin,
                "config",
                "--local",
                "--bool",
                "--get",
                "extensions.worktreeConfig",
            ]
        )
        if not rc and enabled.strip() == "true":
            scoped.append(wt)
    return list(dict.fromkeys(configs + scoped))


INCLUDE_KEYS = r"^include(if\..*)?\.path$"


REMOTE_URL_KEYS = r"^remote\..*\.(url|pushurl)$"


def _local_remote_path(value: str) -> str:
    """The filesystem path a remote URL names (a plain path or file://), or ""."""
    if value.startswith("file://"):
        from urllib.parse import unquote_to_bytes

        # Git's file transport uses the pathname after the authority and decodes
        # percent escapes before invoking the local upload/receive process.
        _, slash, path = value[len("file://") :].partition("/")
        return os.fsdecode(unquote_to_bytes(slash + path)) if slash else ""
    elif "://" in value or (":" in value.split("/", 1)[0]):
        return ""  # a network URL, or scp-like host:path
    return os.path.expanduser(value)


def _remote_base(cfg: str) -> str:
    """The directory git resolves a relative local remote URL in cfg's repository from:
    the checkout holding .git/config, or a bare repository itself. "" when unknown."""
    git_dir = os.path.dirname(cfg)
    if os.path.basename(git_dir) == ".git":
        return os.path.dirname(git_dir)
    if (
        os.path.isfile(os.path.join(git_dir, "HEAD"))
        and os.path.isdir(os.path.join(git_dir, "objects"))
        and not os.path.isfile(os.path.join(git_dir, "commondir"))
    ):
        return git_dir
    return ""


def inner_remote_urls(src: str) -> List[Tuple[str, str, str, str]]:
    """(file relative to src, key, value) for each effective remote URL naming a
    repository inside src by absolute path or file://: the copy would keep fetching from
    (and pushing to) the source, or a relative path leading out of src (the copy would
    resolve it beside the destination). The file is the one setting it, the repository
    config or a file it includes; one outside src cannot be repaired in the copy, and is
    reported with its absolute path so the move refuses. The fourth field is the
    repository the URL names now."""
    root = os.path.realpath(src)
    found = []
    for cfg in _git_configs(root):
        git_dir = os.path.dirname(cfg)
        rc, out = run(
            [
                "git",
                "--git-dir",
                git_dir,
                "config",
                "--includes",
                "--show-origin",
                "--null",
                "--get-regexp",
                REMOTE_URL_KEYS,
            ]
        )
        if rc:
            continue
        fields = out.split("\0")
        for origin, record in zip(fields[::2], fields[1::2]):
            key, _, value = record.partition("\n")
            path = _local_remote_path(value)
            if not path:
                continue
            base = _remote_base(cfg)
            if not os.path.isabs(path) and not base:
                continue  # no checkout to resolve it from; git would not either
            target = os.path.realpath(os.path.join(base, path))
            inside = _inside(target, root)
            # An absolute path through a symlink in the folder (alias -> an outside
            # repository) breaks with the source even though its target is elsewhere.
            through = os.path.isabs(path) and _path_through(path, root)
            if not (through or (inside if os.path.isabs(path) else not inside)):
                continue
            holder = (
                os.path.realpath(os.path.join(git_dir, origin[len("file:") :]))
                if origin.startswith("file:")
                else origin
            )
            rel = os.path.relpath(holder, root) if _inside(holder, root) else holder
            found.append((rel, key, value, target))
    return list(dict.fromkeys(found))


def repair_remote_urls(
    src: str, dest: str, items: List[Tuple[str, str, str, str]]
) -> str:
    """Point each such remote URL in the copy at the copied repository, and check it."""
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for rel, key, value, old in items:
        # Inside the folder: the copied repository. Outside: the same one, by absolute path.
        new = (
            os.path.join(real, os.path.relpath(old, root))
            if _inside(old, root)
            else old
        )
        if value.startswith("file://"):
            from urllib.parse import quote_from_bytes

            new = "file://" + quote_from_bytes(os.fsencode(new))
        if os.path.isabs(rel):
            return (
                f"{key} = {value} is set in {rel}, outside the folder, so the copy "
                "cannot be repaired - keep the source"
            )
        cfg = os.path.join(real, rel)
        problem = _shared(cfg, real)
        if problem:
            return problem
        rc, _ = run(
            [
                "git",
                "config",
                "--file",
                cfg,
                "--fixed-value",
                "--replace-all",
                key,
                new,
                value,
            ]
        )
        _, got = run(["git", "config", "--file", cfg, "--null", "--get-all", key])
        values = got.split("\0")
        if (
            rc
            or new not in values
            or value in values
            or (os.path.exists(old) and not os.path.exists(_local_remote_path(new)))
        ):
            return f"could not repair {key} in the copied {rel}"
    return ""


def _effective_local_remotes(
    checkout: str,
    resolve: bool = True,
    base: Optional[str] = None,
) -> Optional[Dict[Tuple[str, bool], List[str]]]:
    """Read fetch and push URLs exactly as Git resolves aliases, without fetching."""
    rc, names = run(["git", "remote"], cwd=checkout)
    if rc:
        return None
    endpoints = {}
    for name in names.splitlines():
        for push in (False, True):
            flags = ["--all"] + (["--push"] if push else [])
            rc, urls = run(
                ["git", "remote", "get-url", *flags, "--", name], cwd=checkout
            )
            if rc:
                return None
            paths = [_local_remote_path(url) for url in urls.splitlines()]
            local = [
                (
                    os.path.realpath(os.path.join(base or checkout, path))
                    if resolve
                    else os.path.join(base or checkout, path)
                )
                for path in paths
                if path
            ]
            if local:
                endpoints[name, push] = local
    return endpoints


def local_remote_snapshot(src: str) -> Tuple[Dict[str, dict], str]:
    root = os.path.realpath(src)
    snapshot = {}
    checkouts = [
        d
        for d in dict.fromkeys([root] + [d for d, _ in nested_checkouts(root)])
        if os.path.lexists(os.path.join(d, ".git"))
        or (
            os.path.isfile(os.path.join(d, "HEAD"))
            and os.path.isdir(os.path.join(d, "objects"))
        )
    ]
    # Retained submodule repositories too: url.*.insteadOf can expand their remotes into
    # the folder where inner_remote_urls (raw settings) cannot see it.
    for checkout in checkouts + _retained_module_dirs(root):
        rel = os.path.relpath(checkout, root)
        endpoints = _effective_local_remotes(checkout)
        if endpoints is None:
            return (
                {},
                f"could not verify whether effective Git config changes for {rel}: remote URLs unavailable",
            )
        if endpoints:
            snapshot[rel] = endpoints
    return snapshot, ""


def check_local_remotes(src: str, dest: str, snapshot: Dict[str, dict]) -> str:
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for rel, endpoints in snapshot.items():
        expected = {
            key: [
                (
                    os.path.join(real, os.path.relpath(path, root))
                    if _inside(path, root)
                    else path
                )
                for path in paths
            ]
            for key, paths in endpoints.items()
        }
        if _effective_local_remotes(os.path.join(real, rel)) != expected:
            return f"effective local Git remote changes after relocation for {rel}; keep the source"
        spelt = _effective_local_remotes(os.path.join(real, rel), resolve=False) or {}
        if any(_path_through(p, root) for paths in spelt.values() for p in paths):
            return f"a copied Git remote still runs through the source for {rel}; keep the source"
    return ""


def inner_includes(src: str) -> List[Tuple[str, str, str]]:
    """(config file relative to src, key, value) for each include.path or includeIf.*.path
    a copy would misread: an absolute path inside src (the copy would keep reading the
    source's file) or a relative one leading out of it. Git reads a relative include
    against the file holding it. Included files inside src are checked too."""
    root = os.path.realpath(src)
    queue, seen, found = _include_scope_configs(root), set(), []
    while queue:
        cfg = queue.pop()
        if cfg in seen:
            continue
        seen.add(cfg)
        rc, out = run(
            ["git", "config", "--file", cfg, "--null", "--get-regexp", INCLUDE_KEYS]
        )
        if rc:
            continue
        for record in out.split("\0"):
            if "\n" not in record:
                continue
            key, value = record.split("\n", 1)
            path = os.path.expanduser(value)
            spelt = os.path.join(os.path.dirname(cfg), path)
            target = os.path.realpath(spelt)
            inside = _inside(target, root)
            if inside and os.path.isfile(target):
                queue.append(target)
            if _path_through(spelt, root) if os.path.isabs(path) else not inside:
                found.append((os.path.relpath(cfg, root), key, value))
    return found


def repair_includes(src: str, dest: str, items: List[Tuple[str, str, str]]) -> str:
    """Point each such include in the copy at the same file: under dest if it is inside
    src, else at its absolute path. Check the copy's config then names it."""
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for rel, key, value in items:
        holder = os.path.join(root, rel)
        old = os.path.realpath(
            os.path.join(os.path.dirname(holder), os.path.expanduser(value))
        )
        new = (
            os.path.join(real, os.path.relpath(old, root))
            if _inside(old, root)
            else old
        )
        cfg = os.path.join(real, rel)
        problem = _shared(cfg, real)
        if problem:
            return problem
        rc, _ = run(
            [
                "git",
                "config",
                "--file",
                cfg,
                "--fixed-value",
                "--replace-all",
                key,
                new,
                value,
            ]
        )
        _, got = run(["git", "config", "--file", cfg, "--null", "--get-all", key])
        values = got.split("\0")
        if (
            rc
            or new not in values
            or value in values
            or (os.path.isfile(old) and not os.path.isfile(new))
        ):
            return f"could not repair {key} in the copied {rel}"
    return ""


def _effective_config_records(cfg: str) -> Optional[List[str]]:
    rc, out = run(
        [
            "git",
            "--git-dir",
            os.path.dirname(cfg),
            "config",
            "--includes",
            "--null",
            "--list",
        ]
    )
    return None if rc else out.split("\0")[:-1]


def _include_key(key: str) -> bool:
    return key == "include.path" or (
        key.startswith("includeif.") and key.endswith(".path")
    )


def _ordinary_config(records: List[str]) -> List[str]:
    """Settings not explicitly relocated and validated by the path repair helpers."""
    return [
        entry
        for entry in records
        if not _include_key(entry.partition("\n")[0])
        and entry.partition("\n")[0] not in ("core.worktree", "lfs.storage")
    ]


def config_include_snapshot(src: str) -> Tuple[Dict[str, List[str]], str, str]:
    """Effective configuration of include-bearing checkout contexts, plus first conditional and error."""
    root = os.path.realpath(src)
    snapshot = {}
    conditional = ""
    contexts = _include_scope_configs(root)
    # Every linked worktree inside the folder reads the common configuration in its own
    # git directory: an includeIf.gitdir: there can match it and not the main checkout.
    # (The path names that git directory; the file itself need not exist.)
    contexts += [
        os.path.join(root, admin_rel, "config")
        for _, admin_rel in inner_worktrees(root)
        if os.path.basename(os.path.dirname(admin_rel)) == "worktrees"
    ]
    for cfg in dict.fromkeys(contexts):
        rel = os.path.relpath(cfg, root)
        entries = _effective_config_records(cfg)
        if entries is None:
            return {}, "", f"could not read effective Git config for {rel}"
        keys = [entry.partition("\n")[0] for entry in entries]
        if any(_include_key(key) for key in keys):
            snapshot[rel] = _ordinary_config(entries)
            if not conditional and any(
                _include_key(key) and key.startswith("includeif.") for key in keys
            ):
                conditional = rel
    return snapshot, conditional, ""


def check_included_config(src: str, dest: str, original: Dict[str, List[str]]) -> str:
    for rel, expected in original.items():
        cfg = os.path.join(os.path.realpath(dest), rel)
        entries = _effective_config_records(cfg)
        if entries is None or _ordinary_config(entries) != expected:
            return (
                f"effective Git config changes after relocation: {rel}; keep the source"
            )
        rc, origins = run(
            [
                "git",
                "--git-dir",
                os.path.dirname(cfg),
                "config",
                "--includes",
                "--show-origin",
                "--null",
                "--list",
            ]
        )
        if rc or any(
            _path_through(os.path.join(os.path.dirname(cfg), item[len("file:") :]), src)
            for item in origins.split("\0")[::2]
            if item.startswith("file:")
        ):
            return f"effective Git config still depends on the source: {rel}; keep the source"
    return ""


def _git_hooks_path(checkout: str) -> Optional[str]:
    rc, out = run(
        ["git", "rev-parse", "--path-format=absolute", "--git-path", "hooks"],
        cwd=checkout,
    )
    return None if rc or not out else os.path.realpath(out.removesuffix("\n"))


def _retained_module_dirs(root: str) -> List[str]:
    """Submodule repositories under modules/ of the repositories in root, recursively."""
    module_dirs = [
        os.path.dirname(m)
        for cfg in _git_configs(root)
        for m in _module_configs(os.path.dirname(cfg))
    ]
    return [d for d in dict.fromkeys(module_dirs) if _inside(os.path.realpath(d), root)]


def configured_hooks(src: str) -> Tuple[Dict[str, str], str]:
    """Snapshot explicit hooks paths without reading or running any hook scripts."""
    root = os.path.realpath(src)
    hooks = {}
    for checkout in dict.fromkeys([root] + [d for d, _ in nested_checkouts(root)]):
        if not (
            os.path.lexists(os.path.join(checkout, ".git"))
            or (
                os.path.isfile(os.path.join(checkout, "HEAD"))
                and os.path.isdir(os.path.join(checkout, "objects"))
            )
        ):
            continue
        rel = os.path.relpath(checkout, root)
        rc, _ = run(["git", "config", "--get", "core.hooksPath"], cwd=checkout)
        if rc == 1:
            continue
        hook_dir = _git_hooks_path(checkout) if not rc else None
        if not hook_dir:
            return {}, f"could not verify configured Git hooks path for {rel}"
        hooks[rel] = hook_dir
    # Submodule repositories retained under modules/ (a deinitialised one has no checkout
    # to find it by) can name their own hooks path too.
    for d in _retained_module_dirs(root):
        rel = os.path.relpath(d, root)
        rc, _ = run(["git", "config", "--get", "core.hooksPath"], cwd=d)
        if rc == 1:
            continue
        hook_dir = _git_hooks_path(d) if not rc else None
        if not hook_dir:
            return {}, f"could not verify configured Git hooks path for {rel}"
        hooks[rel] = hook_dir
    return hooks, ""


def check_hooks_paths(src: str, dest: str, hooks: Dict[str, str]) -> str:
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for rel, old in hooks.items():
        expected = (
            os.path.join(real, os.path.relpath(old, root))
            if _inside(old, root)
            else old
        )
        checkout = os.path.join(real, rel)
        rc, setting = run(
            ["git", "config", "--null", "--path", "--get", "core.hooksPath"],
            cwd=checkout,
        )
        path = setting.split("\0")[0]
        # A saved spelling can still traverse an alias in the source even if its
        # present resolved hooks directory is external and unchanged.
        if rc or not path or _path_through(os.path.join(checkout, path), root):
            return f"copied Git core.hooksPath still depends on the source: {rel}; keep the source"
        if _git_hooks_path(checkout) != expected:
            return (
                f"Git core.hooksPath changes after relocation: {rel}; keep the source"
            )
        if os.path.exists(old) and not os.path.exists(expected):
            return (
                f"copied Git core.hooksPath is unavailable for {rel}; keep the source"
            )
    return ""


# Path-valued settings naming a file Git reads on every status and add: an attributes
# file (filters) or an excludes file (ignore rules) left behind changes the copy silently.
# Files Git reads by configured path; commit.template too (a commit needs it to start).
GIT_FILE_SETTINGS = ("core.attributesFile", "core.excludesFile", "commit.template")


def attributes_file_path(
    checkout: str, key: str = "core.attributesFile"
) -> Tuple[int, str]:
    rc, out = run(
        ["git", "config", "--null", "--path", "--get", key],
        cwd=checkout,
    )
    return rc, out.split("\0")[0]


def configured_attributes_files(
    src: str,
) -> Tuple[Dict[Tuple[str, str], str], str]:
    """Explicit effective attributes and excludes files, without running Git filters."""
    root = os.path.realpath(src)
    attrs = {}
    checkouts = [
        d
        for d in dict.fromkeys([root] + [d for d, _ in nested_checkouts(root)])
        if os.path.lexists(os.path.join(d, ".git"))
        or (
            os.path.isfile(os.path.join(d, "HEAD"))
            and os.path.isdir(os.path.join(d, "objects"))
        )
    ]
    # Retained submodule repositories under modules/ carry their own settings too.
    for checkout in checkouts + _retained_module_dirs(root):
        rel = os.path.relpath(checkout, root)
        for key in GIT_FILE_SETTINGS:
            rc, path = attributes_file_path(checkout, key)
            if rc == 1:
                continue
            if rc or not path:
                return {}, f"could not verify Git {key} for {rel}"
            attrs[(rel, key)] = os.path.realpath(os.path.join(checkout, path))
    return attrs, ""


def check_attributes_files(
    src: str, dest: str, attrs: Dict[Tuple[str, str], str]
) -> str:
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for (rel, key), old in attrs.items():
        checkout = os.path.join(real, rel)
        rc, path = attributes_file_path(checkout, key)
        expected = (
            os.path.join(real, os.path.relpath(old, root))
            if _inside(old, root)
            else old
        )
        if (
            rc
            or os.path.realpath(os.path.join(checkout, path)) != expected
            or (os.path.isfile(old) and not os.path.isfile(expected))
            # Resolved, a path through a symlink in the source (alias -> an outside
            # file) matches; spelt, it still names the source and breaks without it.
            or _path_through(os.path.join(checkout, path), root)
        ):
            return f"Git {key} changes after relocation: {rel}; keep the source"
    return ""


def _worktree_config(cfg: str) -> str:
    """The per-worktree config file that overrides cfg (extensions.worktreeConfig with
    git config --worktree), or "" when there is none."""
    wt = os.path.join(os.path.dirname(cfg), "config.worktree")
    if not os.path.isfile(wt):
        return ""
    rc, on = run(
        ["git", "config", "--file", cfg, "--bool", "--get", "extensions.worktreeConfig"]
    )
    return wt if not rc and on.strip() == "true" else ""


def _setting_file(cfg: str, key: str) -> str:
    """The file whose value of key the repository uses: its config.worktree when that
    sets key, else cfg. A repair written to cfg would be overridden otherwise."""
    wt = _worktree_config(cfg)
    if wt:
        rc, _ = run(["git", "config", "--file", wt, "--get", key])
        if not rc:
            return wt
    return cfg


def _relocation_config(cfg: str, key: str) -> Tuple[str, bool]:
    """Value and origin in this copy's actual Git-directory context."""
    wt = _worktree_config(cfg)
    if wt:
        # Per-worktree settings override the repository config (and its includes).
        rc, output = run(
            [
                "git",
                "--git-dir",
                os.path.dirname(cfg),
                "config",
                "--file",
                wt,
                "--includes",
                "--null",
                "--get",
                key,
            ]
        )
        if not rc and output:
            return os.path.expanduser(output.split("\0")[0]), True
    rc, output = run(
        [
            "git",
            "--git-dir",
            os.path.dirname(cfg),
            "config",
            "--local",
            "--includes",
            "--show-origin",
            "--null",
            "--get",
            key,
        ]
    )
    fields = output.split("\0")
    if not rc and len(fields) >= 3:
        origin, value = fields[:2]
        return os.path.expanduser(value), origin != f"file:{cfg}"
    # Global or system settings apply to every repository (git lfs reads them too): one
    # naming a store inside the folder needs a local override in the copy, written by
    # the same repair. Relative values resolve per repository and follow the copy.
    rc, output = run(
        [
            "git",
            "--git-dir",
            os.path.dirname(cfg),
            "config",
            "--includes",
            "--null",
            "--get",
            key,
        ]
    )
    if rc or not output:
        return "", False
    return os.path.expanduser(output.split("\0")[0]), key == "lfs.storage"


def _lfs_storage_path(cfg: str) -> str:
    """Configured LFS path before symlink resolution, or "" if unset.

    Git LFS reads a relative value against the Git directory holding cfg.
    """
    value, _ = _relocation_config(cfg, "lfs.storage")
    return os.path.join(os.path.dirname(cfg), value) if value else ""


def _lfs_storage(cfg: str) -> str:
    """Resolved directory cfg's lfs.storage names, or "" if unset."""
    path = _lfs_storage_path(cfg)
    return os.path.realpath(path) if path else ""


def _path_through(path: str, src: str) -> bool:
    """True if path is spelt inside src or passes a symlink there on the way to its
    target, so it stops resolving once src is gone even when the target is elsewhere."""
    if not path:
        return False
    roots = {os.path.realpath(src), os.path.abspath(src)}
    spelt = os.path.normpath(path)
    return any(_inside(p, r) for r in roots for p in {spelt} | set(link_targets(path)))


def _climbs_out(cfg: str, value: str, root: str) -> bool:
    """True if relative value, read against the directory holding cfg, climbs out of
    root (../../original/session/x) or passes through a directory outside it. It may come back in by root's old pathname and so
    resolve inside root now, but in the copy it still names the original location."""
    if not value or os.path.isabs(value) or value.startswith("~"):
        return False
    spelled = os.path.normpath(
        os.path.join(os.path.relpath(os.path.dirname(cfg), root), value)
    )
    if spelled == os.pardir or spelled.startswith(os.pardir + os.sep):
        return True
    # A link on the way can leave root and lead back in (../alias/admin.git, alias ->
    # outside, its admin.git -> root/admin.git): the copy would still pass through the
    # outside directory to the original. Every directory on the way must stay in root.
    path = os.path.dirname(cfg)
    for part in value.split(os.sep)[:-1]:
        path = os.path.join(path, part)
        if part and not _inside(os.path.realpath(path), root):
            return True
    return False


def source_submodule_url(src: str) -> str:
    """A submodule URL (in .gitmodules or a superproject's config) that names a supplier
    inside src by absolute path, after relative URLs are joined to the remote and
    url.<base>.insteadOf rewrites are applied: git submodule sync would restore it in the copy and point
    the submodule back at the deleted source. "" if none."""
    root = os.path.realpath(src)
    checkouts = dict.fromkeys([root] + [d for d, _ in nested_checkouts(root)])
    for d in checkouts:
        sources = [["--file", os.path.join(d, ".gitmodules")]]
        if os.path.lexists(os.path.join(d, ".git")):
            sources.append(["--local"])
        for source in sources:
            if source[0] == "--file" and not os.path.isfile(source[1]):
                continue
            rc, out = run(
                [
                    "git",
                    "config",
                    *source,
                    "--null",
                    "--get-regexp",
                    r"^submodule\..*\.url$",
                ],
                cwd=d,
            )
            if rc not in (0, 1):
                return f"could not read submodule URLs in {os.path.relpath(d, root)}"
            for record in out.split("\0"):
                key, _, url = record.partition("\n")
                if not url:
                    continue
                if url.startswith(("./", "../")):
                    base = _submodule_base(d)
                    if os.path.isabs(base) or base.startswith("file://"):
                        # Read from the superproject or its local remote, whose URL the
                        # copy's remote repair already points at the copy.
                        continue
                    url = _relative_url(base, url)
                # url.<base>.insteadOf can turn an alias into a path inside src.
                rc, expanded = run(["git", "ls-remote", "--get-url", url], cwd=d)
                if not rc and expanded.strip():
                    url = expanded.strip()
                if url.startswith("file://"):
                    url = url[len("file://") :]
                url = os.path.expanduser(url)
                if os.path.isabs(url) and (
                    _inside(os.path.realpath(url), root) or _path_through(url, root)
                ):
                    where = ".gitmodules" if source[0] == "--file" else ".git/config"
                    rel = os.path.normpath(
                        os.path.join(os.path.relpath(d, root), where)
                    )
                    return (
                        f"{rel} sets {key} to a path inside the folder; git submodule "
                        "sync would point the copy back at the source - keep the source"
                    )
    return ""


def inner_lfs_storage(src: str) -> List[str]:
    """Repository config files inside src whose lfs.storage a copy would misread: an
    absolute path inside src (the copy would keep using the source) or a relative path
    leading out of src (the copy would look beside the destination instead), even one that
    comes back in by src's old pathname. A relative path kept inside src follows the copy.
    """
    root = os.path.realpath(src)
    found = []
    for cfg in _git_configs(root):
        v, included = _relocation_config(cfg, "lfs.storage")
        if not v:
            continue
        inside = _inside(_lfs_storage(cfg), root)
        # An absolute path through a symlink in src (alias -> an outside store) breaks
        # with src even though its target is elsewhere.
        through = os.path.isabs(v) and _path_through(_lfs_storage_path(cfg), root)
        # A conditional include might disappear at the new location even if
        # the setting itself is an otherwise portable relative path.
        climbs = _climbs_out(cfg, v, root)
        if (
            included
            or through
            or climbs
            or (inside if os.path.isabs(v) else not inside)
        ):
            found.append(os.path.relpath(cfg, root))
    return found


def repair_lfs_storage(src: str, dest: str, configs: List[str]) -> str:
    """Point each copied lfs.storage at the same store: under dest if it is inside src,
    else at its absolute path. Check the copy resolves it there."""
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for rel in configs:
        old = _lfs_storage(os.path.join(root, rel))
        if not old:
            continue
        new = (
            os.path.join(real, os.path.relpath(old, root))
            if _inside(old, root)
            else old
        )
        cfg = os.path.join(real, rel)
        if _lfs_storage(cfg) == os.path.realpath(new) and not _path_through(
            _lfs_storage_path(cfg), root
        ):
            if os.path.isdir(old) and not os.path.isdir(new):
                return f"could not preserve lfs.storage in the copied {rel}"
            continue
        problem = _shared(_setting_file(cfg, "lfs.storage"), real)
        if problem:
            return problem
        rc, _ = run(
            [
                "git",
                "config",
                "--file",
                _setting_file(cfg, "lfs.storage"),
                "lfs.storage",
                new,
            ]
        )
        if (
            rc
            or _lfs_storage(cfg) != os.path.realpath(new)
            or _path_through(_lfs_storage_path(cfg), root)
            or (os.path.isdir(old) and not os.path.isdir(new))
        ):
            return f"could not repair lfs.storage in the copied {rel}"
    return ""


def _checkout_lfs_store(work: str) -> Optional[str]:
    """Git LFS interprets relative storage paths against the common Git directory."""
    rc, common = run(
        ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], cwd=work
    )
    rc2, value = run(["git", "config", "--null", "--get", "lfs.storage"], cwd=work)
    if rc or rc2 not in (0, 1):
        return None
    name = os.path.expanduser(value.split("\0")[0]) or "lfs"
    return os.path.realpath(os.path.join(common.removesuffix("\n"), name))


def linked_admin_lfs_problem(checkout: str) -> str:
    """A linked worktree removal deletes its private Git admin directory."""
    rc, admin = run(["git", "rev-parse", "--absolute-git-dir"], cwd=checkout)
    store = _checkout_lfs_store(checkout)
    if rc or store is None:
        return "could not inspect linked worktree Git LFS storage"
    admin = os.path.realpath(admin.removesuffix("\n"))
    if not _inside(store, admin):
        return ""
    try:
        with os.scandir(os.path.join(store, "objects")) as entries:
            if next(entries, None) is not None:
                return "linked worktree Git LFS payloads would be lost with its admin directory"
    except FileNotFoundError:
        pass
    except OSError:
        return "could not inspect linked worktree Git LFS payloads"
    return ""


def repair_linked_lfs_storage(src: str, dest: str, pairs: List[Tuple[str, str]]) -> str:
    """Verify each copied linked worktree, whose config.worktree is not in the common dir."""
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for work_rel, admin_rel in pairs:
        if os.path.basename(os.path.dirname(admin_rel)) != "worktrees":
            continue
        original, copied = os.path.join(root, work_rel), os.path.join(real, work_rel)
        old, current = _checkout_lfs_store(original), _checkout_lfs_store(copied)
        problem = f"could not preserve linked worktree lfs.storage in {work_rel}"
        if old is None or current is None:
            return problem
        expected = (
            os.path.join(real, os.path.relpath(old, root))
            if _inside(old, root)
            else old
        )
        if current != expected:
            rc, enabled = run(
                [
                    "git",
                    "config",
                    "--local",
                    "--bool",
                    "--get",
                    "extensions.worktreeConfig",
                ],
                cwd=copied,
            )
            cfg = os.path.join(real, admin_rel, "config.worktree")
            if rc or enabled.strip() != "true" or _shared(cfg, real):
                return _shared(cfg, real) or problem
            rc, _ = run(
                ["git", "config", "--worktree", "lfs.storage", expected], cwd=copied
            )
            if rc or _checkout_lfs_store(copied) != expected:
                return problem
        if os.path.isdir(old) and not os.path.isdir(expected):
            return problem
    return ""


def _config_dir(cfg: str, key: str) -> str:
    """The resolved directory cfg's key names (relative to the git directory holding cfg,
    as git reads core.worktree), or "" if unset."""
    v, _ = _relocation_config(cfg, key)
    return os.path.realpath(os.path.join(os.path.dirname(cfg), v)) if v else ""


def inner_core_worktree(src: str) -> List[str]:
    """Repository config files inside src whose core.worktree a copy would misread: an
    absolute path inside src, or a relative path leading out of it (even back in)."""
    root = os.path.realpath(src)
    found = []
    for cfg in _git_configs(root):
        v, included = _relocation_config(cfg, "core.worktree")
        if not v:
            continue
        inside = _inside(_config_dir(cfg, "core.worktree"), root)
        # An absolute path through a symlink in src (alias -> an outside tree) breaks
        # with src although it resolves elsewhere: pin it to the resolved tree.
        through = os.path.isabs(v) and _path_through(v, root)
        climbs = _climbs_out(cfg, v, root)
        if (
            included
            or through
            or climbs
            or (inside if os.path.isabs(v) else not inside)
        ):
            found.append(os.path.relpath(cfg, root))
    return found


def repair_core_worktree(src: str, dest: str, configs: List[str]) -> str:
    """Point each copied core.worktree at the same tree: under dest if it is inside src,
    else at its absolute path. Check git in the copy then finds that work tree."""
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for rel in configs:
        old = _config_dir(os.path.join(root, rel), "core.worktree")
        if not old:
            continue
        new = (
            os.path.normpath(os.path.join(real, os.path.relpath(old, root)))
            if _inside(old, root)
            else old
        )
        cfg = os.path.join(real, rel)
        problem = _shared(_setting_file(cfg, "core.worktree"), real)
        if problem:
            return problem
        rc, _ = run(
            [
                "git",
                "config",
                "--file",
                _setting_file(cfg, "core.worktree"),
                "core.worktree",
                new,
            ]
        )
        spelt, _ = _relocation_config(cfg, "core.worktree")
        if (
            rc
            or _config_dir(cfg, "core.worktree") != os.path.realpath(new)
            or (os.path.isabs(spelt) and _path_through(spelt, root))
        ):
            return f"could not repair core.worktree in the copied {rel}"
        if os.path.isdir(new):
            env = dict(os.environ, GIT_DIR=os.path.dirname(cfg))
            p = subprocess.run(
                ["git", "rev-parse", "--show-toplevel"],
                cwd=new,
                env=env,
                capture_output=True,
                text=True,
                stdin=subprocess.DEVNULL,
            )
            if p.returncode or os.path.realpath(p.stdout.strip()) != os.path.realpath(
                new
            ):
                return f"could not repair core.worktree in the copied {rel}"
    return ""


def hidden_mode_changes(src: str) -> str:
    """Why save or delete would lose an executable-bit change git status does not show, or
    "". With core.filemode false git ignores the bit, so neither the patch nor files.tar
    records a tracked file made executable (or no longer executable)."""
    rc, v = run(["git", "config", "--bool", "--get", "core.filemode"], cwd=src)
    if rc or v.strip() != "false":
        return ""
    rc, z = run(["git", "ls-files", "-s", "-z"], cwd=src)
    if rc:
        return "git ls-files failed, so executable bits cannot be checked"
    for entry in z.split("\0"):
        if not entry or "\t" not in entry:
            continue
        meta, path = entry.split("\t", 1)
        mode = meta.split()[0]
        if mode not in ("100644", "100755"):
            continue
        p = os.path.join(src, path)
        try:
            st = os.lstat(p)
        except OSError:
            continue
        if not stat.S_ISREG(st.st_mode):
            continue
        if bool(st.st_mode & 0o100) != (mode == "100755"):
            return (
                f"{path}'s executable bit differs from git's, which core.filemode=false "
                "hides from the saved changes - use l to copy the whole checkout"
            )
    return ""


_C_ESCAPES = {"a": 7, "b": 8, "f": 12, "n": 10, "r": 13, "t": 9, "v": 11}


def _alternate_entry(line: str) -> Optional[str]:
    """An alternates line as Git reads it: "" for a blank or # comment line, the path
    (a line starting with a double quote is C-style quoted, as git's unquote_c_style
    decodes it), or None for a quoted entry that cannot be decoded."""
    if not line or line.startswith("#"):
        return ""
    if not line.startswith('"'):
        return line
    raw = os.fsencode(line)
    out = bytearray()
    i = 1
    while i < len(raw):
        c = raw[i]
        if c == ord('"'):
            return os.fsdecode(bytes(out)) if i == len(raw) - 1 else None
        if c != ord("\\"):
            out.append(c)
            i += 1
            continue
        i += 1
        if i >= len(raw):
            return None
        e = chr(raw[i])
        if e in ('"', "\\"):
            out.append(raw[i])
            i += 1
        elif e in _C_ESCAPES:
            out.append(_C_ESCAPES[e])
            i += 1
        elif (
            e in "0123"
            and i + 2 < len(raw)
            and all(chr(b) in "01234567" for b in raw[i : i + 3])
        ):
            out.append(int(raw[i : i + 3], 8))
            i += 3
        else:
            return None
    return None  # no closing quote


def _quote_alternate(path: str) -> str:
    """C-style quote path for an alternates line (the inverse of _alternate_entry)."""
    out = ['"']
    for b in os.fsencode(path):
        ch = chr(b)
        if ch in ('"', "\\"):
            out.append("\\" + ch)
        elif b < 0x20 or b >= 0x7F:
            out.append("\\%03o" % b)
        else:
            out.append(ch)
    out.append('"')
    return "".join(out)


def inner_alternates(src: str) -> List[str]:
    """objects/info/alternates files inside src naming an absolute object directory inside
    src: a clone borrowing objects from a repository moved with it. Relative entries stay
    valid in a copy; absolute ones would keep reading from the source."""
    root = os.path.realpath(src)
    found = []
    for d, dirs, files in os.walk(root):
        if "alternates" in files and d.endswith(os.path.join("objects", "info")):
            p = os.path.join(d, "alternates")
            with open(p, encoding="utf-8", errors="surrogateescape") as f:
                lines = f.read().splitlines()
            entries = [_alternate_entry(x) for x in lines]
            # An entry that cannot be decoded is kept for repair_alternates to refuse.
            if any(x is None or _alternate_in_source(x, src) for x in entries):
                found.append(os.path.relpath(p, root))
    return found


def _alternate_in_source(x: str, src: str) -> bool:
    """True if absolute alternate x depends on src: it resolves inside src, or its path
    runs through src (a symlink there leading elsewhere) and so breaks once src is gone.
    """
    if not os.path.isabs(x):
        return False
    # _path_through also follows every link on the way, so an alias outside src that
    # leads through a link inside it (outside -> src/bridge -> elsewhere) counts too.
    return _inside(os.path.realpath(x), os.path.realpath(src)) or _path_through(x, src)


def external_relative_alternate(src: str) -> str:
    """Find a relative borrowed-object path a full copy cannot safely relocate."""
    for d, _, files in os.walk(src):
        if "alternates" not in files or not d.endswith(os.path.join("objects", "info")):
            continue
        alt = os.path.join(d, "alternates")
        with open(alt, encoding="utf-8", errors="surrogateescape") as f:
            for raw in f:
                entry = _alternate_entry(raw.rstrip("\r\n"))
                if entry is None:
                    return os.path.relpath(alt, src)  # cannot tell where it leads
                if not entry or os.path.isabs(entry):
                    continue
                # Git resolves relative entries against the object directory, not info/.
                objects = os.path.dirname(d)
                supplier = os.path.realpath(os.path.join(objects, entry))
                if not _inside(supplier, src):
                    return os.path.relpath(alt, src)
                # ../../../src/x leaves the folder and comes back by its old pathname:
                # it lands inside src now, but in the copy it still names the original.
                spelled = os.path.normpath(
                    os.path.join(os.path.relpath(objects, src), entry)
                )
                if spelled == os.pardir or spelled.startswith(os.pardir + os.sep):
                    return os.path.relpath(alt, src)
    return ""


def repair_alternates(src: str, dest: str, files: List[str]) -> str:
    """Rewrite absolute alternates inside src to the same place under dest, in the copy,
    and check the borrowing repository's HEAD tree resolves there. Returns a problem, or "".
    """
    root, real = os.path.realpath(src), os.path.realpath(dest)
    for rel in files:
        p = os.path.join(real, rel)
        problem = _shared(p, real)
        if problem:
            return problem
        with open(p, encoding="utf-8", errors="surrogateescape") as f:
            lines = f.read().splitlines()
        fixed = []
        for line in lines:
            x = _alternate_entry(line)
            if x is None:
                return f"cannot read a quoted entry in the object alternates {rel}"
            if x and _alternate_in_source(x, src):
                rx = os.path.realpath(x)
                # Inside the folder: the copy. Reached through a link in it to another
                # repository: that repository's own path, which outlives the source.
                x = (
                    os.path.join(real, os.path.relpath(rx, root))
                    if _inside(rx, root)
                    else rx
                )
                line = _quote_alternate(x) if line.startswith('"') else x
                if not line.startswith('"') and ("\n" in x or x.startswith(('"', "#"))):
                    line = _quote_alternate(x)
            fixed.append(line)
        with open(p, "w", encoding="utf-8", errors="surrogateescape") as f:
            f.write("".join(x + "\n" for x in fixed))
        git_rel = os.path.dirname(os.path.dirname(os.path.dirname(rel)))
        has_head, _ = run(
            [
                "git",
                f"--git-dir={os.path.join(root, git_rel)}",
                "rev-parse",
                "-q",
                "--verify",
                "HEAD",
            ]
        )
        if has_head == 0:
            rc, _ = run(
                [
                    "git",
                    f"--git-dir={os.path.join(real, git_rel)}",
                    "cat-file",
                    "-e",
                    "HEAD^{tree}",
                ]
            )
            if rc:
                return f"could not repair the copied object alternates {rel}"
    return ""


def _outside_gitdir(checkout: str, root: str) -> str:
    """For a checkout whose .git is a file: its git directory if that lies outside root."""
    try:
        with open(os.path.join(checkout, ".git"), encoding="utf-8") as f:
            line = f.readline().strip()
    except (OSError, UnicodeDecodeError):
        return f"{checkout}/.git cannot be read"
    if not line.startswith("gitdir:"):
        return f"{checkout}/.git is not a gitdir pointer"
    gd = os.path.realpath(os.path.join(checkout, line[len("gitdir:") :].strip()))
    return "" if _inside(gd, root) else f"{checkout} uses git directory {gd}"


def _outside_worktree(dotgit: str, root: str) -> str:
    """Protect registered worktrees of nested repositories (and of the submodule
    repositories they keep), including offline locks."""
    checkout = os.path.dirname(dotgit)
    linked = (
        external_worktrees(checkout, root)
        if os.path.lexists(os.path.join(dotgit, "worktrees"))
        else []
    )
    if linked:
        return f"{checkout} has worktree {linked[0]}"
    return _module_outside_worktrees(dotgit, root)


def _module_outside_worktrees(git_dir: str, root: str) -> str:
    """A submodule repository kept in git_dir/modules (at any depth, initialised or
    deinitialised) that registers a worktree outside root: that worktree's .git file and
    index live in the module's admin directory, which goes with the folder."""
    modules = os.path.join(git_dir, "modules")
    for d, dirs, files in os.walk(modules):
        if "HEAD" in files and "objects" in dirs:
            if "worktrees" in dirs:
                linked = external_worktrees(d, root)
                if linked:
                    return (
                        f"retained module {os.path.relpath(d, root)} has worktree "
                        f"{linked[0]}"
                    )
            dirs[:] = [n for n in dirs if n == "modules"]
    return ""


def stash_commits(path: str) -> List[str]:
    """Every stash entry's commit (refs/stash and its reflog), newest first."""
    rc, out = run(["git", "log", "-g", "--format=%H", "refs/stash", "--"], cwd=path)
    return out.split() if rc == 0 else []


def unpushed_refs(worktree: bool, stashes: Iterable[str] = ()) -> List[str]:
    """Revisions whose commits are lost with the folder: HEAD, plus, for a standalone clone,
    every ref (--all: branches, tags, notes, refs/stash and any other namespace) and every
    stash entry (a linked worktree's refs and stash live on in its main repository). Stash
    entries are passed as commit ids, because --all reaches only the newest one.
    Notes refs have no remote-tracking copy, so notes always count as unpushed."""
    local = [] if worktree else ["--all", *stashes]
    return ["HEAD", *local, "--not", "--remotes"]


_PR_CACHE: Dict[str, Dict[str, str]] = {}


def pr_states(
    repo: str, _cache: Dict[str, Dict[str, str]] = _PR_CACHE
) -> Dict[str, str]:
    """Branch -> PR state for a repo, one gh call per repo; OPEN beats MERGED beats CLOSED."""
    if repo not in _cache:
        rank = {"OPEN": 3, "MERGED": 2, "CLOSED": 1}
        out: Dict[str, str] = {}
        rc, js = run(
            [
                "gh",
                "pr",
                "list",
                "--state",
                "all",
                "--limit",
                "2000",
                "--json",
                "headRefName,state",
            ],
            cwd=repo,
            timeout=120,
        )
        if rc == 0:
            for pr in json.loads(js or "[]"):
                b, s = pr["headRefName"], pr["state"]
                if rank.get(s, 0) > rank.get(out.get(b, ""), 0):
                    out[b] = s
        _cache[repo] = out
    return _cache[repo]


def fresh_pr_states(repo: str) -> Dict[str, str]:
    """pr_states read again from GitHub: a PR opened since the scan forbids deletion."""
    _PR_CACHE.pop(repo, None)
    return pr_states(repo)


class OpenFilesUnknown(RuntimeError):
    """lsof could not run, so whether a folder is in use is unknown."""


def open_files() -> List[Tuple[str, str]]:
    """(process, path) for every open file, from one lsof snapshot.

    Raises OpenFilesUnknown when lsof is missing, times out or prints nothing (a running
    system always has open files), so callers keep folders rather than assume none are used.
    lsof exits 1 when it cannot inspect some processes; its output is still used then.
    """
    rc, out = run(["lsof", "-n", "-Fcn"], timeout=300)
    if not out.strip():
        raise OpenFilesUnknown(f"lsof gave no output (exit {rc})")
    res, proc = [], ""
    for line in out.splitlines():
        if line.startswith("c"):
            proc = line[1:]
        elif line.startswith("n/"):
            res.append((proc, line[1:]))
    return res


def users_of(path: str, snapshot: Iterable[Tuple[str, str]]) -> List[str]:
    p = path.rstrip("/")
    return sorted({c for c, f in snapshot if f == p or f.startswith(p + "/")})


def scan(
    roots: Iterable[str],
    min_bytes: int = 100 << 20,
    with_git: bool = True,
    with_lsof: bool = True,
    progress: Callable[[str], None] = lambda s: None,
) -> List[Candidate]:
    """Every top-level folder under each root that is at least min_bytes, largest first."""
    snap: Optional[List[Tuple[str, str]]] = []
    if with_lsof:
        try:
            snap = open_files()
        except OpenFilesUnknown:
            snap = None
    out: List[Candidate] = []
    for root in roots:
        root = os.path.realpath(root)  # absolute and canonical, as lsof reports paths
        try:
            entries = sorted(os.scandir(root), key=lambda e: e.name)
        except OSError:
            continue
        for e in entries:
            if not e.is_dir(follow_symlinks=False):
                continue
            progress(e.path)
            size, files, newest = walk_stats(e.path)
            if size < min_bytes:
                continue
            c = Candidate(e.path, size, files, newest)
            if with_git:
                c.git = git_info(e.path, pr_states)
            c.in_use = (
                users_of(e.path, snap) if snap is not None else ["unknown (lsof)"]
            )
            out.append(c)
    out.sort(key=lambda c: -c.size)
    return out


# --------------------------------------------------------------------------- judgement


def blockers(
    c: Candidate, recent_hours: float, now: Optional[float] = None
) -> List[str]:
    """Reasons this folder looks active. Empty means idle and safe to move."""
    now = now or time.time()
    why = []
    if c.in_use:
        why.append("open by " + ",".join(c.in_use[:3]))
    if now - c.newest < recent_hours * 3600:
        why.append(f"changed {age(now - c.newest)} ago")
    g = c.git
    if g:
        if g.error:
            why.append(g.error)
        if g.linked:
            why.append(f"owns {len(g.linked)} other worktree(s)")
        if g.pr == "OPEN":
            why.append("open PR")
        if g.dirty:
            why.append(f"{g.dirty} uncommitted")
        if g.unpushed:
            why.append(f"{g.unpushed} unpushed")
    return why


def can_delete(c: Candidate) -> Tuple[bool, str]:
    """Delete without copying only a git checkout whose work is all on a remote."""
    g = c.git
    if not g:
        return False, "not a git checkout - move it instead"
    if g.error:
        return False, f"git state unknown ({g.error})"
    if g.linked:
        return False, f"other worktrees depend on its .git, e.g. {g.linked[0]}"
    if g.submodules:
        return (
            False,
            f"{g.submodules} submodule(s) may hold commits no remote has - use l",
        )
    if g.hidden:
        return (
            False,
            f"{g.hidden} tracked file(s) marked assume-unchanged or skip-worktree - use l",
        )
    if g.operation:
        return False, f"a {g.operation} is in progress - finish or abort it, or use l"
    if g.unpushed_tags:
        return (
            False,
            f"{g.unpushed_tags} annotated tag(s) or other ref(s) to a non-commit object on no remote - push them or use l",
        )
    if g.lfs_objects:
        # Commits can reach the remote without their LFS payloads (a push with
        # --no-verify skips the upload hook), so pushed refs do not prove them kept.
        return False, "holds Git LFS content the remote may lack - use l"
    if g.dirty:
        return False, f"{g.dirty} uncommitted changes"
    if g.unpushed:
        return False, f"{g.unpushed} commits on no remote"
    if g.pr == "OPEN":
        return False, "branch has an open PR"
    return True, ""


def age(seconds: float) -> str:
    s = max(0, seconds)
    for unit, n in (("d", 86400), ("h", 3600), ("m", 60)):
        if s >= n:
            return f"{int(s // n)}{unit}"
    return f"{int(s)}s"


def human(n: float) -> str:
    for unit in ("B", "K", "M", "G", "T"):
        if abs(n) < 1024 or unit == "T":
            return f"{n:.0f}{unit}" if unit in "BK" else f"{n:.1f}{unit}"
        n /= 1024
    return f"{n:.1f}T"


def describe(c: Candidate, now: Optional[float] = None) -> str:
    now = now or time.time()
    parts = [f"idle {age(now - c.newest)}"]
    g = c.git
    if g:
        parts.append(g.branch or "?")
        parts.append("clean" if not g.dirty else f"{g.dirty} dirty")
        if g.unpushed:
            parts.append(f"{g.unpushed} unpushed")
        parts.append(f"PR {g.pr.lower()}" if g.pr else "no PR")
    else:
        parts.append("not git")
    if c.in_use:
        parts.append("IN USE")
    return " · ".join(parts)


# --------------------------------------------------------------------------- copy + verify


# Extended attributes macOS manages itself (provenance, quarantine, Finder and Spotlight
# metadata). They are not compared; every other attribute is part of the manifest.
# Attributes macOS adds and manages itself, which a copy may drop or rewrite without loss.
# Every other attribute, com.apple.ResourceFork and com.apple.FinderInfo included, is
# content: it is verified, and a tar that cannot hold it is refused.
DISPOSABLE_XATTRS = {
    "com.apple.provenance",
    "com.apple.quarantine",
    "com.apple.macl",
    "com.apple.lastuseddate#PS",
}
MODE_KEY = "\0mode"  # manifest key for permission bits: <relative path>\0mode
XATTR_KEY = "\0xattr:"  # manifest key for an attribute: <relative path>\0xattr:<name>


def xattrs(path: str) -> Dict[str, bytes]:
    """Extended attributes of path (not following a final symlink), system ones left out."""
    names: List[str] = []
    if hasattr(os, "listxattr"):  # Linux
        try:
            names = os.listxattr(path, follow_symlinks=False)
            vals = {n: os.getxattr(path, n, follow_symlinks=False) for n in names}
        except OSError:
            return {}
    else:  # macOS: libc listxattr/getxattr with XATTR_NOFOLLOW
        import ctypes

        libc = ctypes.CDLL(None, use_errno=True)
        libc.listxattr.restype = libc.getxattr.restype = ctypes.c_ssize_t
        bpath = os.fsencode(path)
        size = libc.listxattr(bpath, None, 0, 1)
        if size <= 0:
            return {}
        buf = ctypes.create_string_buffer(size)
        size = libc.listxattr(bpath, buf, size, 1)
        names = [
            n.decode("utf-8", "surrogateescape")
            for n in buf.raw[:size].split(b"\0")
            if n
        ]
        vals = {}
        for n in names:
            bn = n.encode("utf-8", "surrogateescape")
            vsize = libc.getxattr(bpath, bn, None, 0, 0, 1)
            if vsize < 0:
                continue
            vbuf = ctypes.create_string_buffer(max(vsize, 1))
            got = libc.getxattr(bpath, bn, vbuf, vsize, 0, 1)
            vals[n] = vbuf.raw[: max(got, 0)]
    return {n: v for n, v in vals.items() if n not in DISPOSABLE_XATTRS}


def set_link_xattr(path: str, name: str, value: bytes) -> None:
    """Set an extended attribute on path itself, not following a final symlink. Failure is
    left for the caller's read-back to catch."""
    try:
        if hasattr(os, "setxattr"):  # Linux
            os.setxattr(path, name, value, follow_symlinks=False)
            return
        import ctypes

        libc = ctypes.CDLL(None, use_errno=True)
        libc.setxattr(
            os.fsencode(path),
            name.encode("utf-8", "surrogateescape"),
            value,
            len(value),
            0,
            1,  # XATTR_NOFOLLOW
        )
    except OSError:
        pass


class UnsupportedFile(RuntimeError):
    """A named pipe, socket or device: reading it could block forever, and no copy holds it."""


def manifest(root: str) -> Dict[str, str]:
    """Relative path -> sha256 for files, 'link:<target>' for symlinks, under root; plus
    <path>\0xattr:<name> -> sha256 of the value for each non-system extended attribute, and
    <path>\0mode -> permission bits of each file and directory (the folder's own as ".").
    chmod does not move mtime, so a permission change is caught only by comparing these.
    """
    out: Dict[str, str] = {"." + MODE_KEY: mode_of(os.lstat(root).st_mode)}
    # The folder's own attributes too: walking visits only its descendants.
    for an, av in xattrs(root).items():
        out["." + XATTR_KEY + an] = hashlib.sha256(av).hexdigest()
    for d, dirs, files in os.walk(root):
        for name in dirs + files:
            p = os.path.join(d, name)
            rel = os.path.relpath(p, root)
            if os.path.islink(p):
                out[rel] = "link:" + os.readlink(p)
                # A symlink carries its own attributes (macOS): verify them too, so a
                # tar that drops them is refused like one that drops a file's.
                for an, av in xattrs(p).items():
                    out[rel + XATTR_KEY + an] = hashlib.sha256(av).hexdigest()
                continue
            mode = os.lstat(p).st_mode
            if not (stat.S_ISREG(mode) or stat.S_ISDIR(mode)):
                raise UnsupportedFile(
                    f"{rel} is not a regular file (pipe, socket or device)"
                )
            if name in files:
                h = hashlib.sha256()
                with open(p, "rb") as f:
                    for chunk in iter(lambda: f.read(1 << 20), b""):
                        h.update(chunk)
                out[rel] = h.hexdigest()
            out[rel + MODE_KEY] = mode_of(mode)
            for an, av in xattrs(p).items():
                out[rel + XATTR_KEY + an] = hashlib.sha256(av).hexdigest()
    return out


def mode_of(st_mode: int) -> str:
    return format(stat.S_IMODE(st_mode), "04o")


def compare(src: Dict[str, str], dst: Dict[str, str]) -> List[str]:
    """Differences that make a copy unverified (destination extras are allowed)."""
    probs = [f"missing {p}" for p in src if p not in dst]
    probs += [f"differs {p}" for p in src if p in dst and dst[p] != src[p]]
    return [
        p.replace(XATTR_KEY, " extended attribute ").replace(MODE_KEY, " permissions")
        for p in probs
    ]


def copy_tree(src: str, dst: str) -> Tuple[int, str]:
    """Copy src's contents into dst, keeping symlinks, modes, times and extended attributes.

    macOS ships openrsync, which cannot copy extended attributes, so ditto is used there.
    ditto gives src's own attributes only to a destination it creates, so dst is not made
    first; rsync applies them from the trailing-slash source either way.
    """
    os.makedirs(os.path.dirname(dst.rstrip("/")) or ".", exist_ok=True)
    if shutil.which("ditto"):
        cmd = ["ditto", src, dst]
    else:
        cmd = [
            "rsync",
            "-aX",
            "--partial",
            src.rstrip("/") + "/",
            dst.rstrip("/") + "/",
        ]
    p = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        stdin=subprocess.DEVNULL,
    )
    return p.returncode, p.stderr.strip()


# Written by this tool's own git commands (index refresh, temporary refs), so not a sign of
# other activity.
# Anything else under .git - a new commit, ref or object - still counts.
GIT_SELF_WRITES = (
    ".git",
    os.path.join(".git", "index"),
    os.path.join(
        ".git", "refs"
    ),  # the temporary stash refs bundle_unpushed adds and removes
)


def changed_since(root: str, start: float) -> List[str]:
    out = []
    for d, dirs, files in os.walk(root):
        for name in dirs + files:
            p = os.path.join(d, name)
            rel = os.path.relpath(p, root)
            try:
                if os.lstat(p).st_mtime > start and rel not in GIT_SELF_WRITES:
                    out.append(rel)
            except OSError:
                pass
    return out


class WorktreeRemovalRefused(RuntimeError):
    """Git did not authorise removal of the selected linked worktree."""


def remove(c_path: str, git: Optional[dict]) -> None:
    """Remove a folder; a linked worktree goes through git so its admin entry goes too."""
    if git and git.get("worktree"):
        repo = git.get("repo")
        if not repo:
            raise WorktreeRemovalRefused(
                "cannot identify the linked worktree repository; no filesystem fallback"
            )
        rc, _ = run(
            ["git", "-C", repo, "worktree", "remove", "--force", c_path],
            timeout=600,
        )
        # No repository-wide prune: it would also drop the registration and index of any
        # other, unlocked worktree that is offline for now. remove already unregistered it.
        if rc or os.path.lexists(c_path):
            raise WorktreeRemovalRefused(
                "Git refused to remove the linked worktree; check its lock and status"
            )
        return
    for d, dirs, _ in os.walk(
        c_path
    ):  # read-only trees (Go module cache) need write bits
        for name in dirs:
            if os.path.islink(os.path.join(d, name)):
                continue  # chmod would follow the link to a directory outside the tree
            p = os.path.join(d, name)
            try:
                # Owner bits only: widening to 0755 would expose what a private folder
                # protects for as long as the walk and removal take, or for good on error.
                mode = stat.S_IMODE(os.lstat(p).st_mode)
                if mode & stat.S_IRWXU != stat.S_IRWXU:
                    os.chmod(p, mode | stat.S_IRWXU)
            except OSError:
                pass
    shutil.rmtree(c_path)


class _NoHardLinks(dict):
    """tarfile's inode table that never matches, so every file is stored in full."""

    def __contains__(self, key) -> bool:
        return False


def pack(src: str, tar_path: str, arcroot: str) -> None:
    """Write src into one uncompressed tar at tar_path (via .part, then rename)."""
    import tarfile
    import tempfile

    # A new, exclusively created, owner-only file: never open (and truncate) whatever
    # already sits at a fixed .part name, which could be a symlink into other data, and
    # never expose the contents (the modes inside the tar do not protect them).
    fd, part = tempfile.mkstemp(
        prefix=os.path.basename(tar_path) + ".",
        suffix=".part",
        dir=os.path.dirname(tar_path) or ".",
    )
    try:
        with os.fdopen(fd, "wb") as raw, tarfile.open(
            fileobj=raw, mode="w", format=tarfile.PAX_FORMAT
        ) as tf:
            tf.inodes = _NoHardLinks()
            tf.add(src, arcname=arcroot)
        os.replace(part, tar_path)
    except BaseException:
        os.unlink(part)
        raise


def tar_manifest(tar_path: str, arcroot: str = "") -> Dict[str, str]:
    """The manifest() of a tar's contents, read back sequentially from tar_path."""
    import tarfile

    out: Dict[str, str] = {}
    with tarfile.open(tar_path, "r|") as tf:
        for m in tf:
            rel = m.name
            if arcroot:
                if rel == arcroot:
                    rel = "."
                else:
                    rel = (
                        rel[len(arcroot) + 1 :]
                        if rel.startswith(arcroot + "/")
                        else rel
                    )
            if not m.issym():
                out[rel + MODE_KEY] = mode_of(m.mode)
            if m.issym():
                out[rel] = "link:" + m.linkname
            elif m.isfile():
                h = hashlib.sha256()
                f = tf.extractfile(m)
                for chunk in iter(lambda: f.read(1 << 20), b""):
                    h.update(chunk)
                out[rel] = h.hexdigest()
    return out


def hash_paths(root: str, rels: Iterable[str]) -> Dict[str, str]:
    out: Dict[str, str] = {}
    for rel in rels:
        p = os.path.join(root, rel)
        if os.path.islink(p):
            out[rel] = "link:" + os.readlink(p)
        elif os.path.isfile(p):
            h = hashlib.sha256()
            with open(p, "rb") as f:
                for chunk in iter(lambda: f.read(1 << 20), b""):
                    h.update(chunk)
            out[rel] = h.hexdigest()
            out[rel + MODE_KEY] = mode_of(os.lstat(p).st_mode)
    return out


class WorkNotSaveable(RuntimeError):
    """The checkout holds work that save cannot capture; copy the whole folder instead."""


def check_staged_links(src: str) -> None:
    """Reject changed symlink blobs whose staged targets need relocation."""
    rc, diff = run(
        [
            "git",
            "diff",
            "--cached",
            "--raw",
            "--no-abbrev",
            "--no-renames",
            "--no-ext-diff",
            "--no-textconv",
            "--no-color",
            "-z",
            "--",
        ],
        cwd=src,
    )
    if rc:
        raise WorkNotSaveable("git diff of staged links failed")
    records = diff.split("\0")[:-1]
    if len(records) % 2 or (diff and not diff.endswith("\0")):
        raise WorkNotSaveable("could not parse staged file modes")
    root = os.path.realpath(src)
    for header, path in zip(records[::2], records[1::2]):
        fields = header.split()
        if len(fields) != 5 or not header.startswith(":"):
            raise WorkNotSaveable("could not parse staged file modes")
        if fields[1] != "120000":
            continue
        rc, target = run(["git", "cat-file", "blob", fields[3]], cwd=src)
        if rc or not target or "\0" in target:
            raise WorkNotSaveable(f"could not read staged symlink {path!r}")
        if _link_target_repair(os.path.dirname(os.path.join(root, path)), target, root):
            raise WorkNotSaveable(
                f"{path} is a staged symlink whose target depends on where this checkout is"
            )


def tracked_attrs(src: str) -> str:
    """Why save or delete would lose an extended attribute on unchanged content, or "".

    Git status ignores attributes, so a clean tracked file (or the directory holding it)
    can carry one that neither the remote nor files.tar keeps: a resource fork, Finder
    info or a user.* tag. Checks every tracked path, its directories and the root.
    """
    rc, z = run(["git", "ls-files", "-z"], cwd=src)
    if rc:
        return "git ls-files failed, so tracked files' attributes cannot be checked"
    seen = set()
    for path in z.split("\0"):
        if not path:
            continue
        parts = Path(path).parts
        for i in range(len(parts) + 1):
            rel = os.path.join(*parts[:i]) if i else ""
            if rel in seen:
                continue
            seen.add(rel)
            p = os.path.join(src, rel) if rel else src
            if not os.path.lexists(p):
                continue
            attrs = xattrs(p)
            if attrs:
                return (
                    f"{rel or '.'} has extended attribute {sorted(attrs)[0]}, which git "
                    "and files.tar do not keep - use l to copy the whole checkout"
                )
    return ""


def check_tracked_links(src: str) -> None:
    """Reject unchanged tracked symlinks whose target depends on where the checkout is.

    Save Work restores into a fresh clone elsewhere, where such a link (an absolute path
    into this checkout, or a relative one out of it) would no longer reach its target.
    """
    rc, out = run(["git", "ls-files", "-s", "-z"], cwd=src)
    if rc:
        raise WorkNotSaveable(
            "git ls-files failed, so tracked symlinks cannot be checked"
        )
    root = os.path.realpath(src)
    for entry in out.split("\0"):
        meta, _, path = entry.partition("\t")
        if not meta.startswith("120000 "):
            continue
        p = os.path.join(src, path)
        if os.path.islink(p) and _link_repair(p, root):
            raise WorkNotSaveable(
                f"{path} is a symlink whose target depends on where this checkout is"
            )


def work_paths(src: str) -> List[str]:
    """Files a checkout would lose: modified, added and untracked (not ignored) paths.

    Raises WorkNotSaveable if git status fails, if a submodule or nested repository has
    changes (directories whose work the saved files and patch would not hold), if an
    untracked path git reports cannot be found, or if a changed file carries extended
    attributes, which files.tar does not keep.
    """
    check_staged_links(src)
    check_tracked_links(src)
    rc, z = run(
        ["git", "status", "--porcelain=v1", "-z", "--untracked-files=all"], cwd=src
    )
    if rc:
        raise WorkNotSaveable("git status failed")
    parts = z.split("\0")
    paths, i = [], 0
    dirs_seen: set = set()
    while i < len(parts):
        entry = parts[i]
        i += 1
        if len(entry) < 4:
            continue
        xy, path = entry[:2], entry[3:]
        if "R" in xy or "C" in xy:
            i += 1  # the rename's original path follows
        if ignored_status(entry) or (
            xy == "??" and any(seg in IGNORED_UNTRACKED for seg in Path(path).parts)
        ):
            continue
        p = os.path.join(src, path.rstrip("/"))
        if os.path.isdir(p) and not os.path.islink(p):
            raise WorkNotSaveable(
                f"{path.rstrip('/')} is a submodule or nested repository with changes"
            )
        if xy == "??" and not os.path.lexists(p):
            raise WorkNotSaveable(f"untracked {path!r} cannot be found to save")
        if os.path.islink(p) and _link_repair(p, os.path.realpath(src)):
            # Restored into a fresh clone elsewhere, the link would still name the source
            # (an absolute path inside it) or resolve somewhere else (a relative path out).
            raise WorkNotSaveable(
                f"{path} is a symlink whose target depends on where this checkout is"
            )
        if os.path.islink(p) or os.path.isfile(p):
            attrs = xattrs(p)
            if attrs:
                raise WorkNotSaveable(
                    f"{path} has extended attribute {sorted(attrs)[0]}, which files.tar "
                    "would drop"
                )
            # files.tar records files only, so a folder's attributes (an untracked
            # folder's above all, which tracked_attrs() never sees) would be dropped.
            folders = Path(path).parts[:-1]
            for n in range(1, len(folders) + 1):
                rel = os.path.join(*folders[:n])
                if rel in dirs_seen:
                    continue
                dirs_seen.add(rel)
                attrs = xattrs(os.path.join(src, rel))
                if attrs:
                    raise WorkNotSaveable(
                        f"{rel} has extended attribute {sorted(attrs)[0]}, which "
                        "files.tar would drop"
                    )
            paths.append(path)
    return sorted(set(paths))


def patch_applies_to_head(src: str, patch: str) -> bool:
    """True if patch applies cleanly to HEAD, checked in a scratch index (the checkout's own
    index and files are untouched). An empty patch applies trivially."""
    if os.path.getsize(patch) == 0:
        return True
    import tempfile

    with tempfile.TemporaryDirectory(prefix="data-logistics-index-") as scratch:
        env = dict(os.environ, GIT_INDEX_FILE=os.path.join(scratch, "index"))
        for cmd in (
            ["git", "read-tree", "HEAD"],
            ["git", "apply", "--cached", "--check", patch],
        ):
            p = subprocess.run(
                cmd, cwd=src, env=env, capture_output=True, stdin=subprocess.DEVNULL
            )
            if p.returncode:
                return False
    return True


# Plain patches whatever the checkout's configuration: no external diff helper or textconv
# filter (their output is for reading, not applying), no colour, a/ b/ prefixes.
PLAIN_DIFF = [
    "git",
    "-c",
    "diff.noprefix=false",
    "-c",
    "diff.mnemonicPrefix=false",
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--binary",
]

UNKNOWN = "unknown"


def plain_diff(src: str, which: str) -> Optional[bytes]:
    """`git diff HEAD` (which="HEAD") or `git diff --cached`, as bytes; None on failure."""
    p = subprocess.run(
        PLAIN_DIFF + [which],
        cwd=src,
        capture_output=True,
        stdin=subprocess.DEVNULL,
        env=dict(os.environ, GIT_OPTIONAL_LOCKS="0"),
    )
    return None if p.returncode else p.stdout


def history_state(src: str, worktree: bool) -> Tuple[str, ...]:
    """HEAD, every commit on no remote, and hashes of the unstaged and staged changes: what
    a save or a worktree's bundle captured. Diffs write nothing a check would miss, so a
    file staged, deleted or edited after the patches were written shows here, including a
    deletion, which no surviving file reveals. Any part that cannot be read is UNKNOWN,
    and an UNKNOWN keeps the checkout."""
    rc, head = run(["git", "rev-parse", "--verify", "-q", "HEAD"], cwd=src)
    refs = unpushed_refs(worktree, [] if worktree else stash_commits(src))
    rc2, out = run(["git", "rev-list", *refs], cwd=src)
    commits = UNKNOWN if rc2 else ",".join(sorted(out.split()))
    parts = [head.strip() if rc == 0 else "unborn", commits]
    for which in ("HEAD", "--cached"):
        d = plain_diff(src, which) if rc == 0 else b""
        parts.append(UNKNOWN if d is None else hashlib.sha256(d).hexdigest())
    return tuple(parts)


def _private_tracked_folders(src: str, saved: Iterable[str]) -> set:
    """Folders of tracked files that withhold read or search from group or others. Git
    keeps no folder modes, so a fresh clone recreates them with the umask and would
    expose unchanged tracked files they protected."""
    rc, out = run(["git", "ls-files", "-z"], cwd=src)
    if rc:
        raise WorkNotSaveable(
            "git ls-files failed, so folder permissions cannot be saved"
        )
    tracks = {name for name in out.split("\0") if name}
    saved_paths = set(saved)
    for name in sorted(tracks - saved_paths):
        try:
            st = os.lstat(os.path.join(src, name))
        except FileNotFoundError:
            continue
        if stat.S_ISREG(st.st_mode) and st.st_mode & 0o044 != 0o044:
            raise WorkNotSaveable(
                f"{name} has private tracked file permissions not kept by Save Work; "
                "use l to copy the whole checkout"
            )
    found = set()
    for d in {
        os.path.join(*Path(name).parts[:n])
        for name in tracks
        for n in range(1, len(Path(name).parts))
    }:
        try:
            st = os.lstat(os.path.join(src, d))
        except FileNotFoundError:
            continue  # a deleted tracked folder: the patch records it
        if stat.S_ISDIR(st.st_mode) and st.st_mode & 0o055 != 0o055:
            found.add(d)
    return found


def work_manifest(src: str, paths: List[str]) -> Tuple[Dict[str, str], List[str]]:
    """Hashes and modes of saved files plus the modes of every folder above them.

    Folder entries carry each saved file's parent permissions, so a 0700 folder that
    keeps an untracked secret private is not recreated with the umask on restore.
    """
    out = hash_paths(src, paths)
    folders = sorted(
        {"."}
        | {
            os.path.join(*Path(rel).parts[:n])
            for rel in paths
            for n in range(1, len(Path(rel).parts))
        }
        | _private_tracked_folders(src, paths)
    )
    for rel in folders:
        st = os.lstat(os.path.join(src, rel))
        if not stat.S_ISDIR(st.st_mode):
            raise WorkNotSaveable(
                f"{rel} is not a folder, so files.tar cannot record it"
            )
        out[rel + MODE_KEY] = mode_of(st.st_mode)
    return out, folders


def save_work(src: str, git: dict, out: str, log=print) -> Tuple[bool, str, dict]:
    """Save a checkout's uncommitted files and unpushed commits to out, verified.

    out/files.tar holds every modified, added and untracked file as it is on disk;
    out/changes.patch is `git diff HEAD --binary` and out/staged.patch is
    `git diff --cached --binary` (the index, which can differ from the working file);
    out/unpushed.bundle holds commits that are
    on no remote (git clone or git fetch from it); out/info.json records branch and HEAD.
    """
    try:
        paths = work_paths(src)
    except WorkNotSaveable as e:
        return False, f"{e} - use l to copy the whole checkout", {}
    # The tar and patches can contain files whose source permissions were 0600.
    # Never write into a pre-existing directory or symlink, even after allocation.
    try:
        os.makedirs(out, mode=0o700, exist_ok=False)
    except OSError as e:
        return False, f"could not create a private saved-work directory: {e}", {}
    try:
        expected, folders = work_manifest(src, paths)
    except WorkNotSaveable as e:
        return False, str(e), {}
    log(f"  saving {len(paths)} changed files to {out}")
    tar_path = os.path.join(out, "files.tar")
    part = tar_path + ".part"
    import tarfile

    with tarfile.open(part, "w", format=tarfile.PAX_FORMAT) as tf:
        tf.inodes = _NoHardLinks()
        for rel in folders + paths:
            tf.add(os.path.join(src, rel), arcname=rel, recursive=False)
    os.replace(part, tar_path)
    probs = compare(expected, tar_manifest(tar_path))
    if probs:
        return False, f"files.tar: {len(probs)} problems, e.g. {probs[0]}", {}
    # changes.patch: working tree against HEAD. staged.patch: the index against HEAD,
    # which differs when a file was staged and then edited or reverted on disk.
    for fname, which in (("changes.patch", "HEAD"), ("staged.patch", "--cached")):
        diff = plain_diff(src, which)
        if diff is None:
            return False, f"git diff {which} failed", {}
        patch_path = os.path.join(out, fname)
        with open(patch_path, "wb") as f:
            f.write(diff)
        with open(patch_path, "rb") as f:
            if f.read() != diff:
                return False, f"{fname} did not read back identically", {}
        if not patch_applies_to_head(src, patch_path):
            return (
                False,
                f"{fname} does not apply to HEAD, so it could not restore the work",
                {},
            )
    worktree = bool(git.get("worktree"))
    refs = unpushed_refs(worktree, [] if worktree else stash_commits(src))
    unpushed, problem = bundle_unpushed(src, refs, os.path.join(out, "unpushed.bundle"))
    if problem:
        return False, problem, {}
    head = run(["git", "rev-parse", "HEAD"], cwd=src)[1].strip()
    info = {
        "source": src,
        "repo": git.get("repo", ""),
        "branch": git.get("branch", ""),
        "head": head,
        "files": expected,
        "unpushed_commits": unpushed,
    }
    with open(os.path.join(out, "info.json"), "w") as f:
        json.dump(info, f, indent=1)
    return True, "", info


# Where to look for symlinks that point into a folder before removing it. A link elsewhere
# into the folder means other work refers to it by path; moving it would leave the link
# dangling (and evidence only in an archive), so the move is refused until the reference is
# updated. Database rows and configuration that name paths are not searched.
REF_SKIP_DIRS = {"node_modules", ".git", "__pycache__", ".venv"}


def default_ref_roots(scan_roots: Iterable[str]) -> List[str]:
    """Roots to index for links into the folders, as absolute paths: a saved plan may be
    applied from another working directory, where a relative root names somewhere else.
    """
    env = os.environ.get("DATA_LOGISTICS_REF_ROOTS", "")
    roots = (
        [r for r in env.split(":") if r]
        if env
        else [*scan_roots, str(HOME / "code"), str(HOME / ".local/state")]
    )
    return list(dict.fromkeys(os.path.abspath(os.path.expanduser(r)) for r in roots))


def link_targets(path: str) -> set:
    """Include every symlink encountered en route to the final resolved target."""
    if not os.path.isabs(path):
        path = os.path.join(os.getcwd(), path)
    pending = deque(path.split(os.sep))
    result = {os.path.realpath(path)}
    parent = os.sep
    seen = set()
    while pending:
        item = pending.popleft()
        if not item or item == ".":
            continue
        if item == "..":
            parent = os.path.dirname(parent)
            continue
        candidate = os.path.join(parent, item)
        if not os.path.islink(candidate):
            parent = candidate
            continue
        result.add(candidate)
        state = (candidate, tuple(pending))
        if state in seen or len(seen) >= 40:
            break
        seen.add(state)
        target = os.readlink(candidate)
        if os.path.isabs(target):
            parent = os.sep
        pending.extendleft(reversed(target.split(os.sep)))
    return result


def link_index(roots: Iterable[str], log=lambda s: None) -> List[Tuple[str, str]]:
    """(link, resolved target) for every symlink under roots, without following links, and
    (alternates file, object directory) for every repository there that borrows objects
    (git clone --shared): removing the lender would break the borrower just the same."""
    out: List[Tuple[str, str]] = []
    for root in roots:
        log(f"  indexing symlinks under {root}")
        for d, dirs, files in os.walk(root):
            if ".git" in dirs:  # before .git is pruned from the walk below
                out += git_dir_references(os.path.join(d, ".git"))
                out += local_remote_references(d, os.path.join(d, ".git"))
                out += hooks_references(
                    d, os.path.join(d, ".git"), base=os.path.join(d, ".git")
                )
                out += submodule_url_references(d, os.path.join(d, ".git"))
                out += attributes_file_references(d, os.path.join(d, ".git"))
            elif "HEAD" in files and "objects" in dirs:  # a bare repository
                out += git_dir_references(d)
                out += local_remote_references(d, os.path.join(d, "config"))
                out += hooks_references(d, os.path.join(d, "config"))
                out += attributes_file_references(d, os.path.join(d, "config"))
            if ".git" in files:  # a pointer to a git directory kept elsewhere
                out += git_pointer(os.path.join(d, ".git"))
                out += local_remote_references(d, os.path.join(d, ".git"))
                # Receive hooks run in the git directory: a relative hooksPath is
                # read from there too.
                gds = pointed_git_dirs(os.path.join(d, ".git"))
                out += hooks_references(
                    d, os.path.join(d, ".git"), base=gds[0] if gds else None
                )
                out += submodule_url_references(d, os.path.join(d, ".git"))
                out += attributes_file_references(d, os.path.join(d, ".git"))
                # That directory (and a linked worktree's common one) can borrow objects
                # or name an LFS store too, wherever it is kept: --separate-git-dir.
                for gd in pointed_git_dirs(os.path.join(d, ".git")):
                    out += git_dir_references(gd)
            dirs[:] = [
                x
                for x in dirs
                if x not in REF_SKIP_DIRS or os.path.islink(os.path.join(d, x))
            ]
            for name in dirs + files:
                p = os.path.join(d, name)
                if os.path.islink(p):
                    out.extend((p, target) for target in link_targets(p))
    return out


def submodule_url_references(checkout: str, marker: str) -> List[Tuple[str, str]]:
    """Incoming dependencies from a checkout's local submodule URLs (absolute, or relative
    to a local default remote): its effective
    submodule.<name>.url settings and, for a submodule not yet initialised, .gitmodules.
    git submodule update --init would fetch from the supplier those name."""
    sources = [["--file", os.path.join(checkout, ".gitmodules")], []]
    out = []
    for source in sources:
        if source and not os.path.isfile(source[1]):
            continue
        rc, text = run(
            [
                "git",
                "config",
                *source,
                "--null",
                "--get-regexp",
                r"^submodule\..*\.url$",
            ],
            cwd=checkout,
        )
        if rc:
            continue
        for record in text.split("\0"):
            _, _, url = record.partition("\n")
            if not url:
                continue
            if url.startswith(("./", "../")):
                url = _relative_url(_submodule_base(checkout), url)
            # Apply url.<base>.insteadOf rewrites as a fetch would.
            rc, expanded = run(["git", "ls-remote", "--get-url", url], cwd=checkout)
            if not rc and expanded.strip():
                url = expanded.strip()
            if url.startswith("file://"):
                url = url[len("file://") :]
            url = os.path.expanduser(url)
            if os.path.isabs(url):
                out += [(marker, target) for target in link_targets(url)]
    return out


def _submodule_base(checkout: str) -> str:
    """What git submodule resolves a relative URL (../supplier.git) against: the
    superproject's default remote URL as configured (its branch's remote, else origin),
    a relative local one read from the superproject, or the superproject itself when it
    has no such remote."""
    rc, branch = run(["git", "symbolic-ref", "-q", "--short", "HEAD"], cwd=checkout)
    remote = ""
    if not rc and branch.strip():
        remote = run(
            ["git", "config", "--get", f"branch.{branch.strip()}.remote"], cwd=checkout
        )[1].strip()
    remote = remote or "origin"
    rc, url = run(["git", "config", "--get", f"remote.{remote}.url"], cwd=checkout)
    url = url.strip()
    if rc or not url:
        return checkout
    if url.startswith(("./", "../")):
        return os.path.normpath(os.path.join(checkout, url))
    return url


def _relative_url(base: str, rel: str) -> str:
    """base joined with a ./ or ../ submodule URL as git submodule does: each ../ drops
    one component of base, whether it ends at a / or at the : of a host:path URL."""
    base = base.rstrip("/")
    sep = "/"
    while True:
        if rel.startswith("./"):
            rel = rel[2:]
        elif rel.startswith("../"):
            rel = rel[3:]
            i = max(base.rfind("/"), base.rfind(":"))
            if i < 0:
                base, sep = ".", "/"
            else:
                base, sep = base[:i], base[i]
        else:
            break
    return base + sep + rel


def local_remote_references(checkout: str, marker: str) -> List[Tuple[str, str]]:
    """Incoming dependencies from a checkout's actual effective local Git remotes."""
    remotes = _effective_local_remotes(checkout, resolve=False)
    return [
        (marker, target)
        for paths in (remotes or {}).values()
        for path in paths
        for target in link_targets(path)
    ]


def hooks_references(
    checkout: str, marker: str, base: Optional[str] = None
) -> List[Tuple[str, str]]:
    """An effective core.hooksPath and the links on its way: moving the folder it names
    would silently disable the checkout's hooks."""
    # The value as spelt (git rev-parse would resolve its links away); a relative one is
    # read from the top of the working tree, or from a bare repository itself.
    rc, out = run(
        ["git", "config", "--null", "--path", "--get", "core.hooksPath"], cwd=checkout
    )
    path = out.split("\0")[0]
    if rc or not path:
        return []
    # Retained modules may still declare a worktree, but receive-side hooks run
    # from the Git directory. Index both applicable bases for a relative value.
    bases = [checkout]
    if base and base != checkout:
        bases.append(base)
    return [
        (marker, target)
        for cwd in bases
        for target in link_targets(os.path.join(cwd, path))
    ]


def attributes_file_references(
    checkout: str, marker: str, base: Optional[str] = None
) -> List[Tuple[str, str]]:
    bases = [checkout]
    if base and base != checkout:
        bases.append(base)
    out = []
    for key in GIT_FILE_SETTINGS:
        rc, path = attributes_file_path(checkout, key)
        if rc or not path:
            continue
        out += [
            (marker, target)
            for cwd in bases
            for target in link_targets(os.path.join(cwd, path))
        ]
    return out


def git_pointer(dotgit: str) -> List[Tuple[str, str]]:
    """Resolved Git directory and intermediate links the .git pointer depends on."""
    if not os.path.isfile(dotgit):
        return []
    try:
        with open(dotgit, encoding="utf-8", errors="surrogateescape") as f:
            contents = f.read(1 << 20)
    except OSError:
        return []
    if not contents.startswith("gitdir:"):
        return []
    target = contents[len("gitdir:") :].strip()
    if not target or "\0" in target:
        return []
    return [
        (dotgit, value)
        for value in link_targets(os.path.join(os.path.dirname(dotgit), target))
    ]


def pointed_git_dirs(dotgit: str) -> List[str]:
    """The git directory a .git file names and, for a linked worktree, its common directory."""
    try:
        with open(dotgit, encoding="utf-8", errors="surrogateescape") as f:
            contents = f.read(1 << 20)
    except OSError:
        return []
    if not contents.startswith("gitdir:"):
        return []
    target = contents[len("gitdir:") :].strip()
    if not target or "\0" in target:
        return []
    gd = os.path.realpath(os.path.join(os.path.dirname(dotgit), target))
    found = [gd]
    try:
        with open(os.path.join(gd, "commondir"), encoding="utf-8") as f:
            common = f.read().strip()
        if common:
            found.append(os.path.realpath(os.path.join(gd, common)))
    except (OSError, UnicodeDecodeError):
        pass
    return found


# Places in a git directory where a storage symlink can stand in for a real directory
# (git dir itself: lfs, objects, modules ...; then their immediate children).
GIT_DIR_LINK_PARENTS = ("", "lfs", "objects", "objects/info", "modules", "info")


def work_tree_reference(git_dir: str) -> List[Tuple[str, str]]:
    """A configured core.worktree and the links on its way: a git directory used with
    --git-dir needs that working tree, which has no .git marker to find it by."""
    cfg = os.path.join(git_dir, "config")
    if not os.path.isfile(cfg):
        return []
    # The effective value: with extensions.worktreeConfig, config.worktree overrides it.
    value, _ = _relocation_config(cfg, "core.worktree")
    if not value or "\0" in value:
        return []
    path = os.path.join(git_dir, os.path.expanduser(value))
    origin = _setting_file(cfg, "core.worktree")
    return [(origin, target) for target in link_targets(path)]


def registered_worktree_settings(git_dir: str) -> List[Tuple[str, str]]:
    """Hooks, attributes and excludes files and the LFS store each registered linked
    worktree uses, read in
    its own Git context (with its config.worktree) from its admin directory. The walk
    only reaches a worktree's checkout while it is present; an offline (or outside) one
    still runs those settings once it is back."""
    admins = os.path.join(git_dir, "worktrees")
    try:
        names = sorted(os.listdir(admins))
    except OSError:
        return []
    out: List[Tuple[str, str]] = []
    for name in names:
        admin = os.path.join(admins, name)
        try:
            with open(os.path.join(admin, "gitdir"), encoding="utf-8") as f:
                pointer = f.read().strip()
        except (OSError, UnicodeDecodeError):
            continue
        if not pointer:
            continue
        # gitdir names the worktree's .git file; a relative setting is read from there.
        tree = os.path.dirname(os.path.join(admin, pointer))
        wt_cfg = os.path.join(admin, "config.worktree")
        marker = wt_cfg if os.path.isfile(wt_cfg) else admin
        for key in ("core.hooksPath", *GIT_FILE_SETTINGS):
            rc, value = run(
                ["git", "--git-dir", admin, "config", "--null", "--path", "--get", key]
            )
            path = value.split("\0")[0]
            if rc or not path:
                continue
            out += [(marker, t) for t in link_targets(os.path.join(tree, path))]
        # Git LFS reads a relative lfs.storage against the common git directory.
        rc, value = run(
            [
                "git",
                "--git-dir",
                admin,
                "config",
                "--null",
                "--path",
                "--get",
                "lfs.storage",
            ]
        )
        store = value.split("\0")[0]
        if not rc and store:
            out += [(marker, t) for t in link_targets(os.path.join(git_dir, store))]
    return out


def git_dir_references(git_dir: str) -> List[Tuple[str, str]]:
    """Everything a git directory depends on outside itself: borrowed objects, a configured
    LFS store, and storage symlinks inside it (.git/lfs -> elsewhere), which the walk never
    reaches because it does not descend into git directories."""
    out = (
        borrowed_objects(git_dir)
        + lfs_store_reference(git_dir)
        + work_tree_reference(git_dir)
    )
    for parent in GIT_DIR_LINK_PARENTS:
        base = os.path.join(git_dir, parent) if parent else git_dir
        if os.path.islink(base) and parent:
            continue  # already recorded from its own parent
        try:
            names = os.listdir(base)
        except OSError:
            continue
        for name in names:
            p = os.path.join(base, name)
            if os.path.islink(p):
                out.extend((p, target) for target in link_targets(p))
    out += registered_worktree_settings(git_dir)
    # Submodule repositories kept in modules/ (initialised or not; names may contain
    # slashes) have their own alternates, LFS store and nested modules.
    modules = os.path.join(git_dir, "modules")
    if os.path.isdir(modules) and not os.path.islink(modules):
        for d, dirs, files in os.walk(modules):
            if "HEAD" in files and "objects" in dirs:
                out += git_dir_references(d)
                # Its fetch and push targets: run in the module's git directory, with
                # relative URLs read from its working tree (core.worktree) when it has one.
                cfg = os.path.join(d, "config")
                configured_tree = _config_dir(cfg, "core.worktree")
                out += hooks_references(d, cfg, base=configured_tree)
                out += attributes_file_references(d, cfg, base=configured_tree)
                remotes = _effective_local_remotes(
                    d, resolve=False, base=_remote_base(cfg) or d
                )
                out += [
                    (cfg, target)
                    for paths in (remotes or {}).values()
                    for path in paths
                    for target in link_targets(path)
                ]
                dirs[:] = []
    return out


def lfs_store_reference(git_dir: str) -> List[Tuple[str, str]]:
    """Effective LFS storage and every Git config file the repository loads: an included
    file inside another folder (remote, filter or LFS settings) is a dependency on that
    folder whether or not lfs.storage is set."""
    cfg = os.path.join(git_dir, "config")
    # Passing --git-dir (rather than --file) lets Git evaluate conditional include
    # matching against the consumer. NUL records keep spaces/newlines in real paths.
    rc, out = run(
        [
            "git",
            "--git-dir",
            git_dir,
            "config",
            "--includes",
            "--null",
            "--show-origin",
            "--list",
        ],
        cwd=git_dir,
    )
    if rc:
        return []
    fields = out.split("\0")
    store = ""
    files = set()
    for origin, record in zip(fields[::2], fields[1::2]):
        key, _, value = record.partition("\n")
        if key == "lfs.storage":
            store = value
        if origin.startswith("file:"):
            files.add(os.path.join(git_dir, origin[len("file:") :]))
    if store:
        files.add(os.path.join(git_dir, os.path.expanduser(store)))
    # Attribute every dependency to the consumer even if the contributing include file
    # itself sits inside the selected supplier. Included files that only contain another
    # active include appear as origins too, so a bridge config cannot be removed silently.
    return [(cfg, target) for name in sorted(files) for target in link_targets(name)]


def borrowed_objects(git_dir: str) -> List[Tuple[str, str]]:
    """(alternates file, resolved object directory) for each entry of git_dir's alternates."""
    alt = os.path.join(git_dir, "objects", "info", "alternates")
    try:
        with open(alt, encoding="utf-8", errors="surrogateescape") as f:
            lines = [_alternate_entry(x) for x in f.read().splitlines()]
    except OSError:
        return []
    base = os.path.join(git_dir, "objects")
    return [
        (alt, target)
        for x in lines
        if x
        for target in link_targets(os.path.join(base, x))
    ]


def references_into(src: str, links: Iterable[Tuple[str, str]]) -> List[str]:
    """Symlinks outside src whose target is src or something inside it."""
    real = os.path.realpath(src)
    inside = lambda p: p == real or p.startswith(real + os.sep)  # noqa: E731
    return sorted(
        {
            link
            for link, target in links
            if inside(target) and not inside(os.path.realpath(os.path.dirname(link)))
        }
    )


DEST_SUFFIXES = (
    "",
    ".tar",
    ".work",
    ".data-logistics-receipt.json",
    ".unpushed.bundle",
)


def unique_name(dirs: Iterable[str], name: str) -> str:
    """name, or name-2, name-3 ... so that nothing this tool writes for it already exists in
    any destination: an earlier offload of a same-named folder is never overwritten."""
    dirs = list(dirs)
    n, cand = 1, name
    while any(
        os.path.lexists(os.path.join(d, cand + s)) for d in dirs for s in DEST_SUFFIXES
    ):
        n += 1
        cand = f"{name}-{n}"
    return cand


STASH_REF = "refs/data-logistics-stash/"


def pack_is_whole(src: str, bundle: str) -> bool:
    """Read every object in a bundle's pack with git index-pack, which checks each object's
    hash and the pack's trailing checksum. The pack is thin (deltas against the source's
    commits), so the scratch repository borrows the source's objects to resolve those
    bases; index-pack still reads the whole pack, so a truncated or damaged one fails.
    """
    import tempfile

    _, objects = run(
        ["git", "rev-parse", "--path-format=absolute", "--git-path", "objects"], cwd=src
    )
    # Unbuffered, so the file position handed to index-pack is exactly the end of the header.
    with open(bundle, "rb", buffering=0) as f:
        while True:
            line = f.readline()
            if not line:
                return False
            if line == b"\n":
                break
        with tempfile.TemporaryDirectory(prefix="data-logistics-bundle-") as scratch:
            run(["git", "init", "-q", "--bare", scratch])
            with open(os.path.join(scratch, "objects/info/alternates"), "w") as alt:
                alt.write(objects.strip() + "\n")
            try:
                p = subprocess.run(
                    ["git", "index-pack", "--stdin", "--fix-thin"],
                    cwd=scratch,
                    stdin=f,
                    capture_output=True,
                    timeout=1800,
                )
            except (OSError, subprocess.TimeoutExpired):
                return False
    return p.returncode == 0


def bundle_unpushed(src: str, refs: List[str], path: str) -> Tuple[int, str]:
    """Verify the bundle in private staging, then publish into an owner-only file."""
    import tempfile

    parent = os.path.dirname(os.path.abspath(path))
    try:
        os.makedirs(parent, exist_ok=True)
        with tempfile.TemporaryDirectory(
            prefix=".private-bundle-", dir=parent
        ) as scratch:
            staged = os.path.join(scratch, "objects.bundle")
            count, problem = _create_verified_bundle(src, refs, staged)
            if problem or not count:
                return count, problem
            with open(staged, "rb") as inp:
                fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                with os.fdopen(fd, "wb") as out:
                    if stat.S_IMODE(os.fstat(out.fileno()).st_mode) & 0o077:
                        return (
                            count,
                            "destination cannot enforce private bundle permissions",
                        )
                    shutil.copyfileobj(inp, out)
            if not pack_is_whole(src, path):
                return count, "published bundle's pack could not be read back"
            return count, ""
    except OSError as e:
        return 0, f"could not publish a private bundle: {e}"


def _create_verified_bundle(src: str, refs: List[str], path: str) -> Tuple[int, str]:
    """Write commits on no remote to a bundle and prove it restores. Returns (count, problem).

    A bundle's tips must be refs, so stash commits (passed as ids) get temporary refs for
    the bundle. `git bundle verify` only checks that prerequisites exist, not the packed
    objects, so the pack itself is then read in full by pack_is_whole().
    """
    _, n = run(["git", "rev-list", "--count", *refs], cwd=src)
    count = int(n.strip() or 0)
    if not count:
        return 0, ""
    cut = refs.index("--not")
    shas = [
        r
        for r in refs[:cut]
        if len(r) == 40 and all(c in "0123456789abcdef" for c in r)
    ]
    tips = [r for r in refs[:cut] if r not in shas]
    created: List[Tuple[str, str]] = []
    if shas:
        # The bundle's stash refs keep fixed names for the documented restore, so refuse
        # rather than overwrite (and then delete) a ref the checkout already holds there.
        rc, held = run(
            ["git", "for-each-ref", "--format=%(refname)", STASH_REF], cwd=src
        )
        if rc or held.strip():
            return count, (
                f"the checkout already has refs under {STASH_REF}, which saving stash "
                "entries would overwrite - rename them first"
            )
    try:
        for i, sha in enumerate(shas):
            ref = f"{STASH_REF}{i}"
            # An empty old value creates the ref only if it does not exist yet.
            if run(["git", "update-ref", ref, sha, ""], cwd=src)[0]:
                return count, f"could not create the temporary ref {ref}"
            created.append((ref, sha))
        if shas:
            tips.append(f"--glob={STASH_REF}*")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        rc, _ = run(
            ["git", "bundle", "create", path, *tips, *refs[cut:]], cwd=src, timeout=600
        )
    finally:
        for ref, sha in created:  # only refs this call made, and only if unchanged
            run(["git", "update-ref", "-d", ref, sha], cwd=src)
        if created:  # git leaves the emptied ref directory behind
            _, d = run(
                ["git", "rev-parse", "--path-format=absolute", "--git-path", STASH_REF],
                cwd=src,
            )
            try:
                os.rmdir(d.strip())
            except OSError:
                pass
    if rc or run(["git", "bundle", "verify", path], cwd=src, timeout=600)[0]:
        return count, "git bundle of unpushed commits failed to create or verify"
    if not pack_is_whole(src, path):
        return count, "the bundle's pack is damaged (git index-pack could not read it)"
    return count, ""


@dataclass
class Step:
    path: str
    dest: str  # one of DESTS
    git: Optional[dict] = None
    size: int = 0


def dest_dirs(dest: str, lidar: str, nas: str) -> List[str]:
    return {
        "lidar": [lidar],
        "nas": [nas],
        "both": [lidar, nas],
        "save": [lidar],
        "delete": [],
    }[dest]


def release_destination(lock: str, log: Callable[[str], None]) -> None:
    try:
        os.rmdir(lock)
    except OSError as e:
        log(f"  could not release destination lock {lock}: {e}")


def linked_index_blocker(src: str) -> str:
    rc, _ = run(
        [
            "git",
            "diff-index",
            "--cached",
            "--quiet",
            "--ignore-submodules=none",
            "HEAD",
            "--",
        ],
        cwd=src,
    )
    if rc not in (0, 1):
        return "cannot read the linked worktree index"
    if rc == 1:
        return (
            "linked worktree has staged changes that a full copy cannot preserve; "
            "use w to save the index or commit them first"
        )
    return ""


def apply_step(
    step: Step,
    lidar: str,
    nas: str,
    dry_run: bool = False,
    log: Callable[[str], None] = print,
    snapshot: Optional[Callable[[], List[Tuple[str, str]]]] = None,
    pack_nas: bool = True,
    links: Optional[List[Tuple[str, str]]] = None,
    relink: Optional[Callable[[], List[Tuple[str, str]]]] = None,
) -> Tuple[bool, str]:
    """Copy, verify, re-check and remove one folder. Returns (removed, reason)."""
    with ExitStack() as reservations:
        return _apply_step(
            step,
            lidar,
            nas,
            dry_run,
            log,
            snapshot,
            pack_nas,
            links,
            reservations,
            relink,
        )


def _apply_step(
    step: Step,
    lidar: str,
    nas: str,
    dry_run: bool,
    log: Callable[[str], None],
    snapshot: Optional[Callable[[], List[Tuple[str, str]]]],
    pack_nas: bool,
    links: Optional[List[Tuple[str, str]]],
    reservations: ExitStack,
    relink: Optional[Callable[[], List[Tuple[str, str]]]] = None,
) -> Tuple[bool, str]:
    """Apply a step with destination locks held through removal.

    links is a link_index() of the reference roots; a symlink there into the folder keeps it.

    Git state is read again here rather than trusted from the plan: a checkout can gain
    uncommitted files or commits between the scan and the move."""
    # lsof reports canonical absolute paths: match against the same form, or a relative
    # --root or a symlinked root (/tmp -> /private/tmp) would never match an open file.
    src = os.path.realpath(step.path)
    if not os.path.isdir(src):
        return False, "already gone"

    def in_use() -> str:
        try:
            users = users_of(src, (snapshot or open_files)())
        except OpenFilesUnknown as e:
            return f"cannot tell whether it is in use: {e}"
        return ("open by " + ",".join(users[:3])) if users else ""

    def fresh_git() -> Tuple[Optional[GitInfo], str]:
        # The scan's cached PR states may be stale by now; authorise against GitHub's.
        g = git_info(src, fresh_pr_states)
        if step.git and not g:
            return (
                None,
                "was a git checkout when scanned, but its git state cannot be read",
            )
        return g, ""

    busy = in_use()
    if busy:
        return False, busy
    refs = references_into(src, links or [])
    if refs:
        more = f" and {len(refs) - 1} more" if len(refs) > 1 else ""
        return (
            False,
            f"referenced by {refs[0]}{more} (a symlink or a borrowing repository's "
            "alternates) - update the reference first",
        )
    git, why = fresh_git()
    if why:
        return False, why
    if git and (step.dest in ("save", "delete") or git.worktree):
        # What counts as pushed is read from remote-tracking refs: they must be current.
        stale = stale_remote_refs(src, git.worktree)
        if stale:
            return False, stale
    if git and git.error and (step.dest == "save" or git.worktree):
        # save and a worktree's bundle depend on knowing which commits are unpushed.
        return False, f"git state unknown ({git.error}), so its history cannot be saved"
    if git and git.linked:
        # Moving or deleting the repository strands those worktrees and any commit only
        # they reference; remove or relocate them first.
        return False, f"other worktrees depend on its .git, e.g. {git.linked[0]}"
    nested = nested_checkouts(src)
    stranded = [why for _, why in nested if why]
    if stranded:
        return False, (
            f"a nested checkout depends on git data outside it: {stranded[0]} - move or "
            "remove that checkout first"
        )
    if step.dest == "save" and git and git.hidden:
        return False, (
            f"{git.hidden} tracked file(s) are marked assume-unchanged or skip-worktree, so "
            "git status cannot show their edits - use l to copy the whole checkout"
        )
    if step.dest == "save" and git and git.submodules:
        return False, (
            f"{git.submodules} submodule(s): their commits live in this checkout's git "
            "directory, which save does not keep - use l to copy the whole checkout"
        )
    if step.dest == "save" and git and git.unpushed_tags:
        return False, (
            f"{git.unpushed_tags} annotated tag(s) or other ref(s) to a non-commit object on no remote, which the bundle of "
            "commits does not keep - push them or use l"
        )
    if step.dest == "save" and git and git.lfs_objects:
        # Any local LFS object may be the only copy: commits and staged changes can point at
        # payloads the remote never received, and save keeps only pointers.
        return False, (
            "holds Git LFS content the remote may lack; save keeps only pointers - use l "
            "to copy the whole checkout"
        )
    if git and git.operation and (step.dest == "save" or git.worktree):
        # Its state (an autostash commit, the branch being rebased) is in the checkout's own
        # git directory: neither saved nor, for a linked worktree, copied.
        return False, (
            f"a {git.operation} is in progress - finish or abort it"
            + ("" if git.worktree else ", or use l to copy the whole checkout")
        )
    dirs = dest_dirs(step.dest, lidar, nas)
    for base in dirs:
        mount = "/".join(base.split("/")[:3])
        if base.startswith("/Volumes/") and not os.path.ismount(mount):
            return False, f"{mount} is not mounted"
    if step.dest == "save" and not git:
        return False, "not a git checkout - move it instead"
    if step.dest == "delete":
        ok, why = can_delete(Candidate(src, git=git))
        if not ok:
            return False, why
    if step.dest in ("save", "delete") and nested:
        # save keeps only the top checkout's changes and delete keeps nothing: a nested
        # repository's own commits, ignored or not, would go with it.
        return False, (
            f"contains another git checkout, {nested[0][0]} - use l to copy everything"
        )
    if git and step.dest in ("save", "delete"):
        attr = tracked_attrs(src) or hidden_mode_changes(src)
        if attr:
            return False, attr
    if git and git.worktree and step.dest in ("lidar", "nas", "both"):
        reason = linked_index_blocker(src)
        if reason:
            return False, reason
    if not dry_run:
        # mkdir is atomic across cooperating processes and hosts sharing the same
        # destination. Hold every destination's lock through verification and removal.
        # Sort canonical roots so overlapping multi-volume moves acquire in the same order.
        for base in sorted({os.path.realpath(d) for d in dirs}):
            os.makedirs(base, exist_ok=True)
            lock = os.path.join(base, ".data-logistics-offload.lock")
            try:
                os.mkdir(lock)
            except FileExistsError:
                return (
                    False,
                    f"destination is locked: {lock} - retry after the other move",
                )
            reservations.callback(release_destination, lock, log)
    name = unique_name(dirs, Path(src).name)
    targets = [os.path.join(d, name) for d in dirs]
    packed = (
        pack_nas
        and step.dest in ("nas", "both")
        and walk_stats(src)[1] >= PACK_MIN_FILES
    )
    if dry_run:
        verb = {"delete": "delete", "save": "save changed files to"}.get(
            step.dest, "copy to"
        )
        where = ", ".join(
            t + (".tar" if packed and t.startswith(nas) else "") for t in targets
        )
        return False, f"dry run - would {verb} {where}".rstrip()
    start = time.time() - 1
    receipt = {
        "source": src,
        "dest": step.dest,
        "targets": targets,
        "started": dt.datetime.now().isoformat(timespec="seconds"),
    }
    if git:
        head = run(["git", "rev-parse", "HEAD"], cwd=src)[1].strip()
        receipt.update(branch=git.branch, head=head)
    history = history_state(src, git.worktree) if git else None
    if step.dest == "save":
        ok, why, info = save_work(src, asdict(git), targets[0] + ".work", log)
        if not ok:
            return False, why
        saved_files = info["files"]
        receipt.update(saved=targets[0] + ".work", files=len(saved_files))
        receipt["unpushed_commits"] = info["unpushed_commits"]
        targets = []
    if targets:
        log(f"  hashing {src}")
        try:
            src_man = manifest(src)
        except UnsupportedFile as e:
            return False, str(e)
        receipt["files"] = len(src_man)
        inner = inner_worktrees(src)
        submodule_url = source_submodule_url(src)
        if submodule_url:
            return False, submodule_url
        alternate = external_relative_alternate(src)
        if alternate:
            return (
                False,
                f"{alternate} has an outside relative alternate; keep the source",
            )
        alternates = inner_alternates(src)
        abs_links = inner_absolute_links(src)
        lfs_stores = inner_lfs_storage(src)
        work_trees = inner_core_worktree(src)
        includes = inner_includes(src)
        remotes = inner_remote_urls(src)
        remote_snapshot, problem = local_remote_snapshot(src)
        if problem:
            return False, problem
        include_snapshot, conditional, problem = config_include_snapshot(src)
        if problem:
            return False, problem
        hooks, problem = configured_hooks(src)
        if problem:
            return False, problem
        attrs, problem = configured_attributes_files(src)
        if problem:
            return False, problem
        for t in targets:
            if packed and t.startswith(nas):
                if attrs:
                    return False, (
                        f"configured Git {sorted(attrs)[0][1]} cannot be verified in a "
                        "tar - use l, or --no-pack"
                    )
                if remote_snapshot:
                    return False, (
                        "local Git remotes cannot be verified in a tar - use l, or --no-pack"
                    )
                if hooks:
                    return False, (
                        "configured Git core.hooksPath cannot be verified in a tar "
                        "- use l, or --no-pack"
                    )
                if conditional:
                    return False, (
                        f"{conditional} has conditional Git includes a tar cannot verify "
                        "- use l, or --no-pack"
                    )
                if (
                    inner
                    or alternates
                    or abs_links
                    or lfs_stores
                    or work_trees
                    or includes
                    or remotes
                ):
                    what = (
                        (inner and inner[0][0])
                        or (includes and includes[0][0])
                        or (remotes and remotes[0][0])
                        or (alternates or abs_links or lfs_stores or work_trees)[0]
                    )
                    return False, (
                        f"{what} records absolute paths a tar cannot repair - use l, or "
                        "--no-pack"
                    )
                if any(XATTR_KEY in k for k in src_man):
                    attr = next(k for k in src_man if XATTR_KEY in k)
                    attr = attr.replace(XATTR_KEY, " extended attribute ")
                    return False, (
                        f"{attr}: a tar would drop it - use l, or --no-pack to copy file by file"
                    )
                log(f"  packing to {t}.tar")
                os.makedirs(os.path.dirname(t), exist_ok=True)
                pack(src, t + ".tar", name)
                log(f"  verifying {t}.tar")
                try:
                    probs = compare(src_man, tar_manifest(t + ".tar", name))
                except Exception as e:  # tarfile.TarError or a read error on the share
                    probs = [f"unreadable: {e}"]
                if probs:
                    return False, f"{t}.tar: {len(probs)} problems, e.g. {probs[0]}"
                continue
            log(f"  copying to {t}")
            rc, err = copy_tree(src, t)
            if rc:
                return False, f"copy to {t} failed ({rc}): {err[:200]}"
            log(f"  verifying {t}")
            probs = compare(src_man, manifest(t))
            if probs:
                return False, f"{t}: {len(probs)} problems, e.g. {probs[0]}"
            if inner:
                problem = repair_worktrees(t, inner)
                if problem:
                    return False, problem
                receipt["repaired_worktrees"] = [w for w, _ in inner]
            if alternates:
                problem = repair_alternates(src, t, alternates)
                if problem:
                    return False, problem
                receipt["repaired_alternates"] = alternates
            if abs_links:
                problem = repair_links(src, t, abs_links)
                if problem:
                    return False, problem
                receipt["repaired_links"] = abs_links
            if includes:
                # Before the settings below, whose effective values read the includes.
                problem = repair_includes(src, t, includes)
                if problem:
                    return False, problem
                receipt["repaired_includes"] = [r for r, _, _ in includes]
            if work_trees:
                problem = repair_core_worktree(src, t, work_trees)
                if problem:
                    return False, problem
                receipt["repaired_core_worktree"] = work_trees
            if lfs_stores:
                problem = repair_lfs_storage(src, t, lfs_stores)
                if problem:
                    return False, problem
                receipt["repaired_lfs_storage"] = lfs_stores
            if inner:
                problem = repair_linked_lfs_storage(src, t, inner)
                if problem:
                    return False, problem
            problem = (
                check_included_config(src, t, include_snapshot)
                or check_hooks_paths(src, t, hooks)
                or check_attributes_files(src, t, attrs)
            )
            if problem:
                return False, problem
            if remotes:
                # After the configuration comparison, which expects unchanged values.
                problem = repair_remote_urls(src, t, remotes)
                if problem:
                    return False, problem
                receipt["repaired_remote_urls"] = [r[0] for r in remotes]
            problem = check_local_remotes(src, t, remote_snapshot)
            if problem:
                return False, problem
            # Repairs rewrite files (git config, alternates, links) after the copy
            # was verified; put back any extended attribute a rewrite dropped.
            problem = restore_xattrs(src, t, src_man)
            if problem:
                return False, problem
        if git and git.worktree:
            # A linked worktree's copy holds only a .git pointer file: its commits live in
            # the main repository. Bundle any commit on no remote, which a detached HEAD's
            # would otherwise lose once the worktree is removed.
            for t in targets:
                n, problem = bundle_unpushed(
                    src, unpushed_refs(True), t + ".unpushed.bundle"
                )
                if problem:
                    return False, problem
                receipt["unpushed_commits"] = n
        for t in targets:
            with open(t + ".data-logistics-receipt.json", "w") as f:
                json.dump(dict(receipt, manifest=src_man), f, indent=1)
    moved = changed_since(src, start) if step.dest != "delete" else []
    if moved:
        return False, f"{len(moved)} entries changed during the copy, e.g. {moved[0]}"
    # mtimes miss a file renamed in with its old timestamp: compare the whole source with
    # what was verified, both ways, before removing it.
    # A commit made during the save or copy lives in .git (for a linked worktree, outside
    # the folder entirely), which the file checks below cannot see.
    if history is not None:
        now_history = history_state(src, git.worktree)
        if UNKNOWN in history + now_history:
            return False, "could not read the git history or changes to compare"
        if now_history != history:
            return (
                False,
                "HEAD, unpushed commits, staged or unstaged changes changed during the copy",
            )
    if step.dest == "save":
        try:
            now_files = work_manifest(src, work_paths(src))[0]
        except WorkNotSaveable as e:
            return False, f"{e} after the save"
        if now_files != saved_files:
            diff = sorted(set(now_files.items()) ^ set(saved_files.items()))
            return False, f"changed files differ from what was saved, e.g. {diff[0][0]}"
    elif step.dest != "delete":
        log("  re-reading the source")
        try:
            final = manifest(src)
        except UnsupportedFile as e:
            return False, f"{e} after the copy"
        if final != src_man:
            extra = compare(final, src_man) or compare(src_man, final)
            return False, f"source changed during the copy: {extra[0]}"
    busy = in_use()
    if busy:
        return False, busy
    if step.dest == "delete":  # last look, immediately before removal
        git, why = fresh_git()
        ok, why = can_delete(Candidate(src, git=git)) if not why else (False, why)
        if not ok:
            return False, why
    if git and git.worktree and step.dest in ("lidar", "nas", "both"):
        reason = linked_index_blocker(src)
        if reason:
            return False, reason
    if relink:
        # A link made into the folder while it was copying (copies can take hours).
        refs = references_into(src, relink())
        if refs:
            return False, f"referenced by {refs[0]}, made during the copy"
    if step.dest in ("save", "delete"):
        # Git status intentionally ignores scratch directories. Recheck them after the
        # copy and activity snapshots rather than dropping new, unsaved Git objects.
        late_nested = nested_checkouts(src)
        if late_nested:
            return False, (
                f"contains another git checkout, {late_nested[0][0]} "
                "- use l to copy everything"
            )
        attr = (tracked_attrs(src) or hidden_mode_changes(src)) if git else ""
        if attr:
            return False, attr
    if git and (step.dest in ("save", "delete") or git.worktree):
        # A cached tracking tip can be displaced while the archive is being verified.
        stale = stale_remote_refs(src, git.worktree)
        if stale:
            return False, stale
    if git and (git.worktree or step.dest in ("save", "delete")):
        retained = checkout_retained_modules(src)
        if retained:
            return (
                False,
                "checkout has retained submodule history or unreadable modules",
            )
    if git and git.worktree:
        private_refs = linked_private_refs_problem(src) or linked_admin_lfs_problem(src)
        if private_refs:
            return False, private_refs
    if git and not git.worktree:
        linked = external_worktrees(src)
        if linked:
            return False, f"other worktrees depend on its .git, e.g. {linked[0]}"
    if step.dest not in ("save", "delete"):
        stranded = [reason for _, reason in nested_checkouts(src) if reason]
        if stranded:
            return False, stranded[0]
    try:
        remove(src, asdict(git) if git else None)
    except WorktreeRemovalRefused as e:
        return False, str(e)
    receipt["removed"] = dt.datetime.now().isoformat(timespec="seconds")
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    with open(STATE_DIR / "receipts.jsonl", "a") as f:
        f.write(json.dumps(receipt) + "\n")
    return True, "removed"


def apply_plan(
    steps: List[Step],
    lidar: str,
    nas: str,
    dry_run: bool = False,
    log=print,
    snapshot=None,
    pack_nas: bool = True,
    ref_roots: Optional[List[str]] = None,
) -> List[Tuple[Step, bool, str]]:
    def free() -> str:
        return human(shutil.disk_usage("/").free)

    log(f"internal free before: {free()}" + ("   (dry run)" if dry_run else ""))
    roots = default_ref_roots(DEFAULT_ROOTS) if ref_roots is None else ref_roots
    log("checking for symlinks that point into the selected folders")
    links = link_index(roots, log)
    results = []
    for s in steps:
        log(f"{s.dest:6} {human(s.size):>7}  {s.path}")
        try:
            ok, why = apply_step(
                s,
                lidar,
                nas,
                dry_run,
                log,
                snapshot,
                pack_nas,
                links,
                relink=lambda: link_index(roots),
            )
        except Exception as e:  # keep going; the folder stays where it was
            ok, why = False, f"error: {e}"
        log(f"  -> {'REMOVED' if ok else 'KEPT'}: {why}")
        results.append((s, ok, why))
    log(f"internal free after:  {free()}")
    return results


def plan_from(cands: List[Candidate], choice: Dict[str, str]) -> List[Step]:
    by = {c.path: c for c in cands}
    return [
        Step(p, d, asdict(by[p].git) if by[p].git else None, by[p].size)
        for p, d in choice.items()
        if d in DESTS
    ]


# --------------------------------------------------------------------------- picker


class Picker:
    """Selection state for the curses list, kept apart from curses so it can be tested."""

    def __init__(self, cands: List[Candidate], recent_hours: float = 24):
        self.cands = cands
        self.recent_hours = recent_hours
        self.choice: Dict[str, str] = {}
        self.pos = 0
        self.hide_active = False
        self.message = ""

    def rows(self) -> List[Candidate]:
        if not self.hide_active:
            return self.cands
        return [c for c in self.cands if not blockers(c, self.recent_hours)]

    def current(self) -> Optional[Candidate]:
        r = self.rows()
        return r[min(self.pos, len(r) - 1)] if r else None

    def move(self, delta: int) -> None:
        self.pos = max(0, min(len(self.rows()) - 1, self.pos + delta))

    def set(self, dest: str) -> None:
        c = self.current()
        if not c:
            return
        if self.choice.get(c.path) == dest:
            del self.choice[c.path]
            return
        if dest == "delete":
            ok, why = can_delete(c)
            if not ok:
                self.message = f"cannot delete without a copy: {why}"
                return
        if dest == "save" and not c.git:
            self.message = "save needs a git checkout - use l, n or b to move it"
            return
        self.choice[c.path] = dest
        b = blockers(c, self.recent_hours)
        self.message = ("warning: " + "; ".join(b)) if b else ""
        if dest == "nas":
            self.message = (self.message + "  " if self.message else "") + (
                "NAS is archive only - required evidence belongs on lidar"
            )

    def select_idle(self, dest: str) -> None:
        for c in self.cands:
            if not blockers(c, self.recent_hours) and (
                dest != "delete" or can_delete(c)[0]
            ):
                self.choice[c.path] = dest

    def total(self) -> int:
        by = {c.path: c.size for c in self.cands}
        return sum(by[p] for p in self.choice)


HELP = (
    "↑↓ move  l lidar  n nas  b both  w save work  x delete  space clear  "
    "I idle→lidar  h hide active  Enter review  q quit"
)
KEYS = {
    ord("l"): "lidar",
    ord("n"): "nas",
    ord("b"): "both",
    ord("w"): "save",
    ord("x"): "delete",
}


def tui(stdscr, picker: Picker) -> Optional[str]:
    """Returns 'apply', 'save' or None."""
    import curses

    curses.curs_set(0)
    curses.use_default_colors()
    for i, col in enumerate(
        (curses.COLOR_GREEN, curses.COLOR_YELLOW, curses.COLOR_RED), 1
    ):
        curses.init_pair(i, col, -1)
    reviewing = False
    while True:
        stdscr.erase()
        h, w = stdscr.getmaxyx()
        rows = picker.rows()
        if reviewing:
            stdscr.addnstr(
                0, 0, "Review - these will be copied, verified and removed:", w - 1
            )
            y = 2
            for c in picker.cands:
                if c.path in picker.choice and y < h - 4:
                    line = f"{picker.choice[c.path]:6} {human(c.size):>7}  {c.path}"
                    stdscr.addnstr(y, 0, line, w - 1)
                    y += 1
            total = human(picker.total())
            stdscr.addnstr(
                h - 3,
                0,
                f"Total {total}.  Every copy is SHA-256 verified first.",
                w - 1,
            )
            stdscr.addnstr(
                h - 2,
                0,
                "y run now   s save plan and quit   any other key: back",
                w - 1,
            )
            k = stdscr.getch()
            if k == ord("y"):
                return "apply"
            if k == ord("s"):
                return "save"
            reviewing = False
            continue
        free = human(shutil.disk_usage("/").free)
        head = (
            f"data-logistics  internal free {free}   selected {human(picker.total())}"
        )
        stdscr.addnstr(0, 0, head, w - 1, curses.A_BOLD)
        top = max(0, picker.pos - (h - 5))
        for i, c in enumerate(rows[top : top + h - 4]):
            idx = top + i
            dest = picker.choice.get(c.path, "")
            b = blockers(c, picker.recent_hours)
            color = curses.color_pair(3 if c.in_use else 2 if b else 1)
            line = (
                f"{dest or '·':6} {human(c.size):>7}  {c.name[:40]:40}  {describe(c)}"
            )
            attr = color | (curses.A_REVERSE if idx == picker.pos else 0)
            stdscr.addnstr(1 + i, 0, line, w - 1, attr)
        cur = picker.current()
        if cur:
            stdscr.addnstr(h - 3, 0, cur.path, w - 1, curses.A_DIM)
        stdscr.addnstr(h - 2, 0, picker.message, w - 1, curses.color_pair(2))
        stdscr.addnstr(h - 1, 0, HELP, w - 1, curses.A_DIM)
        k = stdscr.getch()
        picker.message = ""
        if k in (curses.KEY_UP, ord("k")):
            picker.move(-1)
        elif k in (curses.KEY_DOWN, ord("j")):
            picker.move(1)
        elif k == curses.KEY_NPAGE:
            picker.move(h - 5)
        elif k == curses.KEY_PPAGE:
            picker.move(-(h - 5))
        elif k in KEYS:
            picker.set(KEYS[k])
            picker.move(1)
        elif k == ord(" ") and cur:
            picker.choice.pop(cur.path, None)
        elif k == ord("I"):
            picker.select_idle("lidar")
        elif k == ord("h"):
            picker.hide_active = not picker.hide_active
            picker.pos = 0
        elif k in (10, 13, curses.KEY_ENTER) and picker.choice:
            reviewing = True
        elif k in (ord("q"), 27):
            return None


# --------------------------------------------------------------------------- CLI


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    ap.add_argument(
        "command", nargs="?", default="pick", choices=["pick", "scan", "apply"]
    )
    ap.add_argument("plan", nargs="?", help="plan file for apply")
    ap.add_argument(
        "--root", action="append", help="folder whose children are candidates"
    )
    ap.add_argument("--min-mb", type=int, default=100)
    ap.add_argument("--recent-hours", type=float, default=24)
    ap.add_argument(
        "--lidar-dest", default=os.environ.get("DATA_LOGISTICS_LIDAR") or DEFAULT_LIDAR
    )
    ap.add_argument(
        "--nas-dest", default=os.environ.get("DATA_LOGISTICS_NAS") or DEFAULT_NAS
    )
    ap.add_argument(
        "--no-git", action="store_true", help="skip git and gh checks (faster)"
    )
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument(
        "--no-pack",
        action="store_true",
        help=f"copy file by file to the NAS even with {PACK_MIN_FILES}+ files",
    )
    a = ap.parse_args(argv)
    env_roots = os.environ.get("DATA_LOGISTICS_ROOTS", "")
    roots = a.root or [r for r in env_roots.split(":") if r] or DEFAULT_ROOTS

    if a.command == "apply":
        if not a.plan:
            ap.error("apply needs a plan file")
        with open(a.plan) as f:
            plan = json.load(f)
        steps = [Step(**s) for s in plan["steps"]]
        lidar, nas = plan.get("lidar", a.lidar_dest), plan.get("nas", a.nas_dest)
        # The roots indexed when the plan was made, plus today's: a custom --root at plan
        # time must still be searched for links into the folders.
        refs = list(
            dict.fromkeys([*plan.get("ref_roots", []), *default_ref_roots(roots)])
        )
        res = apply_plan(
            steps,
            lidar,
            nas,
            a.dry_run,
            pack_nas=not a.no_pack,
            ref_roots=refs,
        )
        return 0 if all(ok or a.dry_run for _, ok, _ in res) else 1

    def progress(p: str) -> None:
        sys.stderr.write(f"\r\033[Kscanning {p[-80:]}")
        sys.stderr.flush()

    cands = scan(roots, a.min_mb << 20, not a.no_git, True, progress)
    sys.stderr.write("\r\033[K")
    if a.command == "scan":
        if a.json:
            print(json.dumps([asdict(c) for c in cands], indent=1))
        else:
            for c in cands:
                b = blockers(c, a.recent_hours)
                flag = "ACTIVE" if b else "idle"
                print(f"{human(c.size):>7}  {flag:6}  {c.path}  ({describe(c)})")
        return 0

    import curses

    picker = Picker(cands, a.recent_hours)
    action = curses.wrapper(tui, picker)
    if not action:
        return 0
    steps = plan_from(cands, picker.choice)
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    plan_path = STATE_DIR / f"plan-{dt.datetime.now():%Y%m%d-%H%M%S}.json"
    with open(plan_path, "w") as f:
        json.dump(
            {
                "lidar": a.lidar_dest,
                "nas": a.nas_dest,
                "ref_roots": default_ref_roots(roots),
                "steps": [asdict(s) for s in steps],
            },
            f,
            indent=1,
        )
    print(f"plan saved: {plan_path}")
    if action == "save":
        print(f"run it with: {sys.argv[0]} apply {plan_path}")
        return 0
    res = apply_plan(
        steps,
        a.lidar_dest,
        a.nas_dest,
        a.dry_run,
        pack_nas=not a.no_pack,
        ref_roots=default_ref_roots(roots),
    )
    return 0 if all(ok or a.dry_run for _, ok, _ in res) else 1


if __name__ == "__main__":
    sys.exit(main())
