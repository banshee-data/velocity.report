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
        # Model the intended internal checkout independently of the host mount layout.
        self.stack.enter_context(
            patch.object(pf, "external_checkout", return_value=False)
        )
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
            "build-mac dev-go dev-go-lidar dev-go-lidar-trace dev-go-lidar-both "
            "scene-assets scene-variants: producer\n"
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
        for goal in (
            "dev-go",
            "dev-go-lidar",
            "dev-go-lidar-trace",
            "dev-go-lidar-both",
            "scene-assets",
            "scene-variants",
        ):
            for declared_gib in (0, 12):
                with self.subTest(goal=goal, lidar_gib=declared_gib):
                    blocked = run(
                        goal,
                        "VR_STORAGE_MANAGED=1",
                        f"VR_STORAGE_LIDAR_GIB={declared_gib}",
                        "AGENT_LIDAR_GIB=12",
                    )
                    self.assertNotEqual(blocked.returncode, 0)
                    self.assertIn(
                        "cannot supervise the evidence writer", blocked.stderr
                    )
                    self.assertFalse((self.root / "started").exists())
        # A normal direct run still reaches the admission-only checks.
        self.assertIn("--lidar-gib", run("dev-go-lidar").stderr)
        self.assertIn("--lidar-gib", run("scene-variants").stderr)
        self.assertEqual(run("dev-go").returncode, 0)
        self.assertEqual(run("help").returncode, 0)

    def test_root_make_refuses_detached_writers_without_installed_profile(self):
        # Explicit make goals fail closed even for fresh checkouts. Do not
        # invoke the real development server or publisher in the test.
        makefile = Path(__file__).resolve().parents[2] / "Makefile"
        for goal in (
            "dev-go",
            "dev-go-lidar",
            "dev-go-lidar-trace",
            "dev-go-lidar-both",
            "scene-assets",
            "scene-variants",
        ):
            with self.subTest(goal=goal):
                run = subprocess.run(
                    [
                        "make",
                        "-n",
                        "-f",
                        str(makefile),
                        goal,
                        "VR_STORAGE_MANAGED=1",
                        "VR_STORAGE_LIDAR_GIB=12",
                    ],
                    cwd=self.root,
                    capture_output=True,
                    text=True,
                    env={"PATH": "/usr/bin:/bin", "HOME": str(self.root)},
                )
                self.assertNotEqual(run.returncode, 0)
                self.assertIn("cannot supervise the evidence writer", run.stderr)

    def test_dev_mac_launches_the_configured_debug_product(self):
        makefile = Path(__file__).resolve().parents[2] / "Makefile"
        cache_dir = self.root / "agent-build/native/test-key/visualiser"
        for configured, expected in (
            ([], "tools/visualiser-macos/build"),
            ([f"VISUALISER_BUILD_DIR={cache_dir}"], str(cache_dir)),
        ):
            with self.subTest(configured=configured):
                # -n prints the launch recipe without stopping or opening an
                # app; MAKE=: prevents recursion into the Xcode build.
                run = subprocess.run(
                    [
                        "make",
                        "-n",
                        "-f",
                        str(makefile),
                        "dev-mac",
                        "MAKE=:",
                        "MAC_CONFIG=Release",
                        *configured,
                    ],
                    cwd=self.root,
                    capture_output=True,
                    text=True,
                    env={"PATH": "/usr/bin:/bin", "HOME": str(self.root)},
                )
                self.assertEqual(run.returncode, 0, run.stderr)
                self.assertIn(": build-mac MAC_CONFIG=Debug", run.stdout)
                self.assertEqual(
                    run.stdout.strip().splitlines()[-1],
                    f'"{expected}/Build/Products/Debug/VelocityVisualiser.app/Contents/MacOS/VelocityVisualiser"',
                )

    def test_lock_contention_and_low_disk_never_launch(self):
        with patch.object(
            pf.watch, "supervise", return_value=0
        ) as execute, patch.object(pf.Path, "is_file", return_value=False):
            cmd = self.args + ["--", "test-tool", "a b"]
            with (self.root / "phase.lock").open("w") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                self.assertEqual(pf.main(cmd), 1)
            self.usage.return_value.free = 0
            self.assertEqual(pf.main(cmd), 1)
            execute.assert_not_called()
            self.usage.return_value.free = 52 * pf.GIB
            self.assertEqual(pf.main(cmd), 0)
            self.assertEqual(execute.call_args.args[1], ["test-tool", "a b"])

    def test_external_checkout_requires_evidence_budget_even_for_builds(self):
        with patch.object(pf, "external_checkout", return_value=True), patch.object(
            pf, "internal_worktrees", return_value=[]
        ):
            self.assertEqual(pf.main(self.args + ["--linked-gib", "1"]), 1)

    def test_linked_command_without_estimate_charges_whole_peak(self):
        with patch.object(pf.Path, "is_file", return_value=True), patch.object(
            pf, "internal_worktrees", return_value=[self.root] * 8
        ), patch.object(pf, "allocated", return_value=13 * pf.GIB), patch.object(
            pf.watch, "supervise"
        ) as run:
            self.assertEqual(pf.main(self.args + ["--", "probe"]), 1)
            run.assert_not_called()


class GitHookTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.repo = self.root / "primary"
        self.repo.mkdir()
        version = self.git("--version").stdout.split()[2].split(".")
        if tuple(map(int, version[:2])) < (2, 49):
            self.skipTest(
                "Worktree HEAD interlock requires the tested Git 2.49+ files backend"
            )
        self.git("init", "-q")
        common = self.repo / ".git"
        self.git("config", "core.hooksPath", str(common / "hooks"))
        files = Path(__file__).resolve().parent
        hook = common / "hooks/reference-transaction"
        hook.write_bytes((files / hook.name).read_bytes())
        hook.chmod(0o700)
        target = common / "agent-storage/preflight.py"
        target.parent.mkdir()
        (target.parent / "storage_watch.py").write_bytes(
            (files / "storage_watch.py").read_bytes()
        )
        # Real Git and hook. Simulate generous capacity and a single slot,
        # independent of the developer's free space and home filesystem.
        (target.parent / "policy.py").write_bytes((files / target.name).read_bytes())
        target.write_text(
            "import sys, pathlib, argparse\n"
            "sys.path.insert(0,str(pathlib.Path(__file__).parent))\n"
            "import policy\n"
            "policy.Path.home = classmethod(lambda cls: pathlib.Path.cwd())\n"
            "policy.shutil.disk_usage = lambda path: argparse.Namespace(free=100*policy.GIB)\n"
            'sys.exit(policy.main(sys.argv[1:] + ["--internal-gib","2","--linked-gib","2","--max-linked","1"]))\n'
        )
        self.git("commit", "--allow-empty", "-qm", "first")

    def git(self, *args, check=True, cwd=None):
        return subprocess.run(
            [
                "git",
                "-c",
                "user.name=Test",
                "-c",
                "user.email=test@example.invalid",
                "-c",
                "commit.gpgsign=false",
                *args,
            ],
            cwd=cwd or self.repo,
            capture_output=True,
            text=True,
            check=check,
        )

    def test_checkout_limit_from_both_primary_and_linked_worktrees(self):
        linked = self.root / "with spaces"
        self.git("worktree", "add", "-q", "--detach", str(linked))
        for i, flags in enumerate(
            [
                ["--detach"],
                ["--lock", "--reason", "test", "--detach"],
                ["-b", "new"],
                ["--detach", "--no-checkout"],
            ]
        ):
            dest = self.root / f"extra{i}"
            blocked = self.git(
                "worktree",
                "add",
                *flags,
                str(dest),
                check=False,
                cwd=linked if i % 2 else self.repo,
            )
            self.assertNotEqual(blocked.returncode, 0, blocked)
            self.assertIn("HOLD storage budget exceeded", blocked.stderr, blocked)
            self.assertFalse((dest / ".git").exists())
        self.git("switch", "-qc", "normal", cwd=linked)
        self.git("commit", "--allow-empty", "-qm", "normal", cwd=linked)
        self.git("switch", "-q", "--detach", cwd=linked)
        self.git("worktree", "remove", str(linked))
        self.git("worktree", "add", "--detach", str(linked))


class WatchTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.state = Path(directory.name)
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(pf, "STATE", self.state))
        self.alert = self.stack.enter_context(patch.object(pf.watch, "notify"))

    def test_forecast_expires_and_history_is_bounded_by_time_device_and_count(self):
        device = self.state.stat().st_dev
        with patch.object(pf.watch.time, "time") as clock:

            def sample(t, free, dev=device):
                clock.return_value = t
                return pf.watch.sample(
                    self.state, {"internal": (dev, free * pf.GIB), "lidar": None}
                )["devices"]["internal"]

            for i in range(16):
                snap = sample(i * 30, 104 - i * 2)
            self.assertEqual(len(snap["history"]), 11)
            self.assertTrue(pf.watch.forecast_hold(self.state, "internal", self.state))
            self.assertFalse(pf.watch.forecast_hold(self.state, "lidar", self.state))
            self.assertEqual(self.alert.call_count, 2)
            clock.return_value += 91
            self.assertFalse(pf.watch.forecast_hold(self.state, "internal", self.state))
            self.assertEqual(len(sample(545, 51)["history"]), 1)
            self.assertEqual(len(sample(575, 50, device + 1)["history"]), 1)
            self.assertEqual(sample(605, 48)["level"], "hold")
            self.assertEqual(sample(635, 32)["level"], "critical")

    def test_critical_and_recovery_are_per_destination(self):
        args = pf.argparse.Namespace(
            internal_floor=48,
            internal_gib=1,
            new_worktree=False,
            linked_gib=0,
            lidar_gib=0,
            lidar_uuid="ABC",
            lidar_output=[],
            lidar_floor=128,
        )
        with patch.object(pf.shutil, "disk_usage") as usage, patch.object(
            pf, "verify_lidar"
        ) as verify, contextlib.redirect_stdout(io.StringIO()):
            usage.return_value.free = 32 * pf.GIB
            self.assertEqual(pf.pressure(args), "internal critical")
            usage.return_value.free = 63 * pf.GIB
            self.assertFalse(pf.recovered(args))
            usage.return_value.free = 64 * pf.GIB
            self.assertTrue(pf.recovered(args))
            verify.assert_not_called()
            args.lidar_gib = 1
            self.assertEqual(pf.pressure(args), "lidar critical")
            usage.return_value.free = 191 * pf.GIB
            self.assertFalse(pf.recovered(args))
            usage.return_value.free += pf.GIB
            self.assertTrue(pf.recovered(args))
            verify.side_effect = ValueError("wrong UUID")
            self.assertEqual(pf.pressure(args), "cannot verify lidar")
            self.assertFalse(pf.recovered(args))

    def test_stale_job_cannot_request_resume(self):
        pf.watch.write(self.state / "job.json", {"status": "paused", "token": "old"})
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(pf.main(["--watch", "resume"]), 1)
            (self.state / "phase.lock").touch()
            self.assertEqual(pf.main(["--watch", "resume"]), 1)
        self.assertFalse((self.state / "resume.json").exists())

    def test_live_child_is_stopped_until_checked_resume(self):
        lock = self.stack.enter_context((self.state / "phase.lock").open("w"))
        fcntl.flock(lock, fcntl.LOCK_EX)
        import os
        import sys
        import time

        marker = self.state / "progress"
        child = [
            sys.executable,
            "-c",
            "import time,sys\nwith open(sys.argv[1],'a') as f:\n for n in range(80):\n  f.write('x'); f.flush(); time.sleep(.005)\nsys.exit(7)",
            str(marker),
        ]

        def pressure():
            return "critical" if marker.exists() and marker.stat().st_size else ""

        def alert(message):
            if message.startswith(("Paused", "Storage hold")):
                time.sleep(0.03)
                before = marker.stat().st_size
                time.sleep(0.06)
                self.assertEqual(marker.stat().st_size, before)
                self.assertEqual(pf.main(["--watch", "resume"]), 0)

        self.alert.side_effect = alert
        with patch.object(pf.watch, "POLL", 0.02), contextlib.redirect_stdout(
            io.StringIO()
        ):
            calls = []

            def check():
                calls.append(1)
                return len(calls) == 2

            def probe():
                return "" if len(calls) >= 2 else pressure()

            code = pf.watch.supervise(
                self.state, child, os.environ.copy(), probe, check
            )
        self.assertEqual(code, 7)
        self.assertEqual(len(calls), 2)
        self.assertFalse((self.state / "job.json").exists())
        self.assertFalse((self.state / "resume.json").exists())


class SessionTests(unittest.TestCase):
    def test_bootstrap_owns_only_its_repository_including_legacy_branches(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            main = root / "primary"
            linked = root / "old checkout"
            unrelated = root / "other"
            common = main / ".git"
            installed = common / "agent-storage"
            installed.mkdir(parents=True)
            (common / "HEAD").touch()
            (installed / "profile.mk").write_text(
                f"include {installed}/agent-storage.mk\n"
            )
            for name in (
                "session.mk",
                "agent-storage.mk",
                "preflight.py",
                "storage_watch.py",
            ):
                (installed / name).write_bytes(
                    Path(__file__).with_name(name).read_bytes()
                )
            for path in (linked, unrelated):
                path.mkdir()
                (path / ".git").write_text(
                    "gitdir: "
                    + str(common if path == linked else root / ".git")
                    + "/worktrees/tmp\n"
                )
            for path in (main, linked, unrelated):
                (path / "Makefile").write_text(
                    "build-web help:\n\t@echo '$(vr_storage_loaded)|$(VISUALISER_BUILD_DIR)|$(GOCACHE)|$(PNPM_CONFIG_STORE_DIR)'\n"
                )

            def run(path, target):
                return subprocess.run(
                    [
                        "make",
                        "-C",
                        str(path),
                        "--no-print-directory",
                        target,
                        "AGENT_INTERNAL_GIB=1000000000",
                    ],
                    capture_output=True,
                    text=True,
                    check=False,
                    env={
                        "MAKEFILES": str(installed / "session.mk"),
                        "PATH": "/usr/bin:/bin",
                        "HOME": str(root),
                    },
                )

            for path in (main, linked):
                self.assertIn("Storage hold", run(path, "build-web").stderr)
                self.assertTrue(run(path, "help").stdout.startswith("yes|"))
            self.assertEqual(run(unrelated, "build-web").stdout.strip(), "|||")
            if pf.sys.platform == "darwin":
                a = run(main, "help").stdout.split("|")
                b = run(linked, "help").stdout.split("|")
                self.assertNotEqual(a[1], b[1])
                self.assertIn("/agent-build/native/", a[1])
                self.assertEqual(a[2:], b[2:])
                self.assertIn("/Library/pnpm/store", a[3])
