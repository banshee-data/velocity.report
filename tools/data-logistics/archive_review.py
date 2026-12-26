#!/usr/bin/env python3
"""Read-only review of one sealed outbox against a private archive stage."""

import argparse
import calendar
import fcntl
import hashlib
import json
import os
from pathlib import Path
import plistlib
import stat
import subprocess
import sys
import time
import unicodedata

GIB = 1024**3
DAYS = {"cache": 14, "processed": 30}
FLAGS = [
    "--dry-run",
    "--itemize-changes",
    "--relative",
    "--times",
    "--from0",
    "--files-from=-",
    "--ignore-existing",
    "--partial-dir=.rsync-partial",
    "--bwlimit=8192",
]


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def identity(s):
    return s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns


def mount(root):
    """Identify the current filesystem independently of the reviewed plan."""
    require(root.is_absolute() and root.resolve(strict=True) == root, "unsafe root")
    top = next(p for p in (root, *root.parents) if p.is_mount())
    if sys.platform == "darwin":
        for line in subprocess.check_output(["/sbin/mount"], text=True).splitlines():
            if line.endswith(")") and f" on {top} (smbfs," in line:
                return line.split(" on ")[0]
        info = plistlib.loads(
            subprocess.check_output(
                ["/usr/sbin/diskutil", "info", "-plist", str(top)], timeout=30
            )
        )
        require(info["MountPoint"] == str(top), "wrong mount")
        return info["VolumeUUID"]
    fs = json.loads(
        subprocess.check_output(
            [
                "findmnt",
                "-J",
                "-T",
                str(root),
                "-o",
                "TARGET,SOURCE,FSTYPE,OPTIONS,UUID",
            ]
        )
    )["filesystems"]
    (entry,) = [item for item in fs if item["fstype"] != "autofs"]
    if entry["fstype"] in ("nfs", "nfs4"):
        require(
            {"hard", "rw"} <= set(entry["options"].split(",")),
            "expected writable hard NFS",
        )
        return entry["source"]
    require(entry["uuid"], "unidentified mount")
    return entry["uuid"]


def inventory(root):
    """Reject even unlisted content, links, partials and nested repositories."""
    require(root.is_absolute() and root.resolve(strict=True) == root, "unsafe root")
    for parent in (root, *root.parents):
        try:
            (parent / ".git").lstat()
        except FileNotFoundError:
            continue
        raise ValueError("worktree")
    device = root.stat().st_dev
    files = {}
    dirs = {}

    def visit(folder):
        require(len(folder.relative_to(root).parts) <= 32, "tree too deep")
        dirs[folder] = identity(folder.stat())
        for p in folder.iterdir():
            require(len(files) + len(dirs) < 1024, "too many entries")
            s = p.lstat()
            require(s.st_dev == device and not p.name.startswith("."), f"unsafe: {p}")
            if stat.S_ISDIR(s.st_mode):
                visit(p)
            else:
                require(stat.S_ISREG(s.st_mode) and s.st_nlink == 1, f"unsafe: {p}")
                files[str(p.relative_to(root))] = identity(s)

    visit(root)
    return files, dirs


def digest(path, expected):
    with os.fdopen(
        os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb"
    ) as f:
        require(identity(os.fstat(f.fileno())) == expected, "changed before read")
        sha = hashlib.file_digest(f, "sha256").hexdigest()
        require(identity(os.fstat(f.fileno())) == expected, "changed during read")
        return sha


def check_name_collisions(source, names, directories):
    # Directory aliases also matter when their descendant filenames differ.
    paths = [*names, *(str(p.relative_to(source)) for p in directories if p != source)]
    keys = set()
    for path in sorted(paths):
        decomposed = unicodedata.normalize("NFD", path)
        key = unicodedata.normalize("NFD", decomposed.casefold())
        require(key not in keys, f"source name collision: {path}")
        keys.add(key)


def review(plan, source, stage, now):
    require(
        source != stage and source not in stage.parents and stage not in source.parents,
        "overlap",
    )
    require(
        set(plan) == {"version", "files", "source", "stage"} and plan["version"] == 1,
        "policy",
    )

    def check_mounts():
        require(plan["source"] == [str(source), mount(source)], "source mount")
        require(plan["stage"] == [str(stage), mount(stage)], "stage mount")
        require(plan["stage"][1] != plan["source"][1], "same volume")

    check_mounts()
    rows = plan["files"]
    require(isinstance(rows, list) and 0 < len(rows) <= 256, "file count")
    src, sd = inventory(source)
    dst, dd = inventory(stage)
    names = {row["path"] for row in rows}
    require(all(isinstance(name, str) for name in names), "invalid name")
    require(len(names) == len(rows) and names == src.keys(), "source set")
    check_name_collisions(source, names, sd)
    require(dst.keys() <= names, "unexpected destination")
    require(
        all(any((source / name).is_relative_to(d) for name in names) for d in sd),
        "empty source directory",
    )
    require(
        all(source / p.relative_to(stage) in sd for p in dd), "unexpected directory"
    )
    total = sum(s[2] for s in src.values())
    require(total <= GIB, "batch exceeds 1 GiB")
    free = os.statvfs(stage)
    require(free.f_bavail * free.f_frsize >= 128 * GIB + 2 * total, "low archive space")
    for row in rows:
        name = row["path"]
        require(
            set(row) == {"path", "class", "policy", "closed_utc", "bytes", "sha256"},
            "fields",
        )
        require(row["policy"] == "archive" and row["class"] in DAYS, "protected")
        protected = {
            "raw",
            "pcaps",
            "captures",
            "labels",
            "annotations",
            "quarantine",
            "vrlog",
            "sf-street-speeds",
        }
        require(not protected.intersection(name.casefold().split("/")), "protected")
        require(
            not {".pcap", ".pcapng", ".db", ".sqlite", ".vrlog"}.intersection(
                Path(name.casefold()).suffixes
            )
            and not name.casefold().endswith(("-wal", "-shm")),
            "protected",
        )
        closed = time.strptime(row["closed_utc"], "%Y-%m-%dT%H:%M:%SZ")
        sealed = calendar.timegm(closed)
        require(
            src[name][3] <= sealed * 10**9
            and now - sealed >= DAYS[row["class"]] * 86400,
            "not settled",
        )
        require(
            type(row["bytes"]) is int
            and src[name][2] == row["bytes"]
            and digest(source / name, src[name]) == row["sha256"],
            "source mismatch",
        )
        if name in dst:
            require(
                dst[name][2] == row["bytes"]
                and digest(stage / name, dst[name]) == row["sha256"],
                "destination conflict",
            )

    changes = subprocess.run(
        ["/usr/bin/rsync", *FLAGS, f"{source}/", f"{stage}/"],
        # Apple openrsync treats # and ; at the start of a record as
        # comments even with --from0. Keep every record explicitly relative.
        input=b"".join(b"./" + os.fsencode(n) + b"\0" for n in sorted(names)),
        stdout=subprocess.PIPE,
        check=True,
    )
    check_mounts()
    require(
        inventory(source) == (src, sd) and inventory(stage) == (dst, dd),
        "changed during review",
    )
    return dict(
        version=1,
        mode="dry-run",
        source=str(source),
        stage=str(stage),
        matching=sorted(dst),
        missing=sorted(names - dst.keys()),
        bytes=total,
        itemised=os.fsdecode(changes.stdout),
        eviction=False,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path)
    parser.add_argument("source", type=Path)
    parser.add_argument("stage", type=Path)
    args = parser.parse_args()
    with args.plan.open("rb") as plan:
        fcntl.flock(plan, fcntl.LOCK_EX | fcntl.LOCK_NB)
        before = identity(os.fstat(plan.fileno()))
        data = plan.read(1024**2 + 1)
        require(len(data) <= 1024**2, "oversized plan")
        result = review(json.loads(data), args.source, args.stage, time.time())
        require(identity(args.plan.stat()) == before, "changed plan")
        result.update(
            plan_sha256=hashlib.sha256(data).hexdigest(),
            reviewed_utc=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        )
        print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except (
        OSError,
        ValueError,
        TypeError,
        KeyError,
        subprocess.SubprocessError,
    ) as exc:
        sys.exit(f"HOLD {exc}")
