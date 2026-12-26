"""Exercise read-only rsync review with private files and simulated mounts."""

import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch, Mock

spec = importlib.util.spec_from_file_location(
    "archive_review", Path(__file__).with_name("archive_review.py")
)
ar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ar)


class Review(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.src = self.root / "ready"
        self.dst = self.root / "stage"
        self.src.mkdir()
        self.dst.mkdir()
        self.path = self.src / "sample file"
        self.path.write_bytes(b"example")
        self.now = int(time.time())
        closed = self.now - 31 * 86400
        os.utime(self.path, (closed, closed))
        self.row = dict(
            path=self.path.name,
            policy="archive",
            closed_utc=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(closed)),
            bytes=7,
            sha256=hashlib.sha256(b"example").hexdigest(),
        )
        self.row["class"] = "processed"
        self.plan = dict(
            version=1,
            source=[str(self.src), "usb"],
            stage=[str(self.dst), "nas"],
            files=[self.row],
        )
        self.volumes = self.mocker(
            ar, "mount", side_effect=lambda p: "usb" if p == self.src else "nas"
        )
        self.space = self.mocker(
            os, "statvfs", return_value=Mock(f_bavail=140, f_frsize=ar.GIB)
        )
        self.run = self.mocker(subprocess, "run", return_value=Mock(stdout=b""))

    def mocker(self, obj, name, **kwargs):
        p = patch.object(obj, name, **kwargs)
        self.addCleanup(p.stop)
        return p.start()

    def check(self):
        return ar.review(self.plan, self.src, self.dst, self.now)

    def test_allowlist_only_and_repeat(self):
        self.assertEqual(self.check()["missing"], [self.path.name])
        args, kwargs = self.run.call_args
        self.assertIn("--dry-run", args[0])
        self.assertIn("--from0", args[0])
        self.assertEqual(kwargs["input"], b"./sample file\0")
        self.assertTrue(kwargs["check"])
        (self.dst / self.path.name).write_bytes(b"example")
        result = self.check()
        self.assertEqual(result["matching"], [self.path.name])
        self.assertFalse(result["eviction"])
        self.assertEqual(result, self.check())

    def test_disconnected_or_replaced_after_scan(self):
        self.volumes.side_effect = ["usb", "nas", "usb", "wrong"]
        with self.assertRaisesRegex(ValueError, "stage mount"):
            self.check()
        self.volumes.side_effect = OSError("offline")
        with self.assertRaises(OSError):
            self.check()

    def test_partial_or_interrupted(self):
        self.run.side_effect = subprocess.CalledProcessError(23, "rsync")
        with self.assertRaises(subprocess.CalledProcessError):
            self.check()
        (self.dst / ".rsync-partial").mkdir()
        with self.assertRaisesRegex(ValueError, "unsafe"):
            self.check()

    def test_same_size_conflict(self):
        (self.dst / self.path.name).write_bytes(b"EXAMPLE")
        with self.assertRaisesRegex(ValueError, "destination conflict"):
            self.check()
        self.run.assert_not_called()

    def test_changed_during_rsync(self):
        def change(*args, **kwargs):
            self.path.write_bytes(b"EXAMPLE")

        self.run.side_effect = change
        with self.assertRaisesRegex(ValueError, "changed during review"):
            self.check()

    def test_symlink(self):
        (self.dst / self.path.name).symlink_to(self.path)
        with self.assertRaisesRegex(ValueError, "unsafe"):
            self.check()

    def test_dirty_linked_worktree(self):
        (self.root / ".git").write_text("gitdir: elsewhere")
        with self.assertRaisesRegex(ValueError, "worktree"):
            self.check()

    def test_policy_and_raw_capture(self):
        for policy in ("retain", "stage", "pinned", "in-use", "quarantine", "unknown"):
            self.row["policy"] = policy
            with self.assertRaisesRegex(ValueError, "protected"):
                self.check()
        self.row["policy"] = "archive"
        self.row["path"] = "kirk0.pcapng.gz"
        self.path.rename(self.src / self.row["path"])
        with self.assertRaisesRegex(ValueError, "protected"):
            self.check()
        self.run.assert_not_called()

    def test_age_space_hash_and_complete_set(self):
        self.space.return_value.f_bavail = 128
        with self.assertRaisesRegex(ValueError, "space"):
            self.check()
        self.space.return_value.f_bavail = 140
        self.now -= 2 * 86400
        with self.assertRaisesRegex(ValueError, "settled"):
            self.check()
        self.now += 2 * 86400
        self.row["sha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "source mismatch"):
            self.check()
        (self.src / "unexpected").touch()
        with self.assertRaisesRegex(ValueError, "source set"):
            self.check()

    def test_extra_directory_and_unlisted_file(self):
        (self.src / "empty").mkdir()
        with self.assertRaisesRegex(ValueError, "empty source"):
            self.check()

    def test_case_insensitive_source_aliases(self):
        # Describe a case-sensitive source even on a case-insensitive test host.
        lookalikes = (
            ("Run/first", "run/second"),
            ("Run", "run/second"),
            ("caf\u00e9/first", "cafe\u0301/second"),
        )
        entry = ar.identity(self.path.stat())
        for paths in lookalikes:
            with self.subTest(paths=paths):
                self.plan["files"] = [dict(self.row, path=name) for name in paths]
                src = {name: entry for name in paths}
                dirs = {self.src: entry}
                for name in paths:
                    dirs[self.src / name.rpartition("/")[0]] = entry
                with (
                    patch.object(
                        ar,
                        "inventory",
                        side_effect=lambda p: (
                            (src, dirs) if p == self.src else ({}, {p: entry})
                        ),
                    ),
                    patch.object(ar, "digest", return_value=self.row["sha256"]),
                    self.assertRaisesRegex(ValueError, "name collision"),
                ):
                    self.check()
                self.run.assert_not_called()

    def test_destination_file_and_directory_conflicts(self):
        (self.dst / self.path.name).mkdir()
        with self.assertRaisesRegex(ValueError, "unexpected directory"):
            self.check()
        (self.dst / self.path.name).rmdir()
        subdir = self.src / "nested"
        subdir.mkdir()
        self.path.rename(subdir / self.path.name)
        self.row["path"] = f"nested/{self.path.name}"
        (self.dst / subdir.name).touch()
        with self.assertRaisesRegex(ValueError, "unexpected destination"):
            self.check()
        self.run.assert_not_called()

    def test_destination_case_alias(self):
        (self.dst / self.path.name.upper()).write_bytes(self.path.read_bytes())
        with self.assertRaisesRegex(ValueError, "unexpected destination"):
            self.check()
        self.run.assert_not_called()

    def test_same_volume(self):
        self.volumes.side_effect = ["usb", "usb"]
        self.plan["stage"][1] = "usb"
        with self.assertRaisesRegex(ValueError, "same volume"):
            self.check()

    @unittest.skipUnless(Path("/usr/bin/rsync").exists(), "rsync unavailable")
    def test_comment_like_names_reach_the_preview(self):
        self.run.side_effect = REAL_RUN
        for name in ("#summary", ";summary"):
            self.path = self.path.rename(self.src / name)
            self.row["path"] = name
            self.assertIn(name, self.check()["itemised"])

    @unittest.skipUnless(Path("/usr/bin/rsync").exists(), "rsync unavailable")
    def test_installed_rsync_dry_run(self):
        self.run.side_effect = REAL_RUN
        result = self.check()
        self.assertIn(self.path.name, result["itemised"])
        self.assertEqual(list(self.dst.iterdir()), [])
        self.assertEqual(self.path.read_bytes(), b"example")


REAL_RUN = subprocess.run


class LinuxMount(unittest.TestCase):
    def test_autofs_and_nfs(self):
        export = "arrow-local:/mnt/arrow/banshee/results"
        reply = {
            "filesystems": [
                {"fstype": "autofs"},
                {"fstype": "nfs", "options": "rw,hard", "source": export},
            ]
        }
        with patch.object(ar.sys, "platform", "linux"), patch.object(
            subprocess, "check_output"
        ) as run:
            run.return_value = json.dumps(reply)
            self.assertEqual(ar.mount(Path("/")), export)
            reply["filesystems"][1]["options"] = "ro,hard"
            run.return_value = json.dumps(reply)
            with self.assertRaises(ValueError):
                ar.mount(Path("/"))


class AppleMount(unittest.TestCase):
    def test_uuid_or_share(self):
        with patch.object(ar.sys, "platform", "darwin"), patch.object(
            subprocess, "check_output"
        ) as run:
            run.side_effect = [
                "",
                ar.plistlib.dumps({"MountPoint": "/", "VolumeUUID": "ABC"}),
            ]
            self.assertEqual(ar.mount(Path("/")), "ABC")
            run.side_effect = ["//user@host/share on / (smbfs, nodev)"]
            self.assertEqual(ar.mount(Path("/")), "//user@host/share")
