"""Regression tests for the opt-in agent storage preflight."""

import contextlib
import fcntl
from functools import partial
import importlib.util
import io
from pathlib import Path
import plistlib
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "preflight", Path(__file__).with_name("preflight.py")
)
pf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pf)


class PreflightTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.args = ["--internal-gib", "4"]
        self.new = self.args + ["--new-worktree", "--linked-gib", "2"]
        self.output = self.root / "output"
        self.output.mkdir()
        self.evidence = self.args + [
            "--lidar-output",
            str(self.output),
            "--lidar-gib",
            "12",
            "--lidar-uuid",
            "abc",
        ]
        self.info = dict(
            VolumeUUID="ABC",
            MountPoint=str(self.root),
            Internal=False,
            WritableVolume=True,
        )
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.stack.close)
        self.stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
        self.stack.enter_context(contextlib.redirect_stderr(io.StringIO()))
        self.stack.enter_context(patch.object(pf, "LIDAR", self.root))
        self.stack.enter_context(patch.object(pf, "STATE", self.root))
        self.usage = self.stack.enter_context(patch.object(pf.shutil, "disk_usage"))
        self.usage.return_value.free = 52 * pf.GIB

    def test_internal_boundary_does_not_probe_lidar(self):
        with patch.object(pf, "verify_lidar") as verify:
            self.assertEqual(pf.main(self.args), 0)
            self.usage.return_value.free -= 1
            self.assertEqual(pf.main(self.args), 1)
            verify.assert_not_called()

    def test_require_explicit_peak_estimates(self):
        for args in (
            [],
            ["--internal-gib", "0"],
            self.args + ["--new-worktree"],
            self.args + ["--linked-gib", "5"],
            self.args + ["--lidar-gib", "1"],
            self.args + ["--lidar-output", "/tmp"],
            self.args + ["--"],
        ):
            with self.assertRaises(SystemExit):
                pf.main(args)

    def test_count_before_walk_and_include_projected_bytes(self):
        with patch.object(
            pf, "internal_worktrees", return_value=[self.root] * 8
        ) as trees, patch.object(pf, "allocated") as size:
            self.assertEqual(pf.main(self.new), 1)
            size.assert_not_called()
            trees.return_value = [self.root] * 7
            size.return_value = 14 * pf.GIB
            self.assertEqual(pf.main(self.new), 0)
            size.return_value += 1
            self.assertEqual(pf.main(self.new), 1)
            size.side_effect = subprocess.TimeoutExpired("du", 30)
            self.assertEqual(pf.main(self.new), 2)

    def test_real_git_inventory_handles_spaces_detached_and_stale_directories(self):
        repo = self.root / "primary"
        linked = self.root / "linked with spaces"
        git = ["git", "-C", str(repo)]
        subprocess.run(["git", "init", "-q", str(repo)], check=True)
        subprocess.run(
            git
            + [
                "-c",
                "user.name=Test",
                "-c",
                "user.email=test@example.invalid",
                "-c",
                "commit.gpgsign=false",
                "commit",
                "-q",
                "--allow-empty",
                "-m",
                "test",
            ],
            check=True,
        )
        subprocess.run(
            git + ["worktree", "add", "-q", "--detach", str(linked)], check=True
        )
        (linked / "keep").write_bytes(b"x" * 8192)
        with patch.object(
            pf.subprocess,
            "check_output",
            side_effect=partial(subprocess.check_output, cwd=repo),
        ), patch.object(pf.Path, "home", return_value=repo):
            self.assertEqual(pf.internal_worktrees(), [linked.resolve()])
            self.assertGreaterEqual(pf.allocated([linked]), 8192)
            (linked / ".git").unlink()
            self.assertEqual(pf.internal_worktrees(), [])
            self.assertTrue((linked / "keep").is_file())

    def test_lidar_requires_verified_identity_writability_and_space(self):
        self.usage.return_value.free = 140 * pf.GIB
        with patch.object(pf.Path, "is_mount", return_value=False):
            self.assertEqual(pf.main(self.evidence), 2)
        with patch.object(pf.Path, "is_mount", return_value=True), patch.object(
            pf.subprocess, "check_output"
        ) as info:
            info.return_value = plistlib.dumps(self.info)
            self.assertEqual(pf.main(self.evidence), 0)
            self.usage.return_value.free -= 1
            self.assertEqual(pf.main(self.evidence), 1)
            for mismatch in (
                dict(VolumeUUID="other"),
                dict(Internal=True),
                dict(WritableVolume=False),
                dict(MountPoint="/elsewhere"),
            ):
                info.return_value = plistlib.dumps({**self.info, **mismatch})
                self.assertEqual(pf.main(self.evidence), 2)
            info.return_value = plistlib.dumps(self.info)
            link = self.root / "escape"
            link.symlink_to(self.root.parent)
            for bad in [link, self.root / "missing"]:
                self.assertEqual(
                    pf.main(self.evidence + ["--lidar-output", str(bad)]), 2
                )
            self.assertFalse((self.root / "missing").exists())

    def test_make_profile_blocks_before_prerequisites_and_leaves_help_available(self):
        profile = Path(__file__).with_name("agent-storage.mk").resolve()
        (self.root / ".git").mkdir()
        (self.root / ".git/HEAD").touch()
        (self.root / "Makefile").write_text(
            f"include {profile}\n"
            "build-mac scene-assets: producer\n"
            "producer:\n\t@touch started\n"
            "help:\n\t@echo ok\n"
        )

        def run(*args):
            return subprocess.run(
                ["make", "-j2", *args],
                cwd=self.root,
                capture_output=True,
                text=True,
                env={"PATH": "/usr/bin:/bin", "HOME": str(self.root)},
            )

        for goal in ("build-mac", "scene-assets"):
            blocked = run(goal, "AGENT_INTERNAL_GIB=1000000000")
            self.assertNotEqual(blocked.returncode, 0)
            self.assertIn("Storage hold", blocked.stderr)
            self.assertFalse((self.root / "started").exists())
        self.assertIn(
            "storage budget exceeded",
            run("build-mac", "AGENT_INTERNAL_GIB=1000000000").stderr,
        )
        self.assertIn("--lidar-gib", run("scene-assets").stderr)
        self.assertEqual(run("help").returncode, 0)

    def test_lock_contention_and_low_disk_never_launch(self):
        with patch.object(pf.os, "execvp") as execute:
            cmd = self.args + ["--", "test-tool", "a b"]
            with (self.root / "phase.lock").open("w") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                self.assertEqual(pf.main(cmd), 1)
            self.usage.return_value.free = 0
            self.assertEqual(pf.main(cmd), 1)
            execute.assert_not_called()
            self.usage.return_value.free = 52 * pf.GIB
            self.assertEqual(pf.main(cmd), 0)
            execute.assert_called_once_with("test-tool", ["test-tool", "a b"])
