"""Tests for data_logistics.py: scanning, git judgement, the picker and verified moves.

Each test builds folders and git repositories in a temporary directory; lsof and gh are
replaced, so nothing outside the temporary directory is read or changed.
"""

import importlib.util
import json
import os
import shutil
from pathlib import Path
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location(
    "data_logistics", Path(__file__).with_name("data_logistics.py")
)
dl = importlib.util.module_from_spec(spec)
sys.modules["data_logistics"] = dl  # dataclasses look the module up
spec.loader.exec_module(dl)

NO_PRS = lambda repo: {}  # noqa: E731
NOBODY = lambda: []  # noqa: E731


def git(cwd, *args):
    subprocess.run(
        ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args],
        cwd=cwd,
        check=True,
        capture_output=True,
    )


def make_tree(root: Path, files: dict, old: bool = True) -> None:
    for rel, data in files.items():
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
    if old:
        t = time.time() - 3 * 86400
        for d, dirs, fs in os.walk(root):
            for n in dirs + fs:
                os.utime(os.path.join(d, n), (t, t), follow_symlinks=False)
        os.utime(root, (t, t))


class Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name).resolve()
        self.state = mock.patch.object(dl, "STATE_DIR", self.tmp / "state")
        self.state.start()
        # The dry-run picker indexes reference roots. Keep its walk inside
        # the fixture even on a host with many worktrees and attached drives.
        home = mock.patch.object(dl, "HOME", self.tmp)
        home.start()
        self.addCleanup(home.stop)
        # Hermetic git: no global or system config (commit signing, hooks, aliases).
        self.env = mock.patch.dict(
            os.environ,
            {
                "GIT_CONFIG_GLOBAL": os.devnull,
                "GIT_CONFIG_NOSYSTEM": "1",
                "DATA_LOGISTICS_REF_ROOTS": "",
            },
        )
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.state.stop()
        self._tmp.cleanup()

    def repo_with_remote(self, name="wt"):
        """A clone whose only commit is on its remote: clean and fully pushed."""
        bare = self.tmp / "remote.git"
        git(self.tmp, "init", "-q", "--bare", str(bare))
        work = self.tmp / "roots" / name
        work.parent.mkdir(exist_ok=True)
        git(self.tmp, "clone", "-q", str(bare), str(work))
        (work / "a.txt").write_text("a")
        git(work, "add", "a.txt")
        git(work, "commit", "-q", "-m", "a")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        return work


class ScanTests(Base):
    def test_sizes_newest_and_threshold(self):
        make_tree(
            self.tmp / "roots/big", {"x/a.bin": b"1" * 300_000, "b.bin": b"2" * 10}
        )
        make_tree(self.tmp / "roots/small", {"a": b"1"})
        os.symlink("/", self.tmp / "roots/big/link-to-root")  # never followed
        old = time.time() - 3 * 86400
        os.utime(self.tmp / "roots/big/link-to-root", (old, old), follow_symlinks=False)
        found = dl.scan([str(self.tmp / "roots")], min_bytes=200_000, with_lsof=False)
        self.assertEqual([c.name for c in found], ["big"])
        self.assertEqual(found[0].files, 3)
        self.assertLess(found[0].newest, time.time() - 86400)
        self.assertIsNone(found[0].git)

    def test_users_of_matches_folder_not_prefix(self):
        snap = [("vim", "/a/wt/file"), ("zsh", "/a/wt2/x"), ("go", "/a/wt")]
        self.assertEqual(dl.users_of("/a/wt", snap), ["go", "vim"])


class GitJudgementTests(Base):
    def test_clean_pushed_old_checkout_is_idle_and_deletable(self):
        work = self.repo_with_remote()
        make_tree(work, {}, old=True)
        c = dl.Candidate(str(work), 1, 1, time.time() - 3 * 86400)
        c.git = dl.git_info(str(work), NO_PRS)
        self.assertEqual((c.git.dirty, c.git.unpushed), (0, 0))
        self.assertEqual(dl.blockers(c, 24), [])
        self.assertEqual(dl.can_delete(c), (True, ""))

    def test_uncommitted_unpushed_and_open_pr_block(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("b")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "b")
        (work / "c.txt").write_text("c")
        # an agent's cache links inside a tracked folder are not work
        (work / "web").mkdir()
        (work / "web/package.json").write_text("{}")
        git(work, "add", "web/package.json")
        git(work, "commit", "-q", "-m", "web")
        os.symlink("/tmp", work / "web/node_modules")
        os.symlink("/tmp", work / "node_modules")
        g = dl.git_info(str(work), lambda repo: {g_branch(work): "OPEN"})
        c = dl.Candidate(str(work), 1, 1, time.time() - 3 * 86400, g)
        self.assertEqual((g.dirty, g.unpushed, g.pr), (1, 2, "OPEN"))
        self.assertEqual(dl.blockers(c, 24), ["open PR", "1 uncommitted", "2 unpushed"])
        self.assertFalse(dl.can_delete(c)[0])

    def test_recent_and_in_use_block(self):
        c = dl.Candidate("/x", 1, 1, time.time() - 60, in_use=["node"])
        b = dl.blockers(c, 24)
        self.assertTrue(b[0].startswith("open by node"))
        self.assertTrue(b[1].startswith("changed"))

    def test_subfolder_of_repo_is_not_a_checkout(self):
        work = self.repo_with_remote()
        (work / "sub").mkdir()
        self.assertIsNone(dl.git_info(str(work / "sub"), NO_PRS))


def g_branch(work):
    return subprocess.run(
        ["git", "rev-parse", "--abbrev-ref", "HEAD"],
        cwd=work,
        capture_output=True,
        text=True,
    ).stdout.strip()


class PickerTests(Base):
    def cands(self):
        old = time.time() - 3 * 86400
        clean = dl.Candidate(
            "/r/clean", 5 << 30, 1, old, dl.GitInfo(branch="b", pr="MERGED")
        )
        busy = dl.Candidate("/r/busy", 2 << 30, 1, time.time(), None)
        plain = dl.Candidate("/r/plain", 1 << 30, 1, old, None)
        return [clean, busy, plain]

    def test_choices_toggle_and_delete_needs_git(self):
        p = dl.Picker(self.cands())
        p.set("delete")
        self.assertEqual(p.choice, {"/r/clean": "delete"})
        p.set("delete")
        self.assertEqual(p.choice, {})
        p.pos = 2
        p.set("delete")
        self.assertEqual(p.choice, {})
        self.assertIn("not a git checkout", p.message)
        p.set("nas")
        self.assertIn("archive only", p.message)
        p.pos = 1
        p.set("both")
        self.assertIn("warning: changed", p.message)
        self.assertEqual(p.total(), 3 << 30)

    def test_select_idle_and_hide_active(self):
        p = dl.Picker(self.cands())
        p.select_idle("lidar")
        self.assertEqual(sorted(p.choice), ["/r/clean", "/r/plain"])
        p.hide_active = True
        self.assertEqual([c.name for c in p.rows()], ["clean", "plain"])

    def test_plan_round_trip(self):
        cands = self.cands()
        steps = dl.plan_from(cands, {"/r/clean": "both"})
        data = json.loads(json.dumps({"steps": [dl.asdict(s) for s in steps]}))
        back = [dl.Step(**s) for s in data["steps"]]
        self.assertEqual(back[0].dest, "both")
        self.assertEqual(back[0].git["pr"], "MERGED")


class MoveTests(Base):
    def setUp(self):
        super().setUp()
        self.src = self.tmp / "roots/scratch"
        make_tree(self.src, {"a/b.bin": os.urandom(5000), "c.txt": b"hello"})
        os.symlink("c.txt", self.src / "link")
        old = time.time() - 3 * 86400
        os.utime(self.src / "link", (old, old), follow_symlinks=False)
        self.lidar, self.nas = str(self.tmp / "lidar"), str(self.tmp / "nas")

    def step(self, dest="both"):
        return dl.Step(str(self.src), dest, None, 1)

    def test_both_copies_verify_then_remove(self):
        man = dl.manifest(str(self.src))
        ok, why = dl.apply_step(
            self.step(), self.lidar, self.nas, log=lambda s: None, snapshot=NOBODY
        )
        self.assertTrue(ok, why)
        self.assertFalse(self.src.exists())
        for d in (self.lidar, self.nas):
            self.assertEqual(dl.manifest(os.path.join(d, "scratch")), man)
            receipt = json.loads(
                Path(d, "scratch.data-logistics-receipt.json").read_text()
            )
            self.assertEqual(receipt["manifest"], man)
        self.assertEqual(man["link"], "link:c.txt")
        self.assertTrue((self.tmp / "state/receipts.jsonl").exists())

    def test_dry_run_changes_nothing(self):
        ok, why = dl.apply_step(
            self.step(), self.lidar, self.nas, dry_run=True, snapshot=NOBODY
        )
        self.assertFalse(ok)
        self.assertIn("would copy", why)
        self.assertTrue(self.src.exists())
        self.assertFalse(os.path.exists(self.lidar))

    def test_bad_copy_keeps_source(self):
        def corrupt(src, dst):
            rc = real(src, dst)
            Path(dst, "c.txt").write_bytes(b"HELLO")
            return rc

        real = dl.copy_tree
        with mock.patch.object(dl, "copy_tree", corrupt):
            ok, why = dl.apply_step(
                self.step("lidar"),
                self.lidar,
                self.nas,
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("differs c.txt", why)
        self.assertTrue(self.src.exists())

    def test_change_during_copy_keeps_source(self):
        def touch_then_copy(src, dst):
            Path(src, "new.txt").write_text("late")
            return real(src, dst)

        real = dl.copy_tree
        with mock.patch.object(dl, "copy_tree", touch_then_copy):
            ok, why = dl.apply_step(
                self.step("lidar"),
                self.lidar,
                self.nas,
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("changed during the copy", why)
        self.assertTrue(self.src.exists())

    def test_open_file_keeps_source(self):
        snap = lambda: [("python", str(self.src / "c.txt"))]  # noqa: E731
        ok, why = dl.apply_step(self.step(), self.lidar, self.nas, snapshot=snap)
        self.assertEqual((ok, why), (False, "open by python"))

    def test_unmounted_volume_is_refused(self):
        ok, why = dl.apply_step(
            self.step("nas"), self.lidar, "/Volumes/no-such-share/x", snapshot=NOBODY
        )
        self.assertEqual((ok, why), (False, "/Volumes/no-such-share is not mounted"))

    def test_delete_removes_linked_worktree_through_git(self):
        work = self.repo_with_remote("main-repo")
        wt = self.tmp / "roots/linked"
        git(work, "worktree", "add", "-q", "--detach", str(wt), "HEAD")
        g = dl.git_info(str(wt), NO_PRS)
        self.assertTrue(g.worktree)
        ok, why = dl.apply_step(
            dl.Step(str(wt), "delete", dl.asdict(g)), "", "", snapshot=NOBODY
        )
        self.assertTrue(ok, why)
        self.assertFalse(wt.exists())
        out = subprocess.run(
            ["git", "worktree", "list"], cwd=work, capture_output=True, text=True
        )
        self.assertNotIn("linked", out.stdout)

    def test_locked_linked_worktree_cannot_be_removed_by_filesystem_fallback(self):
        work = self.repo_with_remote("main-repo")
        wt = self.tmp / "roots/locked"
        git(work, "worktree", "add", "-q", "--detach", str(wt), "HEAD")
        git(work, "worktree", "lock", "--reason", "keep for later", str(wt))
        g = dl.git_info(str(wt), NO_PRS)
        ok, why = dl.apply_step(
            dl.Step(str(wt), "delete", dl.asdict(g)), "", "", snapshot=NOBODY
        )
        self.assertFalse(ok, why)
        self.assertIn("Git refused to remove", why)
        self.assertTrue(wt.is_dir())
        entries = subprocess.run(
            ["git", "worktree", "list", "--porcelain"],
            cwd=work,
            capture_output=True,
            text=True,
            check=True,
        ).stdout
        self.assertIn(f"worktree {wt}\n", entries)
        self.assertIn("locked keep for later", entries)

    def test_delete_refuses_a_plain_folder_the_plan_called_git(self):
        g = dl.asdict(dl.GitInfo(branch="b"))
        ok, why = dl.apply_step(
            dl.Step(str(self.src), "delete", g), "", "", snapshot=NOBODY
        )
        self.assertFalse(ok)
        self.assertIn("git state cannot be read", why)
        self.assertTrue(self.src.exists())


class ReviewRegressionTests(Base):
    """One test per finding from the first review of the tool."""

    def test_delete_rereads_git_state_instead_of_trusting_the_plan(self):
        work = self.repo_with_remote()
        step = dl.Step(str(work), "delete", dl.asdict(dl.git_info(str(work), NO_PRS)))
        (work / "late.txt").write_text("written after the plan was saved")
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(step, "", "", snapshot=NOBODY)
        self.assertEqual((ok, why), (False, "1 uncommitted changes"))
        self.assertTrue((work / "late.txt").exists())

    def test_same_named_folders_never_overwrite_each_other(self):
        nas = str(self.tmp / "nas")
        for i, root in enumerate(("a", "b")):
            src = self.tmp / root / "scratch"
            make_tree(src, {"f.txt": f"copy {i}".encode()})
            with mock.patch.object(dl, "PACK_MIN_FILES", 1):
                ok, why = dl.apply_step(
                    dl.Step(str(src), "nas"),
                    "",
                    nas,
                    log=lambda s: None,
                    snapshot=NOBODY,
                )
            self.assertTrue(ok, why)
        first = dl.tar_manifest(os.path.join(nas, "scratch.tar"), "scratch")
        second = dl.tar_manifest(os.path.join(nas, "scratch-2.tar"), "scratch-2")
        self.assertNotEqual(first, second)
        self.assertEqual(dl.unique_name([nas], "scratch"), "scratch-3")

    def test_concurrent_move_cannot_overwrite_same_named_archive(self):
        nas = str(self.tmp / "nas")
        first = self.tmp / "a" / "scratch"
        second = self.tmp / "b" / "scratch"
        make_tree(first, {"f.txt": b"first"})
        make_tree(second, {"f.txt": b"second"})
        real_pack = dl.pack
        blocked = []

        def pack_with_other_move(src, path, name):
            if src == str(first):
                blocked.append(move(second))
            return real_pack(src, path, name)

        def move(src):
            return dl.apply_step(
                dl.Step(str(src), "nas"), "", nas, log=lambda _: None, snapshot=NOBODY
            )

        with mock.patch.object(dl, "PACK_MIN_FILES", 1):
            with mock.patch.object(dl, "pack", pack_with_other_move):
                self.assertEqual(move(first), (True, "removed"))
            self.assertEqual(len(blocked), 1)
            self.assertFalse(blocked[0][0])
            self.assertIn("destination is locked", blocked[0][1])
            self.assertTrue(second.exists())
            self.assertEqual(move(second), (True, "removed"))
        with tarfile.open(Path(nas) / "scratch.tar") as archive:
            self.assertEqual(archive.extractfile("scratch/f.txt").read(), b"first")
        with tarfile.open(Path(nas) / "scratch-2.tar") as archive:
            self.assertEqual(archive.extractfile("scratch-2/f.txt").read(), b"second")

    def test_full_move_refuses_staged_only_linked_worktree_contents(self):
        work = self.repo_with_remote("main-repo")
        wt = self.tmp / "roots/linked"
        git(work, "worktree", "add", "-q", "--detach", str(wt), "HEAD")
        (wt / "a.txt").write_text("first; only in the index")
        git(wt, "add", "a.txt")
        (wt / "a.txt").write_text("second; committed baseline differs too")
        make_tree(wt, {}, old=True)
        lidar, nas = str(self.tmp / "lidar"), str(self.tmp / "nas")
        with mock.patch.object(dl, "pr_states", NO_PRS):
            for dest in ("lidar", "nas", "both"):
                with self.subTest(dest=dest):
                    ok, why = dl.apply_step(
                        dl.Step(str(wt), dest), lidar, nas, snapshot=NOBODY
                    )
                    self.assertFalse(ok)
                    self.assertIn("linked worktree has staged changes", why)
                    self.assertEqual(
                        subprocess.check_output(
                            ["git", "show", ":a.txt"], cwd=wt, text=True
                        ).strip(),
                        "first; only in the index",
                    )
        self.assertFalse(Path(lidar).exists())
        self.assertFalse(Path(nas).exists())

    def test_moving_a_detached_linked_worktree_keeps_its_commits(self):
        work = self.repo_with_remote("main-repo")
        wt = self.tmp / "roots/linked"
        git(work, "worktree", "add", "-q", "--detach", str(wt), "HEAD")
        (wt / "d.txt").write_text("only on this detached HEAD")
        git(wt, "add", "d.txt")
        git(wt, "commit", "-q", "-m", "detached")
        make_tree(wt, {}, old=True)
        lidar = str(self.tmp / "lidar")
        step = dl.Step(str(wt), "lidar", dl.asdict(dl.git_info(str(wt), NO_PRS)))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                step, lidar, "", log=lambda s: None, snapshot=NOBODY
            )
        self.assertTrue(ok, why)
        restored = self.tmp / "restored"
        git(self.tmp, "clone", "-q", str(self.tmp / "remote.git"), str(restored))
        git(
            restored,
            "fetch",
            "-q",
            os.path.join(lidar, "linked.unpushed.bundle"),
            "HEAD:saved",
        )
        git(restored, "checkout", "-q", "saved")
        self.assertEqual((restored / "d.txt").read_text(), "only on this detached HEAD")

    def test_failed_open_file_check_keeps_the_folder(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a": b"a"})

        def broken():
            raise dl.OpenFilesUnknown("lsof gave no output (exit 1)")

        ok, why = dl.apply_step(
            dl.Step(str(src), "lidar"), str(self.tmp / "l"), "", snapshot=broken
        )
        self.assertFalse(ok)
        self.assertIn("cannot tell whether it is in use", why)
        self.assertTrue(src.exists())
        with mock.patch.object(dl, "run", lambda *a, **k: (1, "")):
            with self.assertRaises(dl.OpenFilesUnknown):
                dl.open_files()

    def test_tracked_files_at_cache_paths_still_count_as_work(self):
        work = self.repo_with_remote()
        (work / ".claude").mkdir()
        (work / ".claude/launch.json").write_text("{}")
        git(work, "add", ".claude/launch.json")
        git(work, "commit", "-q", "-m", "launch")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        (work / ".claude/launch.json").write_text('{"edited": true}')
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.dirty, 1)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        self.assertEqual(dl.work_paths(str(work)), [".claude/launch.json"])
        self.assertFalse(dl.ignored_status(" M .claude/launch.json"))
        self.assertTrue(dl.ignored_status("?? .claude/launch.json"))


class PackTests(Base):
    def test_many_files_go_to_the_nas_as_one_verified_tar(self):
        src = self.tmp / "roots/many"
        make_tree(src, {f"d{i % 7}/f{i}.txt": str(i).encode() for i in range(30)})
        os.symlink("d0/f0.txt", src / "link")
        os.link(
            src / "d1/f1.txt", src / "hard"
        )  # stored in full, not as a tar hard link
        old = time.time() - 3 * 86400
        os.utime(src / "link", (old, old), follow_symlinks=False)
        man = dl.manifest(str(src))
        lidar, nas = str(self.tmp / "lidar"), str(self.tmp / "nas")
        with mock.patch.object(dl, "PACK_MIN_FILES", 10):
            ok, why = dl.apply_step(
                dl.Step(str(src), "both"),
                lidar,
                nas,
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        self.assertEqual(
            dl.manifest(os.path.join(lidar, "many")), man
        )  # lidar: plain copy
        self.assertFalse(os.path.exists(os.path.join(nas, "many")))
        self.assertEqual(dl.tar_manifest(os.path.join(nas, "many.tar"), "many"), man)
        self.assertTrue(
            os.path.exists(os.path.join(nas, "many.data-logistics-receipt.json"))
        )

    def test_few_files_or_no_pack_copy_file_by_file(self):
        src = self.tmp / "roots/few"
        make_tree(src, {"a.txt": b"a", "b/c.txt": b"c"})
        nas = str(self.tmp / "nas")
        ok, why = dl.apply_step(
            dl.Step(str(src), "nas"), "", nas, dry_run=True, snapshot=NOBODY
        )
        self.assertIn(os.path.join(nas, "few"), why)
        self.assertNotIn(".tar", why)
        with mock.patch.object(dl, "PACK_MIN_FILES", 1):
            _, why = dl.apply_step(
                dl.Step(str(src), "nas"), "", nas, True, snapshot=NOBODY
            )
            self.assertIn("few.tar", why)
            _, why = dl.apply_step(
                dl.Step(str(src), "nas"), "", nas, True, snapshot=NOBODY, pack_nas=False
            )
            self.assertNotIn(".tar", why)

    def test_unreadable_tar_keeps_source(self):
        src = self.tmp / "roots/many"
        make_tree(src, {f"f{i}": b"x" * 100 for i in range(5)})

        def bad_pack(s, tar_path, arc):
            Path(tar_path).write_bytes(b"\x01" * 2048)

        with mock.patch.object(dl, "PACK_MIN_FILES", 1), mock.patch.object(
            dl, "pack", bad_pack
        ):
            ok, why = dl.apply_step(
                dl.Step(str(src), "nas"),
                "",
                str(self.tmp / "nas"),
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("unreadable", why)
        self.assertTrue(src.exists())

    def test_corrupt_tar_keeps_source(self):
        src = self.tmp / "roots/many"
        make_tree(src, {f"f{i}": b"x" * 100 for i in range(5)})
        real = dl.pack

        def bad_pack(s, tar_path, arc):
            real(s, tar_path, arc)
            data = bytearray(Path(tar_path).read_bytes())
            i = data.index(b"x" * 100)  # a file's content, past the headers
            data[i] ^= 0xFF
            Path(tar_path).write_bytes(bytes(data))

        with mock.patch.object(dl, "PACK_MIN_FILES", 1), mock.patch.object(
            dl, "pack", bad_pack
        ):
            ok, why = dl.apply_step(
                dl.Step(str(src), "nas"),
                "",
                str(self.tmp / "nas"),
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("differs", why)
        self.assertTrue(src.exists())


class SaveWorkTests(Base):
    def test_saves_changed_files_and_unpushed_commits_then_removes(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("committed, not pushed")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "b")
        (work / "a.txt").write_text("edited")
        (work / "notes").mkdir()
        (work / "notes/new.md").write_text("untracked")
        os.symlink("/tmp", work / "node_modules")  # cache link: not saved
        head = subprocess.run(
            ["git", "rev-parse", "HEAD"], cwd=work, capture_output=True, text=True
        ).stdout.strip()
        g = dl.git_info(str(work), NO_PRS)
        make_tree(work, {}, old=True)  # nothing changes during the save
        lidar = str(self.tmp / "lidar")
        ok, why = dl.apply_step(
            dl.Step(str(work), "save", dl.asdict(g)),
            lidar,
            "",
            log=lambda s: None,
            snapshot=NOBODY,
        )
        self.assertTrue(ok, why)
        self.assertFalse(work.exists())
        out = Path(lidar, "wt.work")
        files = dl.tar_manifest(str(out / "files.tar"))
        self.assertEqual(
            sorted(k for k in files if dl.MODE_KEY not in k), ["a.txt", "notes/new.md"]
        )
        self.assertIn(b"edited", (out / "changes.patch").read_bytes())
        info = json.loads((out / "info.json").read_text())
        self.assertEqual((info["head"], info["unpushed_commits"]), (head, 1))
        # the bundle holds only what the remote lacks: fetch it into a fresh clone
        restored = self.tmp / "restored"
        git(self.tmp, "clone", "-q", str(self.tmp / "remote.git"), str(restored))
        git(restored, "fetch", "-q", str(out / "unpushed.bundle"), "HEAD:saved")
        git(restored, "checkout", "-q", "saved")
        self.assertEqual((restored / "b.txt").read_text(), "committed, not pushed")

    def test_documented_restore_recovers_worktree_and_index(self):
        docs = (
            Path(__file__).resolve().parents[2]
            / "docs/platform/operations/data-logistics.md"
        ).read_text()
        recipe = (
            docs.split("### Restore a saved checkout", 1)[1]
            .split("```bash\n", 1)[1]
            .split("```", 1)[0]
        )

        for unpushed, stashes in ((False, False), (False, True), (True, True)):
            with self.subTest(
                unpushed=unpushed, stashes=stashes
            ), tempfile.TemporaryDirectory(dir=self.tmp) as fixture:
                sandbox = Path(fixture)
                remote = sandbox / "remote.git"
                source = sandbox / "source"
                git(sandbox, "init", "-q", "--bare", str(remote))
                git(sandbox, "clone", "-q", str(remote), str(source))
                paths = ("both", "staged-only", "delete-staged", "delete-at-worktree")
                for path in paths:
                    (source / path).write_text("base\n")
                git(source, "add", ".")
                git(source, "commit", "-qm", "original base")
                git(source, "push", "-qu", "origin", "HEAD:refs/heads/main")
                git(remote, "symbolic-ref", "HEAD", "refs/heads/main")
                if unpushed:
                    git(source, "commit", "-qm", "local only", "--allow-empty")
                if stashes:
                    for data in ("old stash", "new stash"):
                        (source / "both").write_text(data)
                        git(source, "stash", "push", "-qm", data)
                (source / "both").write_bytes(b"staged\x00binary\n")
                (source / "staged-only").write_text("staged, not on disk\n")
                git(source, "add", "both", "staged-only")
                (source / "both").write_bytes(b"unstaged\x00binary\n")
                (source / "staged-only").write_text("base\n")
                git(source, "rm", "-q", "delete-staged")
                (source / "delete-at-worktree").unlink()
                (source / "new file").write_bytes(b"untracked\x00binary")
                archive = sandbox / "archive"
                ok, problem, info = dl.save_work(
                    str(source),
                    dl.asdict(dl.git_info(str(source), NO_PRS)),
                    str(archive),
                    log=lambda _: None,
                )
                self.assertTrue(ok, problem)
                self.assertEqual(
                    (archive / "unpushed.bundle").exists(), unpushed or stashes
                )
                # Advance the remote after saving, without touching the original fixture.
                later = sandbox / "later"
                git(sandbox, "clone", "-q", str(remote), str(later))
                git(later, "commit", "-qm", "advanced remote", "--allow-empty")
                git(later, "push", "-q")
                subprocess.run(
                    ["bash", "-c", recipe],
                    cwd=sandbox,
                    check=True,
                    capture_output=True,
                    env=dict(os.environ, repository=str(remote), archive=str(archive)),
                )
                restored = sandbox / "restored"
                self.assertEqual(
                    dl.run(["git", "rev-parse", "HEAD"], cwd=restored)[1].strip(),
                    info["head"],
                )
                for mode in ("--cached", "HEAD"):
                    self.assertEqual(
                        dl.plain_diff(str(source), mode),
                        dl.plain_diff(str(restored), mode),
                    )
                for path in (*paths, "new file"):
                    expected = source / path
                    recovered = restored / path
                    self.assertEqual(recovered.exists(), expected.exists(), path)
                    if expected.exists():
                        self.assertEqual(
                            recovered.read_bytes(), expected.read_bytes(), path
                        )
                if stashes:
                    for number in range(2):
                        ref = f"refs/data-logistics-recovered/data-logistics-stash/{number}"
                        _, expected = dl.run(
                            ["git", "rev-parse", f"stash@{{{number}}}"], cwd=source
                        )
                        self.assertEqual(
                            dl.run(["git", "rev-parse", ref], cwd=restored),
                            (0, expected),
                        )

    def test_save_refuses_a_plain_folder(self):
        src = self.tmp / "roots/plain"
        make_tree(src, {"a": b"a"})
        ok, why = dl.apply_step(
            dl.Step(str(src), "save"), str(self.tmp / "l"), "", snapshot=NOBODY
        )
        self.assertEqual((ok, why), (False, "not a git checkout - move it instead"))
        p = dl.Picker([dl.Candidate(str(src), 1, 1, 0)])
        p.set("save")
        self.assertEqual(p.choice, {})

    def test_standalone_clone_counts_other_branches_as_unpushed(self):
        work = self.repo_with_remote()
        git(work, "checkout", "-q", "-b", "side")
        (work / "s.txt").write_text("s")
        git(work, "add", "s.txt")
        git(work, "commit", "-q", "-m", "s")
        git(work, "checkout", "-q", "-")
        self.assertEqual(dl.git_info(str(work), NO_PRS).unpushed, 1)


class SecondReviewRegressionTests(Base):
    """One test per finding from the second review."""

    def test_failed_git_inspection_blocks_delete(self):
        work = self.repo_with_remote()
        (work / "untracked.txt").write_text("work")
        (work / ".git/index").write_bytes(b"corrupt")
        g = dl.git_info(str(work), NO_PRS)
        self.assertTrue(g.error)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "delete", dl.asdict(g)), "", "", snapshot=NOBODY
            )
        self.assertFalse(ok)
        self.assertIn("git state unknown", why)
        self.assertTrue((work / "untracked.txt").exists())

    def test_save_keeps_staged_contents_that_differ_from_disk(self):
        work = self.repo_with_remote()
        (work / "a.txt").write_text("staged only")
        git(work, "add", "a.txt")
        (work / "a.txt").write_text("a")  # back to the HEAD version on disk
        make_tree(work, {}, old=True)
        lidar = str(self.tmp / "lidar")
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", g),
                lidar,
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        self.assertIn(b"staged only", Path(lidar, "wt.work/staged.patch").read_bytes())

    def test_submodule_changes_count_and_block_save(self):
        sub_src = self.tmp / "subsrc"
        sub_src.mkdir()
        git(sub_src, "init", "-q")
        (sub_src / "s.txt").write_text("s")
        git(sub_src, "add", "s.txt")
        git(sub_src, "commit", "-q", "-m", "s")
        work = self.repo_with_remote()
        git(
            work,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(sub_src),
            "module",
        )
        git(work, "commit", "-q", "-m", "module")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        (work / "module/s.txt").write_text("edited inside the submodule")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.dirty, 1)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        with self.assertRaises(dl.WorkNotSaveable):
            dl.work_paths(str(work))

    def test_symlink_into_the_folder_blocks_removal(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"data.bin": b"evidence"})
        other = self.tmp / "elsewhere"
        other.mkdir()
        os.symlink(src / "data.bin", other / "dataset")
        links = dl.link_index([str(self.tmp / "roots"), str(other)])
        self.assertEqual(dl.references_into(str(src), links), [str(other / "dataset")])
        ok, why = dl.apply_step(
            dl.Step(str(src), "lidar"),
            str(self.tmp / "l"),
            "",
            snapshot=NOBODY,
            links=links,
        )
        self.assertFalse(ok)
        self.assertIn("referenced by", why)
        self.assertTrue(src.exists())
        res = dl.apply_plan(
            [dl.Step(str(src), "lidar")],
            str(self.tmp / "l"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(other)],
        )
        self.assertFalse(res[0][1])

    def test_removal_does_not_chmod_through_directory_links(self):
        private = self.tmp / "private"
        private.mkdir(mode=0o700)
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a": b"a"})
        os.symlink(private, src / "link")
        dl.remove(str(src), None)
        self.assertFalse(src.exists())
        self.assertEqual(private.stat().st_mode & 0o777, 0o700)


def set_xattr(path, name, value: bytes):
    if hasattr(os, "setxattr"):
        os.setxattr(path, name, value)
    else:
        subprocess.run(["xattr", "-w", name, value.decode(), str(path)], check=True)


class ThirdReviewRegressionTests(Base):
    """One test per finding from the third review."""

    def test_tag_only_commits_in_a_standalone_clone_are_unpushed(self):
        work = self.repo_with_remote()
        (work / "t.txt").write_text("only reachable from a tag")
        git(work, "add", "t.txt")
        git(work, "commit", "-q", "-m", "tagged")
        git(work, "tag", "keep-me")
        git(work, "reset", "-q", "--hard", "origin/main")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.unpushed, 1)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        lidar = str(self.tmp / "lidar")
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                lidar,
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        restored = self.tmp / "restored"
        git(self.tmp, "clone", "-q", str(self.tmp / "remote.git"), str(restored))
        git(
            restored,
            "fetch",
            "-q",
            os.path.join(lidar, "wt.work/unpushed.bundle"),
            "refs/tags/keep-me:refs/tags/keep-me",
        )
        git(restored, "checkout", "-q", "keep-me")
        self.assertEqual((restored / "t.txt").read_text(), "only reachable from a tag")

    def test_file_renamed_in_with_an_old_mtime_keeps_the_source(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a.txt": b"a"})
        late = self.tmp / "late.txt"
        late.write_text("finished by another job")
        old = time.time() - 5 * 86400
        os.utime(late, (old, old))
        real = dl.copy_tree

        def copy_then_rename_in(s, d):
            rc = real(s, d)
            os.rename(late, src / "late.txt")
            os.utime(src, (old, old))  # hide the root directory change as well
            return rc

        with mock.patch.object(dl, "copy_tree", copy_then_rename_in):
            ok, why = dl.apply_step(
                dl.Step(str(src), "lidar"),
                str(self.tmp / "l"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("source changed during the copy", why)
        self.assertTrue((src / "late.txt").exists())

    def test_extended_attributes_are_copied_and_verified(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a.txt": b"a"})
        set_xattr(src / "a.txt", "user.evidence", b"keep")
        man = dl.manifest(str(src))
        self.assertIn("a.txt" + dl.XATTR_KEY + "user.evidence", man)
        lidar, nas = str(self.tmp / "lidar"), str(self.tmp / "nas")
        with mock.patch.object(dl, "PACK_MIN_FILES", 1):
            ok, why = dl.apply_step(
                dl.Step(str(src), "nas"), "", nas, log=lambda s: None, snapshot=NOBODY
            )
        self.assertFalse(ok)
        self.assertIn("a tar would drop it", why)
        ok, why = dl.apply_step(
            dl.Step(str(src), "lidar"), lidar, "", log=lambda s: None, snapshot=NOBODY
        )
        self.assertTrue(ok, why)
        self.assertEqual(
            dl.xattrs(os.path.join(lidar, "scratch/a.txt")), {"user.evidence": b"keep"}
        )

    def test_lost_extended_attribute_fails_verification(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a.txt": b"a"})
        set_xattr(src / "a.txt", "user.evidence", b"keep")

        def plain_copy(s, d):
            os.makedirs(d, exist_ok=True)
            Path(d, "a.txt").write_bytes(b"a")
            return 0, ""

        with mock.patch.object(dl, "copy_tree", plain_copy):
            ok, why = dl.apply_step(
                dl.Step(str(src), "lidar"),
                str(self.tmp / "l"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("missing a.txt extended attribute user.evidence", why)

    def test_relative_root_still_matches_open_files(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a.txt": b"a"})
        cwd = os.getcwd()
        os.chdir(self.tmp)
        try:
            found = dl.scan(["roots"], min_bytes=0, with_git=False, with_lsof=False)
            self.assertTrue(os.path.isabs(found[0].path))
            step = dl.Step("roots/scratch", "lidar")
            snap = lambda: [("python", str(src / "a.txt"))]  # noqa: E731
            ok, why = dl.apply_step(step, str(self.tmp / "l"), "", snapshot=snap)
        finally:
            os.chdir(cwd)
        self.assertEqual((ok, why), (False, "open by python"))


class FourthReviewRegressionTests(Base):
    """One test per finding from the fourth review."""

    def test_untracked_files_count_even_when_status_hides_them(self):
        work = self.repo_with_remote()
        git(work, "config", "status.showUntrackedFiles", "no")
        (work / "notes.txt").write_text("untracked work")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.dirty, 1)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])

    def test_stash_entries_are_unpushed_and_saved(self):
        work = self.repo_with_remote()
        for text in ("older stash", "newer stash"):
            (work / "a.txt").write_text(text)
            git(work, "stash", "-q")
        g = dl.git_info(str(work), NO_PRS)
        self.assertGreaterEqual(
            g.unpushed, 2
        )  # an entry holds work tree and index commits
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        lidar = str(self.tmp / "lidar")
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                lidar,
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        restored = self.tmp / "restored"
        git(self.tmp, "clone", "-q", str(self.tmp / "remote.git"), str(restored))
        bundle = os.path.join(lidar, "wt.work/unpushed.bundle")
        git(restored, "fetch", "-q", bundle, "refs/data-logistics-stash/*:refs/saved/*")
        texts = sorted(
            subprocess.run(
                ["git", "show", f"refs/saved/{i}:a.txt"],
                cwd=restored,
                capture_output=True,
                text=True,
            ).stdout
            for i in (0, 1)
        )
        self.assertEqual(texts, ["newer stash", "older stash"])

    def test_truncated_bundle_keeps_the_checkout(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("unpushed")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "b")
        make_tree(work, {}, old=True)
        real_run = dl.run

        def truncate_after_verify(cmd, *a, **k):
            res = real_run(cmd, *a, **k)
            if cmd[:3] == ["git", "bundle", "verify"]:
                data = Path(cmd[3]).read_bytes()
                Path(cmd[3]).write_bytes(data[: data.index(b"\n\n") + 2 + 12])
            return res

        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS), mock.patch.object(
            dl, "run", truncate_after_verify
        ):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("pack is damaged", why)
        self.assertTrue(work.exists())

    def test_named_pipe_is_refused_without_blocking(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a.txt": b"a"})
        os.mkfifo(src / "pipe")
        ok, why = dl.apply_step(
            dl.Step(str(src), "lidar"),
            str(self.tmp / "l"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
        )
        self.assertFalse(ok)
        self.assertIn("pipe is not a regular file", why)
        self.assertTrue(src.exists())


class FifthReviewRegressionTests(Base):
    """One test per finding from the fifth review."""

    def test_repository_owning_an_outside_worktree_is_kept(self):
        work = self.repo_with_remote("main-clone")
        outside = self.tmp / "elsewhere/wt"
        git(work, "worktree", "add", "-q", "--detach", str(outside), "HEAD")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.linked, [os.path.realpath(outside)])
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", dl.asdict(g)),
                str(self.tmp / "l"),
                "",
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("other worktrees depend on its .git", why)
        self.assertTrue(work.exists())

    def test_save_refuses_unpushed_commits_with_lfs_content(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("b")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "b")
        lfs = work / ".git/lfs/objects/ab/cd"
        lfs.mkdir(parents=True)
        (lfs / ("abcd" + "0" * 60)).write_bytes(b"recording")
        g = dl.git_info(str(work), NO_PRS)
        self.assertTrue(g.lfs_objects)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                str(self.tmp / "l"),
                "",
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("Git LFS", why)
        self.assertTrue(work.exists())

    def test_picker_honours_dry_run(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a.txt": b"a"})

        def choose_and_apply(fn, picker):
            picker.choice[picker.cands[0].path] = "lidar"
            return "apply"

        import curses

        with mock.patch.object(curses, "wrapper", choose_and_apply), mock.patch.object(
            dl, "open_files", lambda: [("x", "/nowhere")]
        ):
            rc = dl.main(
                [
                    "pick",
                    "--dry-run",
                    "--no-git",
                    "--min-mb",
                    "0",
                    "--root",
                    str(self.tmp / "roots"),
                    "--lidar-dest",
                    str(self.tmp / "l"),
                ]
            )
        self.assertEqual(rc, 0)
        self.assertTrue((src / "a.txt").exists())
        self.assertFalse((self.tmp / "l").exists())


class SixthReviewRegressionTests(Base):
    def test_local_only_submodule_commit_blocks_delete_and_save(self):
        sub_src = self.tmp / "subsrc"
        sub_src.mkdir()
        git(sub_src, "init", "-q")
        (sub_src / "s.txt").write_text("s")
        git(sub_src, "add", "s.txt")
        git(sub_src, "commit", "-q", "-m", "s")
        work = self.repo_with_remote()
        git(
            work,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(sub_src),
            "module",
        )
        git(
            work / "module",
            "commit",
            "-q",
            "--allow-empty",
            "-m",
            "only in .git/modules",
        )
        git(work, "add", "module")
        git(work, "commit", "-q", "-m", "record the local-only submodule commit")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual((g.dirty, g.unpushed, g.submodules), (0, 0, 1))
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            for dest in ("delete", "save"):
                ok, why = dl.apply_step(
                    dl.Step(str(work), dest, dl.asdict(g)),
                    str(self.tmp / "l"),
                    "",
                    snapshot=NOBODY,
                )
                self.assertFalse(ok)
                self.assertIn("submodule", why)
        self.assertTrue(work.exists())


class SeventhReviewRegressionTests(Base):
    """One test per finding from the seventh review."""

    def test_assume_unchanged_edits_block_delete_and_save(self):
        work = self.repo_with_remote()
        git(work, "update-index", "--assume-unchanged", "a.txt")
        (work / "a.txt").write_text("edit git status cannot see")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual((g.dirty, g.hidden), (0, 1))
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            for dest in ("delete", "save"):
                ok, why = dl.apply_step(
                    dl.Step(str(work), dest, dl.asdict(g)),
                    str(self.tmp / "l"),
                    "",
                    snapshot=NOBODY,
                )
                self.assertFalse(ok)
                self.assertIn("assume-unchanged", why)
        self.assertEqual((work / "a.txt").read_text(), "edit git status cannot see")

    def test_commit_made_during_a_save_keeps_the_worktree(self):
        work = self.repo_with_remote("main-repo")
        wt = self.tmp / "roots/linked"
        git(work, "worktree", "add", "-q", "--detach", str(wt), "HEAD")
        git(wt, "commit", "-q", "--allow-empty", "-m", "saved")
        make_tree(wt, {}, old=True)
        real = dl.bundle_unpushed

        def commit_after_bundle(*a, **k):
            res = real(*a, **k)
            git(wt, "commit", "-q", "--allow-empty", "-m", "made during the save")
            return res

        step = dl.Step(str(wt), "save", dl.asdict(dl.git_info(str(wt), NO_PRS)))
        with mock.patch.object(dl, "pr_states", NO_PRS), mock.patch.object(
            dl, "bundle_unpushed", commit_after_bundle
        ):
            ok, why = dl.apply_step(
                step, str(self.tmp / "l"), "", log=lambda s: None, snapshot=NOBODY
            )
        self.assertFalse(ok)
        self.assertIn("changed during the copy", why)
        self.assertTrue(wt.exists())

    def test_external_diff_helper_cannot_replace_the_patches(self):
        work = self.repo_with_remote()
        helper = self.tmp / "helper.sh"
        helper.write_text("#!/bin/sh\necho 'pretty output from a diff helper'\n")
        helper.chmod(0o755)
        git(work, "config", "diff.external", str(helper))
        (work / "a.txt").write_text("staged only")
        git(work, "add", "a.txt")
        (work / "a.txt").write_text("a")
        make_tree(work, {}, old=True)
        lidar = str(self.tmp / "lidar")
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", g),
                lidar,
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        staged = Path(lidar, "wt.work/staged.patch").read_bytes()
        self.assertNotIn(b"diff helper", staged)
        self.assertIn(b"+staged only", staged)

    def test_patch_that_does_not_apply_is_detected(self):
        work = self.repo_with_remote()
        bad = self.tmp / "bad.patch"
        bad.write_text(
            "diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-not there\n+x\n"
        )
        self.assertFalse(dl.patch_applies_to_head(str(work), str(bad)))


class EighthReviewRegressionTests(Base):
    def test_index_change_after_the_save_keeps_the_checkout(self):
        work = self.repo_with_remote()
        (work / "a.txt").write_text("first staged version")
        git(work, "add", "a.txt")
        (work / "a.txt").write_text("a")
        make_tree(work, {}, old=True)
        real = dl.save_work

        def restage_after_save(src, *a, **k):
            res = real(src, *a, **k)
            # Index-only change: stage HEAD's existing blob again, writing no new object.
            blob = subprocess.run(
                ["git", "rev-parse", "HEAD:a.txt"],
                cwd=src,
                capture_output=True,
                text=True,
            ).stdout.strip()
            git(src, "update-index", "--cacheinfo", f"100644,{blob},a.txt")
            return res

        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS), mock.patch.object(
            dl, "save_work", restage_after_save
        ):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", g),
                str(self.tmp / "l"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        # Either guard may fire first: the save can touch .git/objects in the same second.
        self.assertRegex(why, r"staged changes changed|changed during the copy")
        self.assertTrue(work.exists())

    def test_sparse_file_counts_allocated_bytes_only(self):
        src = self.tmp / "roots/sparse"
        src.mkdir(parents=True)
        with open(src / "hole.bin", "wb") as f:
            f.truncate(1 << 30)
        st = os.stat(src / "hole.bin")
        size, files, _ = dl.walk_stats(str(src))
        self.assertEqual(files, 1)
        self.assertEqual(size, st.st_blocks * 512)
        self.assertLess(size, 1 << 30)
        self.assertEqual(dl.allocated(mock.Mock(spec=["st_size"], st_size=7)), 7)


class NinthReviewRegressionTests(Base):
    def move(self, src, dest="lidar", g=None):
        with mock.patch.object(dl, "pr_states", NO_PRS):
            return dl.apply_step(
                dl.Step(str(src), dest, g),
                str(self.tmp / "l"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )

    def test_nested_repository_with_an_outside_worktree_is_kept(self):
        (self.tmp / "roots/session").mkdir(parents=True)
        work = self.repo_with_remote("session/repo")
        outside = self.tmp / "elsewhere/wt"
        git(work, "worktree", "add", "-q", "--detach", str(outside), "HEAD")
        session = work.parent
        make_tree(session, {}, old=True)
        ok, why = self.move(session)
        self.assertFalse(ok)
        self.assertIn("has worktree", why)
        self.assertTrue(work.exists())
        subprocess.run(["git", "status"], cwd=outside, check=True, capture_output=True)

    def test_nested_linked_worktree_of_an_outside_repository_is_kept(self):
        work = self.repo_with_remote("main-clone")
        session = self.tmp / "roots/session"
        git(work, "worktree", "add", "-q", "--detach", str(session / "wt"), "HEAD")
        make_tree(session, {}, old=True)
        ok, why = self.move(session)
        self.assertFalse(ok)
        self.assertIn("uses git directory", why)
        self.assertTrue((session / "wt").exists())

    def test_self_contained_nested_repository_still_moves(self):
        session = self.tmp / "roots/session"
        repo = session / "repo"
        repo.mkdir(parents=True)
        git(repo, "init", "-q")
        (repo / "f.txt").write_text("f")
        git(repo, "add", "f.txt")
        git(repo, "commit", "-q", "-m", "f")
        git(repo, "worktree", "add", "-q", "--detach", str(session / "inner"), "HEAD")
        make_tree(session, {}, old=True)
        self.assertEqual([w for _, w in dl.nested_checkouts(str(session))], ["", ""])
        ok, why = self.move(session)
        self.assertTrue(ok, why)

    def test_delete_refuses_a_checkout_holding_an_ignored_repository(self):
        work = self.repo_with_remote()
        (work / ".gitignore").write_text("scratch/\n")
        git(work, "add", ".gitignore")
        git(work, "commit", "-q", "-m", "ignore")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        inner = work / "scratch"
        inner.mkdir()
        git(inner, "init", "-q")
        (inner / "x.txt").write_text("only here")
        git(inner, "add", "x.txt")
        git(inner, "commit", "-q", "-m", "local only")
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        for dest in ("delete", "save"):
            ok, why = self.move(work, dest, g)
            self.assertFalse(ok)
            self.assertIn("contains another git checkout", why)
        self.assertTrue((inner / "x.txt").exists())


class TenthReviewRegressionTests(Base):
    def test_local_notes_are_unpushed_and_saved(self):
        work = self.repo_with_remote()
        git(work, "notes", "add", "-m", "only copy of this note", "HEAD")
        g = dl.git_info(str(work), NO_PRS)
        self.assertGreaterEqual(g.unpushed, 1)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        lidar = str(self.tmp / "lidar")
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                lidar,
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        restored = self.tmp / "restored"
        git(self.tmp, "clone", "-q", str(self.tmp / "remote.git"), str(restored))
        bundle = os.path.join(lidar, "wt.work/unpushed.bundle")
        git(restored, "fetch", "-q", bundle, "refs/notes/*:refs/notes/*")
        note = subprocess.run(
            ["git", "notes", "show", "origin/main"],
            cwd=restored,
            capture_output=True,
            text=True,
        ).stdout
        self.assertEqual(note.strip(), "only copy of this note")


class EleventhReviewRegressionTests(Base):
    def test_folder_own_extended_attributes_are_verified(self):
        src = self.tmp / "roots/scratch"
        src.mkdir(parents=True)
        set_xattr(src, "user.evidence", b"on the folder")
        make_tree(src, {"a.txt": b"a"})
        self.assertIn("." + dl.XATTR_KEY + "user.evidence", dl.manifest(str(src)))
        lidar, nas = str(self.tmp / "lidar"), str(self.tmp / "nas")
        with mock.patch.object(dl, "PACK_MIN_FILES", 1):
            ok, why = dl.apply_step(
                dl.Step(str(src), "nas"), "", nas, log=lambda s: None, snapshot=NOBODY
            )
        self.assertFalse(ok)
        self.assertIn("a tar would drop it", why)
        self.assertTrue(src.exists())
        ok, why = dl.apply_step(
            dl.Step(str(src), "lidar"), lidar, "", log=lambda s: None, snapshot=NOBODY
        )
        self.assertTrue(ok, why)
        self.assertEqual(
            dl.xattrs(os.path.join(lidar, "scratch")),
            {"user.evidence": b"on the folder"},
        )


class TwelfthReviewRegressionTests(Base):
    def save(self, work):
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        lidar = str(self.tmp / "lidar")
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", g),
                lidar,
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        return ok, why, lidar

    def test_save_refuses_a_changed_file_with_extended_attributes(self):
        work = self.repo_with_remote()
        (work / "a.txt").write_text("edited")
        set_xattr(work / "a.txt", "user.evidence", b"keep")
        ok, why, _ = self.save(work)
        self.assertFalse(ok)
        self.assertIn("extended attribute user.evidence", why)
        self.assertTrue((work / "a.txt").exists())

    def test_carriage_return_in_an_untracked_name_is_saved(self):
        work = self.repo_with_remote()
        name = "notes\rfinal.txt"
        (work / name).write_text("only copy")
        self.assertEqual(dl.work_paths(str(work)), [name])
        ok, why, lidar = self.save(work)
        self.assertTrue(ok, why)
        import tarfile

        with tarfile.open(os.path.join(lidar, "wt.work/files.tar")) as tf:
            self.assertEqual(tf.getnames(), [".", name])


class ThirteenthReviewRegressionTests(Base):
    def apply(self, work, dest, g):
        with mock.patch.object(dl, "pr_states", NO_PRS):
            return dl.apply_step(
                dl.Step(str(work), dest, g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )

    def test_save_refuses_when_unpushed_history_cannot_be_read(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("b")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "local only")
        # A branch ref naming a missing object makes rev-list --all fail.
        (work / ".git/refs/heads/broken").write_text("1" * 40 + "\n")
        make_tree(work, {}, old=True)
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.error, "git rev-list failed")
        ok, why = self.apply(work, "save", dl.asdict(g))
        self.assertFalse(ok)
        self.assertIn("git state unknown", why)
        self.assertTrue(work.exists())
        self.assertIn(dl.UNKNOWN, dl.history_state(str(work), False))

    def test_deletion_after_the_save_keeps_the_checkout(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("untracked")
        make_tree(work, {}, old=True)
        real = dl.save_work

        def delete_after_save(src, *a, **k):
            res = real(src, *a, **k)
            os.remove(os.path.join(src, "a.txt"))
            return res

        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "save_work", delete_after_save):
            ok, why = self.apply(work, "save", g)
        self.assertFalse(ok)
        self.assertIn("unstaged changes changed", why)
        self.assertTrue(work.exists())

    def test_resource_fork_is_content_not_system_metadata(self):
        self.assertNotIn("com.apple.ResourceFork", dl.DISPOSABLE_XATTRS)
        self.assertNotIn("com.apple.FinderInfo", dl.DISPOSABLE_XATTRS)
        src = self.tmp / "roots/scratch"
        make_tree(src, {"a.txt": b"a"})
        fake = {"com.apple.ResourceFork": b"fork", "com.apple.provenance": b"p"}
        with mock.patch.object(
            dl.os, "listxattr", lambda p, **k: list(fake), create=True
        ), mock.patch.object(dl.os, "getxattr", lambda p, n, **k: fake[n], create=True):
            man = dl.manifest(str(src))
        self.assertIn("a.txt" + dl.XATTR_KEY + "com.apple.ResourceFork", man)
        self.assertNotIn("a.txt" + dl.XATTR_KEY + "com.apple.provenance", man)

    def test_outside_worktree_with_a_newline_in_its_path_is_found(self):
        work = self.repo_with_remote("main-clone")
        outside = self.tmp / "elsewhere/linked\nworktree"
        git(work, "worktree", "add", "-q", "--detach", str(outside), "HEAD")
        self.assertEqual(dl.external_worktrees(str(work)), [os.path.realpath(outside)])


class FourteenthReviewRegressionTests(Base):
    def test_custom_lfs_storage_is_checked(self):
        work = self.repo_with_remote()
        git(work, "config", "lfs.storage", "custom-lfs")
        (work / "b.txt").write_text("b")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "unpushed")
        obj = work / ".git/custom-lfs/objects/ab/cd"
        obj.mkdir(parents=True)
        (obj / ("abcd" + "0" * 60)).write_bytes(b"recording")
        g = dl.git_info(str(work), NO_PRS)
        self.assertTrue(g.lfs_objects)
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("Git LFS", why)
        self.assertTrue(obj.exists())

    def test_absolute_lfs_storage_is_checked(self):
        work = self.repo_with_remote()
        store = self.tmp / "shared-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"recording")
        git(work, "config", "lfs.storage", str(store))
        self.assertTrue(dl.git_info(str(work), NO_PRS).lfs_objects)


class FifteenthReviewRegressionTests(Base):
    def test_staged_lfs_content_blocks_save_without_unpushed_commits(self):
        work = self.repo_with_remote()
        (work / "rec.bin").write_text("pointer")
        git(work, "add", "rec.bin")
        os.remove(work / "rec.bin")
        obj = work / ".git/lfs/objects/ab/cd"
        obj.mkdir(parents=True)
        (obj / ("abcd" + "0" * 60)).write_bytes(b"recording")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.unpushed, 0)
        self.assertTrue(g.lfs_objects)
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("Git LFS", why)
        self.assertTrue(obj.exists())


class SeventeenthReviewRegressionTests(Base):
    def test_deinitialised_submodule_history_blocks_delete_and_save(self):
        work = self.repo_with_remote()
        mod = work / ".git/modules/sub"
        git(self.tmp, "init", "-q", "--bare", str(mod))
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual((g.dirty, g.unpushed), (0, 0))
        self.assertEqual(g.submodules, 1)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        for dest in ("delete", "save"):
            with mock.patch.object(dl, "pr_states", NO_PRS):
                ok, why = dl.apply_step(
                    dl.Step(str(work), dest, dl.asdict(g)),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                )
            self.assertFalse(ok, dest)
            self.assertIn("submodule", why)
        self.assertTrue(mod.exists())


class EighteenthReviewRegressionTests(Base):
    def save(self, work, g):
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            return dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )

    def test_lfs_content_blocks_delete_and_save_even_when_pushed(self):
        work = self.repo_with_remote()
        obj = work / ".git/lfs/objects/ab/cd"
        obj.mkdir(parents=True)
        (obj / ("abcd" + "0" * 60)).write_bytes(b"recording")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual((g.dirty, g.unpushed, g.lfs_objects), (0, 0, True))
        ok, why = dl.can_delete(dl.Candidate(str(work), git=g))
        self.assertFalse(ok)
        self.assertIn("Git LFS", why)
        ok, why = self.save(work, g)
        self.assertFalse(ok)
        self.assertIn("Git LFS", why)
        self.assertTrue(obj.exists())

    def test_operation_in_progress_blocks_delete_and_save(self):
        work = self.repo_with_remote()
        (work / ".git/rebase-merge").mkdir()
        (work / ".git/rebase-merge/autostash").write_text("0" * 40 + "\n")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.operation, "rebase")
        ok, why = dl.can_delete(dl.Candidate(str(work), git=g))
        self.assertFalse(ok)
        self.assertIn("rebase is in progress", why)
        ok, why = self.save(work, g)
        self.assertFalse(ok)
        self.assertIn("rebase is in progress", why)
        self.assertTrue(work.exists())

    def test_saved_plan_keeps_its_reference_roots(self):
        custom = self.tmp / "custom-root"
        plan = self.tmp / "plan.json"
        seen = {}

        def fake_apply(steps, lidar, nas, dry_run, pack_nas=True, ref_roots=None):
            seen["refs"] = ref_roots
            return []

        plan.write_text(
            json.dumps(
                {"lidar": "", "nas": "", "ref_roots": [str(custom)], "steps": []}
            )
        )
        with mock.patch.object(dl, "apply_plan", fake_apply):
            dl.main(["apply", str(plan)])
        self.assertIn(str(custom), seen["refs"])


class NineteenthReviewRegressionTests(Base):
    def move(self, src, dest="lidar", **kw):
        with mock.patch.object(dl, "pr_states", NO_PRS):
            return dl.apply_step(
                dl.Step(str(src), dest),
                str(self.tmp / "lidar"),
                str(self.tmp / "nas"),
                log=lambda s: None,
                snapshot=NOBODY,
                **kw,
            )

    def session_with_worktree(self):
        session = self.tmp / "roots/session"
        repo = session / "repo"
        repo.mkdir(parents=True)
        git(repo, "init", "-q")
        (repo / "f.txt").write_text("f")
        git(repo, "add", "f.txt")
        git(repo, "commit", "-q", "-m", "f")
        git(repo, "worktree", "add", "-q", "--detach", str(session / "linked"), "HEAD")
        make_tree(session, {}, old=True)
        return session

    def test_inner_worktree_is_repaired_in_the_copy(self):
        session = self.session_with_worktree()
        self.assertEqual(
            dl.inner_worktrees(str(session)), [("linked", "repo/.git/worktrees/linked")]
        )
        before = (session / "linked/.git").read_text()
        ok, why = self.move(session)
        self.assertTrue(ok, why)
        copy = os.path.realpath(self.tmp / "lidar/session")
        top = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            cwd=os.path.join(copy, "linked"),
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        self.assertEqual(os.path.realpath(top), os.path.join(copy, "linked"))
        listed = subprocess.run(
            ["git", "worktree", "list", "--porcelain"],
            cwd=os.path.join(copy, "repo"),
            capture_output=True,
            text=True,
            check=True,
        ).stdout
        self.assertIn(os.path.join(copy, "linked"), listed)
        self.assertNotIn(str(session), listed)
        self.assertIn(str(session), before)  # the source pointed at itself

    def test_inner_worktree_is_not_packed(self):
        session = self.session_with_worktree()
        with mock.patch.object(dl, "PACK_MIN_FILES", 1):
            ok, why = self.move(session, "nas")
        self.assertFalse(ok)
        self.assertIn("absolute paths", why)
        self.assertTrue(session.exists())

    def test_permission_change_after_the_copy_keeps_the_source(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"run.sh": b"echo"})
        os.chmod(src / "run.sh", 0o644)
        real = dl.copy_tree

        def chmod_after_copy(s, d):
            res = real(s, d)
            os.chmod(os.path.join(s, "run.sh"), 0o755)
            return res

        with mock.patch.object(dl, "copy_tree", chmod_after_copy):
            ok, why = self.move(src)
        self.assertFalse(ok)
        self.assertIn("run.sh permissions", why)
        self.assertTrue(src.exists())

    def test_copy_keeps_permissions(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"run.sh": b"echo"})
        os.chmod(src / "run.sh", 0o750)
        ok, why = self.move(src)
        self.assertTrue(ok, why)
        mode = os.stat(self.tmp / "lidar/scratch/run.sh").st_mode
        self.assertEqual(stat.S_IMODE(mode), 0o750)


class TwentiethReviewRegressionTests(Base):
    def move(self, src, dest="lidar", **kw):
        with mock.patch.object(dl, "pr_states", NO_PRS):
            return dl.apply_step(
                dl.Step(str(src), dest),
                str(self.tmp / "lidar"),
                str(self.tmp / "nas"),
                log=lambda s: None,
                snapshot=NOBODY,
                **kw,
            )

    def test_repair_never_touches_the_source(self):
        session = self.tmp / "roots/session"
        repo = session / "repo"
        repo.mkdir(parents=True)
        git(repo, "init", "-q")
        (repo / "f.txt").write_text("f")
        git(repo, "add", "f.txt")
        git(repo, "commit", "-q", "-m", "f")
        git(repo, "worktree", "add", "-q", "--detach", str(session / "linked"), "HEAD")
        make_tree(session, {}, old=True)
        pointer = (session / "linked/.git").read_text()
        admin = (repo / ".git/worktrees/linked/gitdir").read_text()
        dest = self.tmp / "copy"
        self.assertEqual(dl.copy_tree(str(session), str(dest))[0], 0)
        pairs = dl.inner_worktrees(str(session))
        self.assertEqual(dl.repair_worktrees(str(dest), pairs), "")
        self.assertEqual((session / "linked/.git").read_text(), pointer)
        self.assertEqual((repo / ".git/worktrees/linked/gitdir").read_text(), admin)

    def test_shared_clone_alternates_are_repaired_in_the_copy(self):
        session = self.tmp / "roots/session"
        repo = session / "repo"
        repo.mkdir(parents=True)
        git(repo, "init", "-q")
        (repo / "f.txt").write_text("f")
        git(repo, "add", "f.txt")
        git(repo, "commit", "-q", "-m", "f")
        git(session, "clone", "-q", "--shared", str(repo), str(session / "borrower"))
        make_tree(session, {}, old=True)
        self.assertEqual(
            dl.inner_alternates(str(session)),
            ["borrower/.git/objects/info/alternates"],
        )
        ok, why = self.move(session)
        self.assertTrue(ok, why)
        subprocess.run(
            ["git", "status"],
            cwd=self.tmp / "lidar/session/borrower",
            check=True,
            capture_output=True,
        )

    def test_unpublished_annotated_tag_blocks_delete_and_save(self):
        work = self.repo_with_remote()
        git(work, "tag", "-a", "-m", "release notes only here", "v1")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual((g.unpushed, g.unpushed_tags), (0, 1))
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("annotated tag", why)
        git(work, "push", "-q", "origin", "v1")
        self.assertEqual(dl.git_info(str(work), NO_PRS).unpushed_tags, 0)

    def test_symlink_made_during_the_copy_keeps_the_source(self):
        src = self.tmp / "roots/scratch"
        make_tree(src, {"data.bin": b"x"})
        consumer = self.tmp / "consumer"
        consumer.mkdir()

        def relink():
            os.symlink(src / "data.bin", consumer / "dataset")
            return dl.link_index([str(consumer)])

        ok, why = self.move(src, links=[], relink=relink)
        self.assertFalse(ok)
        self.assertIn("made during the copy", why)
        self.assertTrue(src.exists())


class TwentyFirstReviewRegressionTests(Base):
    def move(self, src, **kw):
        with mock.patch.object(dl, "pr_states", NO_PRS):
            return dl.apply_step(
                dl.Step(str(src), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                **kw,
            )

    def test_internal_absolute_symlink_is_repointed_in_the_copy(self):
        session = self.tmp / "roots/session"
        make_tree(session, {"data/rec.bin": b"evidence"})
        os.symlink(session / "data", session / "link")
        make_tree(session, {}, old=True)
        self.assertEqual(dl.inner_absolute_links(str(session)), ["link"])
        ok, why = self.move(session, links=[])
        self.assertTrue(ok, why)
        copy = self.tmp / "lidar/session"
        self.assertEqual(os.readlink(copy / "link"), str(copy.resolve() / "data"))
        self.assertEqual((copy / "link/rec.bin").read_bytes(), b"evidence")

    def test_outside_borrower_keeps_the_lending_repository(self):
        lender = self.tmp / "roots/lender"
        lender.mkdir(parents=True)
        git(lender, "init", "-q")
        (lender / "f.txt").write_text("f")
        git(lender, "add", "f.txt")
        git(lender, "commit", "-q", "-m", "f")
        borrower = self.tmp / "elsewhere/borrower"
        git(self.tmp, "clone", "-q", "--shared", str(lender), str(borrower))
        make_tree(lender, {}, old=True)
        links = dl.link_index([str(self.tmp / "elsewhere")])
        self.assertTrue(any(a.endswith("alternates") for a, _ in links))
        ok, why = self.move(lender, links=links)
        self.assertFalse(ok)
        self.assertIn("alternates", why)
        self.assertTrue(lender.exists())

    def test_intermediate_symlink_keeps_selected_folder(self):
        session = self.tmp / "roots/session"
        external = self.tmp / "external-evidence"
        consumer = self.tmp / "consumer"
        for p in (session, external, consumer):
            p.mkdir(parents=True)
        (external / "rec.bin").write_bytes(b"evidence")
        (session / "data").symlink_to(external)
        (consumer / "dataset").symlink_to("../roots/session/data")
        links = dl.link_index([str(consumer)])
        ok, why = self.move(session, links=links)
        self.assertFalse(ok)
        self.assertIn("dataset", why)
        self.assertEqual((consumer / "dataset/rec.bin").read_bytes(), b"evidence")

    def test_outside_relative_alternate_keeps_borrower_in_place(self):
        lender = self.tmp / "lender"
        lender.mkdir()
        git(lender, "init", "-q")
        (lender / "f.txt").write_text("f")
        git(lender, "add", "f.txt")
        git(lender, "commit", "-q", "-m", "f")
        borrower = self.tmp / "roots/session/borrower"
        git(self.tmp, "clone", "-q", "--shared", str(lender), str(borrower))
        objects = borrower / ".git/objects"
        (objects / "info/alternates").write_text(
            os.path.relpath(lender / ".git/objects", objects) + "\n"
        )
        git(borrower, "status")
        ok, why = self.move(borrower.parent)
        self.assertFalse(ok)
        self.assertIn("outside relative alternate", why)
        git(borrower, "status")


class TwentyThirdReviewRegressionTests(Base):
    def test_relative_link_out_of_the_folder_still_resolves_in_the_copy(self):
        evidence = self.tmp / "roots/evidence/data"
        make_tree(evidence, {"rec.bin": b"x"})
        session = self.tmp / "roots/session"
        session.mkdir()
        os.symlink("../evidence/data", session / "data")
        make_tree(session, {}, old=True)
        self.assertEqual(dl.inner_absolute_links(str(session)), ["data"])
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "offload"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = self.tmp / "offload/session/data"
        self.assertEqual((copy / "rec.bin").read_bytes(), b"x")
        self.assertEqual(os.readlink(copy), str(evidence.resolve()))

    def test_relative_symlink_follows_alias_before_parent_during_move(self):
        for destination in ("lidar", "nas"):
            with self.subTest(destination=destination):
                base = self.tmp / destination
                session = base / "roots/session"
                outer = base / "outer"
                make_tree(session, {"sub/local.bin": b"internal"})
                make_tree(outer, {"target/rec.bin": b"the actual evidence"})
                (outer / "deep").mkdir()
                make_tree(base / "roots/target", {"rec.bin": b"a different file"})
                offload = base / "offload"
                make_tree(offload / "target", {"rec.bin": b"also a different file"})
                (base / "roots/alias").symlink_to(outer / "deep")
                (session / "data").symlink_to("../alias/../target")
                (session / "normal").symlink_to("sub/local.bin")
                make_tree(session, {}, old=True)
                self.assertEqual(
                    (session / "data/rec.bin").read_bytes(), b"the actual evidence"
                )
                self.assertEqual(dl.inner_absolute_links(str(session)), ["data"])
                with mock.patch.object(dl, "pr_states", NO_PRS), mock.patch.object(
                    dl, "PACK_MIN_FILES", 1
                ):
                    ok, why = dl.apply_step(
                        dl.Step(str(session), destination),
                        str(offload) if destination == "lidar" else "",
                        str(offload) if destination == "nas" else "",
                        log=lambda s: None,
                        snapshot=NOBODY,
                        links=[],
                    )
                if destination == "nas":
                    self.assertFalse(ok)
                    self.assertIn("a tar cannot repair", why)
                    self.assertEqual(
                        (session / "data/rec.bin").read_bytes(), b"the actual evidence"
                    )
                    self.assertFalse((offload / "session.tar").exists())
                else:
                    self.assertTrue(ok, why)
                    self.assertFalse(session.exists())
                    self.assertEqual(
                        (offload / "session/data/rec.bin").read_bytes(),
                        b"the actual evidence",
                    )
                    self.assertEqual(
                        (offload / "session/data").resolve(),
                        (outer / "target").resolve(),
                    )
                    self.assertEqual(
                        os.readlink(offload / "session/normal"), "sub/local.bin"
                    )

    def test_bare_repository_with_outside_worktree_keeps_selected_folder(self):
        for nested in (False, True):
            with self.subTest(nested=nested):
                base = self.tmp / str(nested)
                base.mkdir()
                seed = base / "seed"
                seed.mkdir()
                git(seed, "init", "-q")
                (seed / "source.txt").write_text("initial")
                git(seed, "add", "source.txt")
                git(seed, "commit", "-q", "-m", "initial")
                session = base / "session"
                bare = session / "bare" if nested else session
                git(base, "clone", "-q", "--bare", str(seed), str(bare))
                worktree = base / "outside"
                git(bare, "worktree", "add", "-q", "--detach", str(worktree), "HEAD")
                (worktree / "source.txt").write_text("unpublished")
                git(worktree, "add", "source.txt")
                git(worktree, "commit", "-q", "-m", "unpublished")
                make_tree(session, {}, old=True)
                out = base / "lidar"
                with mock.patch.object(dl, "pr_states", NO_PRS):
                    ok, why = dl.apply_step(
                        dl.Step(str(session), "lidar"),
                        str(out),
                        "",
                        log=lambda s: None,
                        snapshot=NOBODY,
                        links=[],
                    )
                self.assertFalse(ok)
                self.assertIn(str(worktree), why)
                self.assertTrue(bare.exists())
                self.assertFalse((out / "session").exists())
                self.assertEqual(
                    subprocess.check_output(
                        ["git", "show", "HEAD:source.txt"], cwd=worktree
                    ),
                    b"unpublished",
                )


class TwentyFifthReviewRegressionTests(Base):
    def test_reference_roots_are_absolute(self):
        cwd = os.getcwd()
        os.chdir(self.tmp)
        try:
            with mock.patch.dict(os.environ, {"DATA_LOGISTICS_REF_ROOTS": "roots:~/x"}):
                refs = dl.default_ref_roots([])
            plain = dl.default_ref_roots(["roots"])
        finally:
            os.chdir(cwd)
        self.assertEqual(refs, [str(self.tmp / "roots"), os.path.expanduser("~/x")])
        self.assertEqual(plain[0], str(self.tmp / "roots"))


class TwentySixthReviewRegressionTests(Base):
    def test_save_refuses_a_link_that_depends_on_the_checkout_path(self):
        work = self.repo_with_remote()
        os.symlink(work / "a.txt", work / "abs-link")
        with self.assertRaises(dl.WorkNotSaveable):
            dl.work_paths(str(work))
        os.remove(work / "abs-link")
        os.symlink("a.txt", work / "rel-link")  # relative inside: fine
        self.assertEqual(dl.work_paths(str(work)), ["rel-link"])

    def test_save_keeps_source_when_only_the_index_has_a_source_dependent_link(self):
        work = self.repo_with_remote()
        link = work / "staged-link"
        link.symlink_to(work / "a.txt")
        git(work, "add", "staged-link")
        link.unlink()
        link.write_text("the working version is not a symlink")
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("staged symlink", why)
        self.assertEqual(link.read_text(), "the working version is not a symlink")
        self.assertEqual(
            subprocess.check_output(["git", "show", ":staged-link"], cwd=work),
            os.fsencode(work / "a.txt"),
        )

    def test_save_accepts_an_internal_relative_link_in_the_index(self):
        work = self.repo_with_remote()
        link = work / "staged-link"
        link.symlink_to("a.txt")
        git(work, "add", "staged-link")
        link.unlink()
        link.write_text("regular working version")
        self.assertEqual(dl.work_paths(str(work)), ["staged-link"])

    def test_internal_lfs_storage_follows_the_copy(self):
        work = self.repo_with_remote()
        store = work / ".git/custom-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"payload")
        git(work, "config", "lfs.storage", str(store))
        make_tree(work, {}, old=True)
        self.assertEqual(dl.inner_lfs_storage(str(work)), [".git/config"])
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/wt").resolve()
        got = subprocess.run(
            ["git", "config", "--get", "lfs.storage"],
            cwd=copy,
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy / ".git/custom-lfs"))

    def check_ignored_bare_repository_refuses_removal(self, action, *, late=False):
        work = self.repo_with_remote()
        (work / ".git/info/exclude").write_text("scratch/\n")
        bare = work / "scratch/local.git"
        bare.parent.mkdir()
        initial = self.tmp / "temporary.git" if late else bare
        git(work, "clone", "-q", "--bare", str(work), str(initial))
        seed = self.tmp / "bare-seed"
        git(work, "clone", "-q", str(initial), str(seed))
        (seed / "unique.txt").write_text("only this bare store holds the commit")
        git(seed, "add", "unique.txt")
        git(seed, "commit", "-q", "-m", "unpublished history")
        git(seed, "push", "-q", "origin", "HEAD:refs/heads/private-history")
        # Remove the disposable publisher so the bare store is the only copy.
        shutil.rmtree(seed)
        make_tree(work, {}, old=True)
        self.assertFalse((initial / "worktrees").exists())
        checks = 0

        def snapshot():
            nonlocal checks
            checks += 1
            if late and checks == 2:
                initial.rename(bare)
            return NOBODY()

        self.assertFalse(
            subprocess.check_output(["git", "status", "--porcelain"], cwd=work)
        )
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), action),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=snapshot,
            )
        self.assertFalse(ok)
        self.assertIn("contains another git checkout", why)
        self.assertEqual(
            subprocess.check_output(
                ["git", "show", "private-history:unique.txt"], cwd=bare
            ),
            b"only this bare store holds the commit",
        )

    def test_delete_keeps_ignored_bare_repository_without_worktrees(self):
        self.check_ignored_bare_repository_refuses_removal("delete")

    def test_save_keeps_ignored_bare_repository_without_worktrees(self):
        self.check_ignored_bare_repository_refuses_removal("save")

    def test_delete_rechecks_late_ignored_bare_repository(self):
        self.check_ignored_bare_repository_refuses_removal("delete", late=True)

    def test_save_rechecks_late_ignored_bare_repository(self):
        self.check_ignored_bare_repository_refuses_removal("save", late=True)


class TwentyNinthReviewRegressionTests(Base):
    def test_separate_git_dir_pointer_follows_the_copy(self):
        session = self.tmp / "roots/session"
        repo = session / "repo"
        repo.mkdir(parents=True)
        git(repo, "init", "-q", "--separate-git-dir", str(session / "store"))
        (repo / "f.txt").write_text("f")
        git(repo, "add", "f.txt")
        git(repo, "commit", "-q", "-m", "f")
        make_tree(session, {}, old=True)
        self.assertEqual(dl.inner_worktrees(str(session)), [("repo", "store")])
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/session").resolve()
        top = subprocess.run(
            ["git", "rev-parse", "--path-format=absolute", "--git-dir"],
            cwd=copy / "repo",
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        self.assertEqual(os.path.realpath(top), str(copy / "store"))


class ThirtiethReviewRegressionTests(Base):
    def test_stale_tracking_ref_keeps_the_checkout(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("b")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "pushed then rewound")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        # Rewind the server's branch; the checkout's origin/main still names b.
        git(self.tmp / "remote.git", "update-ref", "refs/heads/main", "main~1")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.unpushed, 0)
        self.assertIn("stale", dl.stale_remote_refs(str(work)))
        make_tree(work, {}, old=True)
        for dest in ("save", "delete"):
            with mock.patch.object(dl, "pr_states", NO_PRS):
                ok, why = dl.apply_step(
                    dl.Step(str(work), dest, dl.asdict(g)),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                    links=[],
                )
            self.assertFalse(ok, dest)
            self.assertIn("stale", why)
        git(work, "fetch", "-q", "--prune")
        self.assertEqual(dl.stale_remote_refs(str(work)), "")

    def test_outside_separate_git_dir_pointer_keeps_the_store(self):
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        consumer = self.tmp / "consumer"
        consumer.mkdir()
        git(consumer, "init", "-q", "--separate-git-dir", str(session / "store"))
        links = dl.link_index([str(consumer)])
        self.assertIn(
            (str(consumer / ".git"), str((session / "store").resolve())), links
        )
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=links,
            )
        self.assertFalse(ok)
        self.assertIn("consumer/.git", why)
        self.assertTrue(session.exists())

    def test_direct_cached_remote_head_cannot_hide_an_unpublished_tip(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("unpublished")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "unpublished")
        git(work, "update-ref", "--no-deref", "refs/remotes/origin/HEAD", "HEAD")
        self.assertEqual(dl.git_info(str(work), NO_PRS).unpushed, 0)
        self.assertIn("stale", dl.stale_remote_refs(str(work)))

    def test_save_rechecks_remote_tip_just_before_removal(self):
        work = self.repo_with_remote()
        (work / "b.txt").write_text("b")
        git(work, "add", "b.txt")
        git(work, "commit", "-q", "-m", "pushed then rewound")
        git(work, "push", "-q", "origin", "HEAD:main")
        make_tree(work, {}, old=True)
        calls = 0

        def snapshot():
            nonlocal calls
            calls += 1
            if calls == 2:
                git(self.tmp / "remote.git", "update-ref", "refs/heads/main", "main~1")
            return NOBODY()

        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=snapshot,
            )
        self.assertFalse(ok)
        self.assertIn("stale", why)
        self.assertEqual(
            subprocess.check_output(
                ["git", "show", "refs/remotes/origin/main:b.txt"], cwd=work
            ),
            b"b",
        )

    def test_outside_git_pointer_through_source_symlink_keeps_source(self):
        root = self.tmp / "roots"
        session = root / "session"
        consumer = root / "consumer"
        supplier = self.tmp / "store"
        for folder in (session, consumer):
            folder.mkdir(parents=True)
        git(consumer, "init", "-q", "--separate-git-dir", str(supplier))
        (session / "alias").symlink_to(supplier)
        (consumer / ".git").write_text("gitdir: ../session/alias\n")
        git(consumer, "status")
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=dl.link_index([str(root)]),
                relink=lambda: dl.link_index([str(root)]),
            )
        self.assertFalse(ok)
        self.assertIn("consumer/.git", why)
        git(consumer, "status")


class FormatTests(unittest.TestCase):
    def test_ignored_status(self):
        self.assertTrue(dl.ignored_status("?? web/node_modules"))
        self.assertTrue(dl.ignored_status("?? .claude/launch.json"))
        self.assertFalse(dl.ignored_status("?? node_modules_notes.md"))
        self.assertFalse(dl.ignored_status(" M web/package.json"))

    def test_human_and_age(self):
        self.assertEqual(dl.human(512), "512B")
        self.assertEqual(dl.human(3 << 30), "3.0G")
        self.assertEqual(dl.age(90061), "1d")
        self.assertEqual(dl.age(7200), "2h")


class ThirtyFirstReviewRegressionTests(Base):
    def test_attribute_on_clean_tracked_file_keeps_the_checkout(self):
        work = self.repo_with_remote()
        tracked = dl.run(["git", "ls-files"], cwd=str(work))[1].split()[0]
        set_xattr(str(work / tracked), "user.evidence", b"only copy")
        g = dl.git_info(str(work), NO_PRS)
        self.assertFalse(g.dirty)
        self.assertIn("user.evidence", dl.tracked_attrs(str(work)))
        make_tree(work, {}, old=True)
        for dest in ("save", "delete"):
            with mock.patch.object(dl, "pr_states", NO_PRS):
                ok, why = dl.apply_step(
                    dl.Step(str(work), dest, dl.asdict(g)),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                    links=[],
                )
            self.assertFalse(ok, dest)
            self.assertIn("user.evidence", why)
        self.assertTrue((work / tracked).exists())

    def test_attribute_on_untracked_folder_refuses_save(self):
        work = self.repo_with_remote()
        folder = work / "new-evidence"
        folder.mkdir()
        (folder / "measurement").write_text("m")
        set_xattr(str(folder), "user.evidence", b"only copy")
        with self.assertRaises(dl.WorkNotSaveable) as e:
            dl.work_paths(str(work))
        self.assertIn(
            "new-evidence has extended attribute user.evidence", str(e.exception)
        )

    def test_bare_store_lfs_storage_follows_the_copy(self):
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        bare = session / "recordings.git"
        git(session, "init", "-q", "--bare", str(bare))
        store = bare / "lfs-store"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"payload")
        git(bare, "config", "lfs.storage", str(store))
        self.assertEqual(dl.inner_lfs_storage(str(session)), ["recordings.git/config"])
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/session/recordings.git").resolve()
        got = subprocess.run(
            ["git", "config", "--file", str(copy / "config"), "--get", "lfs.storage"],
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy / "lfs-store"))
        self.assertTrue((copy / "lfs-store/objects/ab/x").exists())

    def test_shared_clone_with_separate_git_dir_keeps_the_lender(self):
        roots = self.tmp / "roots"
        lender = self.repo_with_remote()
        consumer = roots / "consumer"
        roots.mkdir(exist_ok=True)
        git(
            self.tmp,
            "clone",
            "-q",
            "--shared",
            "--separate-git-dir",
            str(self.tmp / "elsewhere.git"),
            str(lender),
            str(consumer),
        )
        links = dl.link_index([str(roots)])
        objects = str((lender / ".git/objects").resolve())
        self.assertIn(objects, [t for _, t in links])
        make_tree(lender, {}, old=True)
        g = dl.asdict(dl.git_info(str(lender), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(lender), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=links,
            )
        self.assertFalse(ok)
        self.assertIn("alternates", why)
        self.assertTrue(lender.exists())

    def test_outward_relative_lfs_storage_keeps_its_store(self):
        work = self.repo_with_remote()
        store = self.tmp / "storage"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"payload")
        rel = os.path.relpath(store, work / ".git")
        git(work, "config", "lfs.storage", rel)
        self.assertEqual(dl.inner_lfs_storage(str(work)), [".git/config"])
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "offload/lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "offload/lidar/wt").resolve()
        got = subprocess.run(
            ["git", "config", "--get", "lfs.storage"],
            cwd=copy,
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(store.resolve()))

    def test_inward_relative_lfs_storage_follows_the_copy(self):
        work = self.repo_with_remote()
        git(work, "config", "lfs.storage", "custom-lfs")
        self.assertEqual(dl.inner_lfs_storage(str(work)), [])

    def test_outside_lfs_storage_consumer_keeps_the_store(self):
        supplier = self.tmp / "roots/session"
        (supplier / "lfs/objects/ab").mkdir(parents=True)
        (supplier / "lfs/objects/ab/x").write_bytes(b"payload")
        consumer = self.tmp / "roots/consumer"
        consumer.mkdir()
        git(consumer, "init", "-q")
        git(consumer, "config", "lfs.storage", str(supplier / "lfs"))
        links = dl.link_index([str(self.tmp / "roots")])
        self.assertIn(
            (str(consumer / ".git/config"), str((supplier / "lfs").resolve())), links
        )
        make_tree(supplier, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(supplier), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=links,
            )
        self.assertFalse(ok)
        self.assertIn("consumer/.git/config", why)
        self.assertTrue(supplier.exists())


class LfsIndirectReferenceRegressionTests(Base):
    def test_external_lfs_configuration_through_source_link_keeps_source(self):
        for relative in (False, True):
            with self.subTest(relative=relative):
                root = self.tmp / str(relative)
                source, consumer = root / "session", root / "consumer"
                store = self.tmp / f"payload-store-{relative}"
                source.mkdir(parents=True)
                consumer.mkdir()
                make_tree(store, {"objects/ab/cd/payload": b"LFS data"})
                git(consumer, "init", "-q")
                alias = source / "alias"
                alias.symlink_to(store)
                value = (
                    os.path.relpath(alias, consumer / ".git")
                    if relative
                    else str(alias)
                )
                git(consumer, "config", "lfs.storage", value)
                make_tree(source, {}, old=True)
                step = dl.Step(str(source), "lidar")
                with mock.patch.object(dl, "pr_states", NO_PRS):
                    [(_, ok, why)] = dl.apply_plan(
                        [step],
                        str(root / "offload"),
                        "",
                        log=lambda s: None,
                        snapshot=NOBODY,
                        ref_roots=[str(root)],
                    )
                self.assertFalse(ok)
                self.assertIn("consumer/.git/config", why)
                self.assertEqual(
                    (alias / "objects/ab/cd/payload").read_bytes(), b"LFS data"
                )

    def test_lfs_symlink_inside_outside_git_dir_keeps_the_store(self):
        supplier = self.tmp / "roots/session"
        (supplier / "lfs/objects").mkdir(parents=True)
        (supplier / "lfs/objects/payload").write_bytes(b"payload")
        consumer = self.tmp / "roots/consumer"
        consumer.mkdir()
        git(consumer, "init", "-q")
        (consumer / ".git/lfs").symlink_to(supplier / "lfs")
        links = dl.link_index([str(self.tmp / "roots")])
        self.assertIn(
            (str(consumer / ".git/lfs"), str((supplier / "lfs").resolve())), links
        )
        make_tree(supplier, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(supplier), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=links,
            )
        self.assertFalse(ok)
        self.assertIn("consumer/.git/lfs", why)
        self.assertTrue(supplier.exists())

    def test_absolute_core_worktree_follows_the_copy(self):
        work = self.repo_with_remote()
        git(work, "config", "core.worktree", str(work.resolve()))
        self.assertEqual(dl.inner_core_worktree(str(work)), [".git/config"])
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/wt").resolve()
        p = subprocess.run(
            ["git", "status", "--porcelain"], cwd=copy, capture_output=True, text=True
        )
        self.assertEqual(p.returncode, 0, p.stderr)
        got = subprocess.run(
            ["git", "config", "--get", "core.worktree"],
            cwd=copy,
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy))

    def test_hidden_executable_bit_change_keeps_the_checkout(self):
        work = self.repo_with_remote()
        git(work, "config", "core.filemode", "false")
        os.chmod(work / "a.txt", 0o755)
        g = dl.git_info(str(work), NO_PRS)
        self.assertFalse(g.dirty)
        make_tree(work, {}, old=True)
        for dest in ("save", "delete"):
            with mock.patch.object(dl, "pr_states", NO_PRS):
                ok, why = dl.apply_step(
                    dl.Step(str(work), dest, dl.asdict(g)),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                    links=[],
                )
            self.assertFalse(ok, dest)
            self.assertIn("core.filemode", why)
        self.assertTrue(work.exists())


class LfsIncludedConfigRegressionTests(Base):
    def test_external_lfs_include_keeps_supplier_and_bridge_config(self):
        for conditional, include_in_supplier in (
            (False, False),
            (True, False),
            (True, True),
        ):
            with self.subTest(
                conditional=conditional, include_in_supplier=include_in_supplier
            ):
                base = self.tmp / f"{conditional}-{include_in_supplier}"
                root = base / "roots"
                supplier, consumer = root / "session", root / "consumer"
                for p in (supplier, consumer):
                    p.mkdir(parents=True)
                git(consumer, "init", "-q")
                admin = consumer / ".git"
                payloads = (
                    base / "external-lfs" if include_in_supplier else supplier / "lfs"
                )
                make_tree(payloads, {"objects/ab/cd/payload": b"LFS evidence"})
                final = base / "lfs.cfg"
                git(
                    consumer,
                    "config",
                    "--file",
                    str(final),
                    "lfs.storage",
                    str(payloads),
                )
                if include_in_supplier:
                    bridge = supplier / "bridge.cfg"
                    git(
                        consumer,
                        "config",
                        "--file",
                        str(bridge),
                        "include.path",
                        str(final),
                    )
                    include = bridge
                else:
                    include = final
                key = (
                    f"includeIf.gitdir:{admin}.path" if conditional else "include.path"
                )
                git(consumer, "config", key, str(include))
                self.assertEqual(
                    subprocess.check_output(
                        ["git", "config", "--includes", "--get", "lfs.storage"],
                        cwd=consumer,
                        text=True,
                    ).rstrip("\n"),
                    str(payloads),
                )
                make_tree(supplier, {}, old=True)
                step = dl.Step(str(supplier), "lidar")
                with mock.patch.object(dl, "pr_states", NO_PRS):
                    [(_, ok, why)] = dl.apply_plan(
                        [step],
                        str(base / "offload"),
                        "",
                        log=lambda s: None,
                        snapshot=NOBODY,
                        ref_roots=[str(root)],
                    )
                self.assertFalse(ok)
                self.assertIn("consumer/.git/config", why)
                self.assertTrue(include.exists())
                self.assertEqual(
                    (payloads / "objects/ab/cd/payload").read_bytes(), b"LFS evidence"
                )

    def test_included_internal_lfs_storage_follows_the_copy(self):
        work = self.repo_with_remote()
        store = work / ".git/custom-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"payload")
        (work / ".git/lfs.inc").write_text(f"[lfs]\n\tstorage = {store}\n")
        git(work, "config", "include.path", "lfs.inc")
        self.assertEqual(dl.inner_lfs_storage(str(work)), [".git/config"])
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/wt").resolve()
        got = subprocess.run(
            ["git", "config", "--get", "lfs.storage"],
            cwd=copy,
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy / ".git/custom-lfs"))

    def test_gitdir_conditional_relative_lfs_survives_real_relocation(self):
        work = self.repo_with_remote()
        git_dir = work.resolve() / ".git"
        store = git_dir / "custom-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"conditional payload")
        (git_dir / "lfs.inc").write_text("[lfs]\n\tstorage = custom-lfs\n")
        git(work, "config", f"includeIf.gitdir:{git_dir}.path", "lfs.inc")
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(work.exists())
        copy = (self.tmp / "lidar/wt").resolve()
        value = subprocess.check_output(
            ["git", "config", "--get", "lfs.storage"], cwd=copy, text=True
        ).strip()
        self.assertEqual(Path(value), copy / ".git/custom-lfs")
        self.assertEqual(
            (Path(value) / "objects/ab/x").read_bytes(), b"conditional payload"
        )


class TwentySecondReviewRegressionTests(Base):
    def apply(self, src, action, git_state=None):
        with mock.patch.object(dl, "pr_states", NO_PRS):
            return dl.apply_step(
                dl.Step(str(src), action, git_state),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )

    def test_lightweight_noncommit_tags_block_save_and_delete(self):
        work = self.repo_with_remote()
        object_id = (
            subprocess.check_output(
                ["git", "hash-object", "-w", "--stdin"],
                cwd=work,
                input=b"only local",
            )
            .decode()
            .strip()
        )
        git(work, "tag", "blob-only", object_id)
        git(work, "tag", "tree-only", "HEAD^{tree}")
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        self.assertEqual((g["unpushed"], g["unpushed_tags"]), (0, 2))
        for action in ("save", "delete"):
            with self.subTest(action=action):
                ok, why = self.apply(work, action, g)
                self.assertFalse(ok)
                self.assertIn("non-commit", why)
                self.assertTrue(work.exists())
        git(work, "push", "-q", "origin", "blob-only", "tree-only")
        self.assertEqual(dl.unpublished_tags(str(work)), 0)

    def test_initialized_submodule_move_keeps_lfs_and_avoids_inspection_writes(self):
        sub_src = self.tmp / "subsrc"
        sub_src.mkdir()
        git(sub_src, "init", "-q")
        (sub_src / "s.txt").write_text("s")
        git(sub_src, "add", "s.txt")
        git(sub_src, "commit", "-q", "-m", "s")
        work = self.repo_with_remote()
        git(
            work,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(sub_src),
            "module",
        )
        git(work, "commit", "-q", "-m", "module")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        store = work / "payloads"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"submodule payload")
        git(work / "module", "config", "lfs.storage", str(store))
        cache = work / ".git/modules/module"
        self.assertEqual(
            dl.inner_lfs_storage(str(work)), [".git/modules/module/config"]
        )
        make_tree(work, {}, old=True)
        before = cache.stat().st_mtime_ns
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        self.assertEqual(cache.stat().st_mtime_ns, before)
        ok, why = self.apply(work, "lidar", g)
        self.assertTrue(ok, why)
        self.assertFalse(work.exists())
        copy = (self.tmp / "lidar/wt").resolve()
        value = subprocess.check_output(
            ["git", "config", "--get", "lfs.storage"],
            cwd=copy / "module",
            text=True,
        ).strip()
        self.assertEqual(Path(value), copy / "payloads")
        self.assertEqual(
            (Path(value) / "objects/ab/x").read_bytes(), b"submodule payload"
        )


class RetainedModuleReferenceRegressionTests(Base):
    def test_deinitialised_submodule_borrowing_keeps_the_lender(self):
        lender = self.tmp / "roots/session/lender"
        lender.mkdir(parents=True)
        git(lender, "init", "-q")
        (lender / "s.txt").write_text("s")
        git(lender, "add", "s.txt")
        git(lender, "commit", "-q", "-m", "s")
        consumer = self.tmp / "roots/consumer"
        consumer.mkdir()
        git(consumer, "init", "-q")
        git(
            consumer,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            "--reference",
            str(lender),
            str(lender),
            "module",
        )
        git(consumer, "submodule", "deinit", "-q", "-f", "module")
        alt = consumer / ".git/modules/module/objects/info/alternates"
        self.assertTrue(alt.exists())
        links = dl.link_index([str(self.tmp / "roots")])
        self.assertIn(str(alt), [p for p, _ in links])
        session = self.tmp / "roots/session"
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=links,
            )
        self.assertFalse(ok)
        # The consumer's submodule URL names the lender too, and may be listed first.
        self.assertIn("referenced by", why)
        self.assertTrue(lender.exists())
        no_url = [(p, t) for p, t in links if not p.endswith("consumer/.git")]
        self.assertIn(str(alt), [p for p, _ in no_url])

    def test_deinitialised_submodule_lfs_storage_follows_the_copy(self):
        sub_src = self.tmp / "subsrc"
        sub_src.mkdir()
        git(sub_src, "init", "-q")
        (sub_src / "s.txt").write_text("s")
        git(sub_src, "add", "s.txt")
        git(sub_src, "commit", "-q", "-m", "s")
        work = self.repo_with_remote()
        git(
            work,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(sub_src),
            "module",
        )
        module_git = (work / ".git/modules/module").resolve()
        store = module_git / "custom-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"payload")
        git(work / "module", "config", "lfs.storage", str(store))
        git(work, "submodule", "deinit", "-q", "-f", "module")
        self.assertIn(".git/modules/module/config", dl.inner_lfs_storage(str(work)))
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/wt").resolve()
        dest = str(copy / ".git/modules/module/config")
        got = subprocess.run(
            ["git", "config", "--file", dest, "--get", "lfs.storage"],
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy / ".git/modules/module/custom-lfs"))


class IncludeRelocationRegressionTests(Base):
    def test_absolute_internal_include_follows_the_copy(self):
        work = self.repo_with_remote()
        extra = work / ".git/extra.inc"
        extra.write_text('[remote "mirror"]\n\turl = https://example.invalid/m.git\n')
        git(work, "config", "include.path", str(extra.resolve()))
        self.assertEqual(
            dl.inner_includes(str(work)),
            [(".git/config", "include.path", str(extra.resolve()))],
        )
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/wt").resolve()
        got = subprocess.run(
            ["git", "config", "--get", "include.path"],
            cwd=copy,
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy / ".git/extra.inc"))
        url = subprocess.run(
            ["git", "config", "--get", "remote.mirror.url"],
            cwd=copy,
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(url, "https://example.invalid/m.git")

    def test_relative_internal_include_needs_no_repair(self):
        work = self.repo_with_remote()
        (work / ".git/extra.inc").write_text("[core]\n\tautocrlf = false\n")
        git(work, "config", "include.path", "extra.inc")
        self.assertEqual(dl.inner_includes(str(work)), [])

    def test_source_only_conditional_include_keeps_original_remote_config(self):
        work = self.repo_with_remote()
        admin = work.resolve() / ".git"
        git(work, "config", "--remove-section", "remote.origin")
        remote = self.tmp / "remote.git"
        (admin / "remote.inc").write_text(f'[remote "origin"]\n url = {remote}\n')
        (admin / "bridge.inc").write_text(
            f"[include]\n path = {admin / 'remote.inc'}\n"
        )
        git(work, "config", f"includeIf.gitdir:{admin}.path", str(admin / "bridge.inc"))
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok)
        self.assertIn("effective Git config changes", why)
        self.assertTrue(work.exists())
        got = subprocess.check_output(
            ["git", "remote", "get-url", "origin"], cwd=work, text=True
        ).strip()
        self.assertEqual(got, str(remote))


class IncomingIncludeRegressionTests(Base):
    def test_outside_include_of_a_file_in_the_folder_keeps_it(self):
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        settings = session / "settings.gitconfig"
        settings.write_text('[remote "origin"]\n\turl = https://example.invalid/r\n')
        consumer = self.tmp / "roots/consumer"
        consumer.mkdir()
        git(consumer, "init", "-q")
        git(consumer, "config", "include.path", str(settings))
        links = dl.link_index([str(self.tmp / "roots")])
        self.assertIn(str(settings.resolve()), [t for _, t in links])
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=links,
            )
        self.assertFalse(ok)
        self.assertIn("consumer/.git/config", why)
        self.assertTrue(settings.exists())


class WorktreeConfigRegressionTests(Base):
    def test_worktree_scoped_lfs_storage_follows_the_copy(self):
        work = self.repo_with_remote()
        store = work / ".git/custom-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"payload")
        git(work, "config", "extensions.worktreeConfig", "true")
        git(work, "config", "--worktree", "lfs.storage", str(store.resolve()))
        self.assertEqual(dl.inner_lfs_storage(str(work)), [".git/config"])
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/wt").resolve()
        got = subprocess.run(
            ["git", "config", "--get", "lfs.storage"],
            cwd=copy,
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy / ".git/custom-lfs"))

    def test_embedded_linked_worktree_lfs_uses_its_own_config(self):
        work = self.repo_with_remote()
        session = work.parent
        linked = session / "side"
        git(work, "worktree", "add", "--detach", str(linked), "HEAD")
        git(work, "config", "extensions.worktreeConfig", "true")
        store = session / "linked-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"linked worktree payload")
        git(linked, "config", "--worktree", "lfs.storage", str(store))
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        self.assertFalse(session.exists())
        copy = self.tmp / "lidar/roots"
        value = subprocess.check_output(
            ["git", "config", "--get", "lfs.storage"], cwd=copy / "side", text=True
        ).strip()
        self.assertEqual(Path(value), copy / "linked-lfs")
        self.assertEqual(
            (Path(value) / "objects/ab/x").read_bytes(), b"linked worktree payload"
        )
        if shutil.which("git-lfs"):
            env = subprocess.check_output(
                ["git", "lfs", "env"], cwd=copy / "side", text=True
            )
            self.assertIn(f"LocalMediaDir={value}/objects\n", env)


class WorktreeConfigIncludeRegressionTests(Base):
    def relocate_worktree_include(self, linked: bool, conditional: bool):
        main = self.repo_with_remote()
        git(main, "config", "extensions.worktreeConfig", "true")
        if linked:
            session, work = main.parent, main.parent / "side"
            git(main, "worktree", "add", "--detach", str(work), "HEAD")
        else:
            session = work = main
        admin = Path(
            subprocess.check_output(
                ["git", "rev-parse", "--path-format=absolute", "--git-dir"],
                cwd=work,
                text=True,
            ).strip()
        )
        git(main, "config", "--remove-section", "remote.origin")
        include = admin / "remote.inc"
        remote = self.tmp / "remote.git"
        include.write_text(f'[remote "origin"]\n url = {remote}\n')
        key = f"includeIf.gitdir:{admin}.path" if conditional else "include.path"
        git(work, "config", "--worktree", key, str(include))
        make_tree(session, {}, old=True)
        g = None if linked else dl.asdict(dl.git_info(str(session), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        if conditional:
            self.assertFalse(ok)
            self.assertIn("effective Git config changes", why)
            self.assertTrue(session.exists())
            dest = work
        else:
            self.assertTrue(ok, why)
            self.assertFalse(session.exists())
            dest = self.tmp / "lidar" / session.name / work.relative_to(session)
        url = subprocess.check_output(
            ["git", "remote", "get-url", "origin"], cwd=dest, text=True
        )
        self.assertEqual(url.strip(), str(remote))

    def test_ordinary_worktree_relative_to_moved_absolute_include(self):
        self.relocate_worktree_include(linked=False, conditional=False)

    def test_embedded_linked_worktree_absolute_include(self):
        self.relocate_worktree_include(linked=True, conditional=False)

    def test_embedded_linked_worktree_source_only_conditional_include(self):
        self.relocate_worktree_include(linked=True, conditional=True)


class SharedConfigRepairRegressionTests(Base):
    def test_symlinked_config_is_not_repaired_through(self):
        work = self.repo_with_remote()
        outside = self.tmp / "shared-config"
        shutil.move(str(work / ".git/config"), outside)
        os.symlink(outside, work / ".git/config")
        git(work, "config", "core.worktree", str(work.resolve()))
        before = outside.read_text()
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertFalse(ok)
        self.assertIn("link to", why)
        self.assertEqual(outside.read_text(), before)
        self.assertTrue(work.exists())


class GlobalLfsStorageRegressionTests(Base):
    def test_global_lfs_storage_inside_the_checkout_follows_the_copy(self):
        work = self.repo_with_remote()
        store = work / ".git/custom-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"payload")
        user_cfg = self.tmp / "user.gitconfig"
        user_cfg.write_text(f"[lfs]\n\tstorage = {store.resolve()}\n")
        with mock.patch.dict(os.environ, {"GIT_CONFIG_GLOBAL": str(user_cfg)}):
            self.assertEqual(dl.inner_lfs_storage(str(work)), [".git/config"])
            make_tree(work, {}, old=True)
            g = dl.asdict(dl.git_info(str(work), NO_PRS))
            with mock.patch.object(dl, "pr_states", NO_PRS):
                ok, why = dl.apply_step(
                    dl.Step(str(work), "lidar", g),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                    links=[],
                )
            self.assertTrue(ok, why)
            copy = (self.tmp / "lidar/wt").resolve()
            got = subprocess.run(
                ["git", "config", "--get", "lfs.storage"],
                cwd=copy,
                capture_output=True,
                text=True,
            ).stdout.strip()
        self.assertEqual(got, str(copy / ".git/custom-lfs"))


class LinkedRetentionAndPrivateArchiveTests(Base):
    def test_retained_module_in_linked_admin_blocks_save_and_delete(self):
        main = self.repo_with_remote()
        work = self.tmp / "roots/side"
        git(main, "worktree", "add", "--detach", str(work), "HEAD")
        mod = main / ".git/worktrees/side/modules/deinitialized"
        git(self.tmp, "init", "--bare", str(mod))
        payload = (
            subprocess.check_output(
                ["git", "--git-dir", str(mod), "hash-object", "-w", "--stdin"],
                input=b"retained unpublished module object",
            )
            .decode()
            .strip()
        )
        make_tree(work, {}, old=True)
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.submodules, 1)
        for action in ("save", "delete", "lidar"):
            with self.subTest(action=action), mock.patch.object(
                dl, "pr_states", NO_PRS
            ):
                ok, why = dl.apply_step(
                    dl.Step(str(work), action, dl.asdict(g)),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                )
                self.assertFalse(ok)
                self.assertIn("submodule", why)
                self.assertTrue(work.exists())
                git(self.tmp, "--git-dir", str(mod), "cat-file", "-e", payload)

    def test_save_work_is_private_and_never_reuses_existing_output(self):
        work = self.repo_with_remote()
        private = work / "owner-only"
        private.write_bytes(b"private contents")
        private.chmod(0o600)
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        safe = self.tmp / "archive/safe.work"
        existing = self.tmp / "archive/existing.work"
        existing.mkdir(parents=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why, _ = dl.save_work(str(work), g, str(existing), log=lambda s: None)
            self.assertFalse(ok, why)
            self.assertEqual(list(existing.iterdir()), [])
            old_umask = os.umask(0o022)
            try:
                ok, why, _ = dl.save_work(str(work), g, str(safe), log=lambda s: None)
            finally:
                os.umask(old_umask)
        self.assertTrue(ok, why)
        self.assertEqual(safe.stat().st_mode & 0o777, 0o700)
        self.assertTrue((safe / "files.tar").exists())


class ExternalConfigAndHooksTests(Base):
    def move(self, work):
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            return dl.apply_step(
                dl.Step(str(work), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )

    def test_global_gitdir_condition_cannot_silently_drop_remote(self):
        work = self.repo_with_remote()
        git(work, "config", "--remove-section", "remote.origin")
        repo_cfg, global_cfg = self.tmp / "remote.inc", self.tmp / "global.cfg"
        repo_cfg.write_text(f'[remote "origin"]\n url = {self.tmp / "remote.git"}\n')
        global_cfg.write_text(
            f'[includeIf "gitdir:{work / ".git"}"]\n path = {repo_cfg}\n'
        )
        expected = global_cfg.read_bytes()
        with mock.patch.dict(os.environ, {"GIT_CONFIG_GLOBAL": str(global_cfg)}):
            ok, why = self.move(work)
        self.assertFalse(ok, why)
        self.assertIn("effective Git config changes", why)
        self.assertTrue(work.exists())
        self.assertEqual(global_cfg.read_bytes(), expected)

    def test_global_gitdir_relative_lfs_is_pinned_in_the_copy(self):
        work = self.repo_with_remote()
        store = work / ".git/private-lfs"
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"conditional payload")
        repo_cfg, global_cfg = self.tmp / "lfs.inc", self.tmp / "global.cfg"
        repo_cfg.write_text("[lfs]\n storage = private-lfs\n")
        global_cfg.write_text(
            f'[includeIf "gitdir:{work / ".git"}"]\n path = {repo_cfg}\n'
        )
        expected = global_cfg.read_bytes()
        with mock.patch.dict(os.environ, {"GIT_CONFIG_GLOBAL": str(global_cfg)}):
            ok, why = self.move(work)
            self.assertTrue(ok, why)
            self.assertFalse(work.exists())
            copy = self.tmp / "lidar/wt"
            value = subprocess.check_output(
                ["git", "config", "--get", "lfs.storage"], cwd=copy, text=True
            ).strip()
        self.assertEqual(Path(value), copy / ".git/private-lfs")
        self.assertEqual(
            (Path(value) / "objects/ab/x").read_bytes(), b"conditional payload"
        )
        self.assertEqual(global_cfg.read_bytes(), expected)

    def test_absolute_internal_hooks_path_keeps_source(self):
        work = self.repo_with_remote()
        hook = work / ".private-hooks/pre-commit"
        hook.parent.mkdir()
        hook.write_text("#!/bin/sh\nexit 1\n")
        hook.chmod(0o700)
        git(work, "config", "core.hooksPath", str(hook.parent))
        ok, why = self.move(work)
        self.assertFalse(ok, why)
        self.assertIn("core.hooksPath", why)
        self.assertTrue(hook.exists())


class FortyThirdReviewRegressionTests(Base):
    def test_packed_archive_is_private(self):
        src = self.tmp / "src"
        make_tree(src, {"secret.txt": b"private"})
        out = self.tmp / "out.tar"
        old = os.umask(0o022)
        try:
            dl.pack(str(src), str(out), "src")
        finally:
            os.umask(old)
        self.assertEqual(stat.S_IMODE(os.lstat(out).st_mode), 0o600)

    def test_internal_remote_url_follows_the_copy(self):
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        bare = session / "remote.git"
        git(session, "init", "-q", "--bare", str(bare))
        consumer = session / "consumer"
        git(session, "clone", "-q", str(bare.resolve()), str(consumer))
        self.assertEqual(
            [r[:3] for r in dl.inner_remote_urls(str(session))],
            [("consumer/.git/config", "remote.origin.url", str(bare.resolve()))],
        )
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/session").resolve()
        got = subprocess.run(
            ["git", "config", "--get", "remote.origin.url"],
            cwd=copy / "consumer",
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy / "remote.git"))
        fetch = subprocess.run(
            ["git", "fetch", "-q"],
            cwd=copy / "consumer",
            capture_output=True,
            text=True,
        )
        self.assertEqual(fetch.returncode, 0, fetch.stderr)


class IncludedRemoteUrlRegressionTests(Base):
    def test_included_internal_remote_url_follows_the_copy(self):
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        bare = session / "remote.git"
        git(session, "init", "-q", "--bare", str(bare))
        consumer = session / "consumer"
        git(session, "clone", "-q", str(bare.resolve()), str(consumer))
        git(consumer, "config", "--unset", "remote.origin.url")
        (consumer / ".git/remote.inc").write_text(
            f'[remote "origin"]\n\turl = {bare.resolve()}\n'
        )
        git(consumer, "config", "include.path", "remote.inc")
        self.assertEqual(
            [r[:3] for r in dl.inner_remote_urls(str(session))],
            [("consumer/.git/remote.inc", "remote.origin.url", str(bare.resolve()))],
        )
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "lidar/session").resolve()
        fetch = subprocess.run(
            ["git", "fetch", "-q"],
            cwd=copy / "consumer",
            capture_output=True,
            text=True,
        )
        self.assertEqual(fetch.returncode, 0, fetch.stderr)
        got = subprocess.run(
            ["git", "config", "--get", "remote.origin.url"],
            cwd=copy / "consumer",
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(got, str(copy / "remote.git"))


class RelativeRemoteUrlRegressionTests(Base):
    def test_outward_relative_remote_keeps_its_target(self):
        session = self.repo_with_remote("session")  # remote at tmp/remote.git
        git(session, "config", "remote.origin.url", "../../remote.git")
        self.assertEqual(
            [r[:3] for r in dl.inner_remote_urls(str(session))],
            [(".git/config", "remote.origin.url", "../../remote.git")],
        )
        make_tree(session, {}, old=True)
        g = dl.asdict(dl.git_info(str(session), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar", g),
                str(self.tmp / "volume/offload"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        copy = (self.tmp / "volume/offload/session").resolve()
        p = subprocess.run(
            ["git", "ls-remote", "origin"], cwd=copy, capture_output=True, text=True
        )
        self.assertEqual(p.returncode, 0, p.stderr)

    def test_inward_relative_remote_needs_no_repair(self):
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        git(session, "init", "-q", "--bare", str(session / "remote.git"))
        git(session, "clone", "-q", str(session / "remote.git"), str(session / "c"))
        git(session / "c", "config", "remote.origin.url", "../remote.git")
        self.assertEqual(dl.inner_remote_urls(str(session)), [])


class EffectiveLocalRemoteAndPrivateBundleTests(Base):
    def test_relative_remote_checked_in_linked_context(self):
        main = self.repo_with_remote()
        session = main.parent
        side = session / "nested/side"
        git(main, "worktree", "add", "--detach", str(side), "HEAD")
        git(session, "init", "--bare", str(session / "remote.git"))
        git(main, "remote", "set-url", "origin", "../../remote.git")
        refs = ["git", "ls-remote", "origin", "refs/heads/main"]
        self.assertTrue(subprocess.check_output(refs, cwd=main))
        self.assertFalse(subprocess.check_output(refs, cwd=side))
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok, why)
        self.assertIn("effective local Git remote", why)
        self.assertTrue(session.exists())

    def test_relative_submodule_remote_checked_from_working_directory(self):
        main = self.repo_with_remote()
        upstream = self.tmp / "sub-upstream"
        upstream.mkdir()
        git(upstream, "init")
        git(upstream, "commit", "--allow-empty", "-m", "submodule")
        git(
            main,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            str(upstream),
            "nested/module",
        )
        git(main, "commit", "-m", "submodule")
        module = main / "nested/module"
        git(module, "remote", "set-url", "origin", "../../../../sub-upstream")
        refs = ["git", "ls-remote", "origin", "HEAD"]
        self.assertTrue(subprocess.check_output(refs, cwd=module))
        make_tree(main, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(main), "lidar"),
                str(self.tmp / "offload/lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok, why)
        self.assertIn("effective local Git remote", why)
        self.assertTrue(main.exists())

    def test_linked_bundle_is_private_before_creation_and_publication(self):
        main = self.repo_with_remote()
        side = self.tmp / "roots/side"
        git(main, "worktree", "add", "--detach", str(side), "HEAD")
        git(side, "commit", "--allow-empty", "-m", "unpushed work")
        final = self.tmp / "offload/side.unpushed.bundle"
        original = dl._create_verified_bundle

        def check_staging(src, refs, staged):
            self.assertEqual(Path(staged).parent.stat().st_mode & 0o777, 0o700)
            self.assertFalse(final.exists())
            return original(src, refs, staged)

        old_umask = os.umask(0o022)
        try:
            with mock.patch.object(dl, "_create_verified_bundle", check_staging):
                count, why = dl.bundle_unpushed(
                    str(side), dl.unpushed_refs(True), str(final)
                )
        finally:
            os.umask(old_umask)
        self.assertEqual((count, why), (1, ""))
        self.assertEqual(final.stat().st_mode & 0o777, 0o600)
        self.assertTrue(dl.pack_is_whole(str(side), str(final)))


class FortySeventhReviewRegressionTests(Base):
    def test_pack_never_writes_through_an_existing_part_link(self):
        src = self.tmp / "src"
        make_tree(src, {"a.txt": b"a"})
        victim = self.tmp / "victim.txt"
        victim.write_text("keep me")
        out = self.tmp / "out.tar"
        os.symlink(victim, str(out) + ".part")
        dl.pack(str(src), str(out), "src")
        self.assertEqual(victim.read_text(), "keep me")
        self.assertEqual(stat.S_IMODE(os.lstat(out).st_mode), 0o600)
        self.assertIn("src/a.txt", dl.tar_manifest(str(out)))

    def test_lfs_storage_with_trailing_space_is_checked_exactly(self):
        work = self.repo_with_remote()
        store = work / ".git/custom-lfs "
        (store / "objects/ab").mkdir(parents=True)
        (store / "objects/ab/x").write_bytes(b"payload")
        git(work, "config", "lfs.storage", "custom-lfs ")
        self.assertTrue(dl.has_lfs_objects(str(work), str((work / ".git").resolve())))
        g = dl.git_info(str(work), NO_PRS)
        self.assertTrue(g.lfs_objects)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])

    def test_linked_worktree_conditional_include_lost_keeps_the_source(self):
        session = self.repo_with_remote("session")
        linked = session / "linked"
        git(session, "worktree", "add", "-q", "-b", "side", str(linked))
        (session / ".git/info/exclude").write_text("linked/\n")
        extra = self.tmp / "extra.inc"
        extra.write_text('[remote "extra"]\n\turl = https://example.invalid/e\n')
        admin = (session / ".git/worktrees/linked").resolve()
        git(session, "config", f"includeIf.gitdir:{admin}.path", str(extra))
        snapshot, _, problem = dl.config_include_snapshot(str(session))
        self.assertEqual(problem, "")
        self.assertIn(".git/worktrees/linked/config", snapshot)
        make_tree(session, {}, old=True)
        g = dl.asdict(dl.git_info(str(session), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertFalse(ok)
        self.assertIn("worktrees/linked/config", why)
        self.assertTrue(session.exists())


class IncomingLocalRemotesAndLinkedRefsTests(Base):
    def test_external_effective_fetch_and_push_keep_local_suppliers(self):
        root = self.tmp / "roots"
        root.mkdir()
        consumer = root / "consumer"
        consumer.mkdir()
        git(consumer, "init")
        for label in ("fetch", "push"):
            supplier = root / f"{label}.git"
            git(root, "init", "--bare", str(supplier))
        git(consumer, "remote", "add", "upstream", "../fetch.git")
        git(consumer, "remote", "set-url", "--push", "upstream", "../push.git")
        for label in ("fetch", "push"):
            supplier = root / f"{label}.git"
            make_tree(supplier, {}, old=True)
            result = dl.apply_plan(
                [dl.Step(str(supplier), "lidar")],
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                ref_roots=[str(root)],
            )
            _, ok, why = result[0]
            self.assertFalse(ok, why)
            self.assertIn("referenced by", why)
            self.assertTrue(supplier.exists())

    def test_private_linked_ref_preserves_worktree_for_all_actions(self):
        main = self.repo_with_remote()
        linked = self.tmp / "roots/side"
        git(main, "worktree", "add", "--detach", str(linked), "HEAD")
        git(linked, "commit", "--allow-empty", "-m", "private")
        git(linked, "update-ref", "refs/worktree/private", "HEAD")
        git(linked, "reset", "--hard", "HEAD^")
        make_tree(linked, {}, old=True)
        g = dl.asdict(dl.git_info(str(linked), NO_PRS))
        self.assertIn("private refs", g["error"])
        for action in ("save", "delete", "lidar"):
            with self.subTest(action=action), mock.patch.object(
                dl, "pr_states", NO_PRS
            ):
                ok, why = dl.apply_step(
                    dl.Step(str(linked), action, g),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                )
                self.assertFalse(ok, why)
                self.assertIn("private refs", why)
                self.assertTrue(linked.exists())
                git(linked, "show-ref", "--verify", "refs/worktree/private")


class ModuleRemotesAliasAlternatesFolderModesTests(Base):
    def test_deinitialised_submodule_remote_keeps_its_supplier(self):
        supplier = self.tmp / "roots/session/upstream"
        supplier.mkdir(parents=True)
        git(supplier, "init", "-q")
        (supplier / "s.txt").write_text("s")
        git(supplier, "add", "s.txt")
        git(supplier, "commit", "-q", "-m", "s")
        consumer = self.tmp / "roots/consumer"
        consumer.mkdir()
        git(consumer, "init", "-q")
        git(
            consumer,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(supplier),
            "module",
        )
        git(consumer, "submodule", "deinit", "-q", "-f", "module")
        (consumer / ".gitmodules").unlink()  # only the retained repository names it
        cfg = str(consumer / ".git/modules/module/config")
        links = dl.link_index([str(self.tmp / "roots")])
        self.assertIn(cfg, [p for p, _ in links])
        session = self.tmp / "roots/session"
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=links,
            )
        self.assertFalse(ok, why)
        self.assertIn("modules/module", why)
        self.assertTrue(supplier.exists())

    def test_alternate_through_source_alias_stays_readable(self):
        external = self.tmp / "external"
        external.mkdir()
        git(external, "init", "-q")
        (external / "f.txt").write_text("f")
        git(external, "add", "f.txt")
        git(external, "commit", "-q", "-m", "f")
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        os.symlink(external, session / "alias")
        borrower = session / "borrower"
        git(session, "clone", "-q", "--shared", str(external), str(borrower))
        alt = borrower / ".git/objects/info/alternates"
        alt.write_text(str(session / "alias/.git/objects") + "\n")
        git(borrower, "cat-file", "-e", "HEAD^{tree}")
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(session.exists())
        git(self.tmp / "lidar/session/borrower", "cat-file", "-e", "HEAD^{tree}")

    def test_save_work_keeps_private_folder_mode(self):
        work = self.repo_with_remote()
        private = work / "private"
        private.mkdir()
        (private / "secret").write_text("s")
        os.chmod(private / "secret", 0o644)
        os.chmod(private, 0o700)
        want = dl.mode_of(os.lstat(private).st_mode)
        g = dl.git_info(str(work), NO_PRS)
        make_tree(work, {}, old=True)
        lidar = str(self.tmp / "lidar")
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                lidar,
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        tar = Path(lidar, "wt.work/files.tar")
        self.assertEqual(dl.tar_manifest(str(tar))["private" + dl.MODE_KEY], want)
        restored = self.tmp / "restored"
        restored.mkdir()
        subprocess.run(
            ["sh", "-c", 'umask 022 && tar -xpf "$1"', "sh", str(tar)],
            cwd=restored,
            check=True,
        )
        self.assertEqual(stat.S_IMODE(os.lstat(restored / "private").st_mode), 0o700)


class FileURLAuthorityAndLinkedLfsTests(Base):
    def test_authority_and_percent_escaped_local_remote_follow_move(self):
        from urllib.parse import quote_from_bytes

        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        server = session / "up stream.git"
        git(session, "init", "--bare", str(server))
        work = session / "checkout"
        git(session, "clone", str(server), str(work))
        git(work, "commit", "--allow-empty", "-m", "local data")
        git(work, "push", "origin", "HEAD:main")
        url = "file://localhost" + quote_from_bytes(os.fsencode(server))
        git(work, "remote", "set-url", "origin", url)
        cmd = ["git", "ls-remote", "origin", "refs/heads/main"]
        expected = subprocess.check_output(cmd, cwd=work)
        self.assertTrue(expected)
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(session.exists())
        copied = self.tmp / "lidar/session/checkout"
        self.assertEqual(subprocess.check_output(cmd, cwd=copied), expected)

    def test_linked_private_admin_lfs_payloads_keep_source_for_all_actions(self):
        main = self.repo_with_remote()
        linked = self.tmp / "roots/side"
        git(main, "worktree", "add", "--detach", str(linked), "HEAD")
        git(main, "config", "extensions.worktreeConfig", "true")
        store = main / ".git/worktrees/side/private-lfs"
        make_tree(store, {"objects/ab/x": b"private administrative payload"})
        git(linked, "config", "--worktree", "lfs.storage", str(store))
        make_tree(linked, {}, old=True)
        g = dl.asdict(dl.git_info(str(linked), NO_PRS))
        self.assertIn("Git LFS payloads", g["error"])
        for action in ("save", "delete", "lidar"):
            with self.subTest(action=action), mock.patch.object(
                dl, "pr_states", NO_PRS
            ):
                ok, why = dl.apply_step(
                    dl.Step(str(linked), action, g),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                )
                self.assertFalse(ok, why)
                self.assertIn("Git LFS payloads", why)
                self.assertTrue(linked.exists())
                self.assertEqual(
                    (store / "objects/ab/x").read_bytes(),
                    b"private administrative payload",
                )


class IncomingHooksPathTests(Base):
    def test_external_hooks_path_keeps_its_supplier(self):
        root = self.tmp / "roots"
        hooks = root / "session/hooks"
        hooks.mkdir(parents=True)
        (hooks / "pre-commit").write_text("#!/bin/sh\nexit 1\n")
        os.chmod(hooks / "pre-commit", 0o755)
        os.symlink(root / "session", self.tmp / "alias")  # outside the walk
        consumer = root / "consumer"
        consumer.mkdir()
        git(consumer, "init", "-q")
        git(consumer, "config", "core.hooksPath", str(self.tmp / "alias/hooks"))
        links = dl.link_index([str(root)])
        self.assertIn(str(self.tmp / "alias"), [t for _, t in links])
        session = root / "session"
        make_tree(session, {}, old=True)
        result = dl.apply_plan(
            [dl.Step(str(session), "lidar")],
            str(self.tmp / "lidar"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(root)],
        )
        _, ok, why = result[0]
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue((hooks / "pre-commit").exists())

    def test_nested_retained_module_hooks_keep_their_supplier(self):
        root = self.tmp / "roots"
        consumer = root / "consumer"
        consumer.mkdir(parents=True)
        git(consumer, "init", "-q")
        parent = consumer / ".git/modules/a"
        nested = parent / "modules/b"
        git(self.tmp, "init", "-q", "--bare", str(parent))
        git(self.tmp, "init", "-q", "--bare", str(nested))
        hooks = root / "supplier/hooks"
        make_tree(hooks, {"pre-commit": b"#!/bin/sh\nexit 1\n"})
        # No active working-tree pointer can account for this dependency.
        git(nested, "config", "core.hooksPath", os.path.relpath(hooks, nested))
        result = dl.apply_plan(
            [dl.Step(str(hooks.parent), "lidar")],
            str(self.tmp / "lidar"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(root)],
        )
        _, ok, why = result[0]
        self.assertFalse(ok, why)
        self.assertIn("modules/b/config", why)
        self.assertTrue(hooks.exists())


class GitAttributesDependenciesTests(Base):
    def read_attrs(self, checkout):
        return subprocess.check_output(
            ["git", "check-attr", "disposable-marker", "--", "a.txt"],
            cwd=checkout,
            text=True,
        )

    def test_full_move_retains_source_when_absolute_attributes_path_would_break(self):
        work = self.repo_with_remote()
        attrs = work / ".git/rules"
        attrs.write_text("*.txt disposable-marker\n")
        git(work, "config", "core.attributesFile", str(attrs))
        self.assertIn("disposable-marker: set", self.read_attrs(work))
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok, why)
        self.assertIn("core.attributesFile changes", why)
        self.assertTrue(work.exists())
        self.assertIn("disposable-marker: set", self.read_attrs(work))

    def test_incoming_relative_attributes_files_keep_their_supplier(self):
        work = self.repo_with_remote()
        supplier = work.parent / "supplier"
        make_tree(supplier, {"rules": b"*.txt disposable-marker\n"})
        git(work, "config", "core.attributesFile", "../supplier/rules")
        self.assertIn("disposable-marker: set", self.read_attrs(work))
        result = dl.apply_plan(
            [dl.Step(str(supplier), "lidar")],
            str(self.tmp / "lidar"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(work.parent)],
        )
        _, ok, why = result[0]
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(supplier.exists())
        self.assertIn("disposable-marker: set", self.read_attrs(work))

    def test_internal_relative_attributes_file_still_works_in_copy(self):
        work = self.repo_with_remote()
        (work / ".git/rules").write_text("*.txt disposable-marker\n")
        git(work, "config", "core.attributesFile", ".git/rules")
        self.assertIn("disposable-marker: set", self.read_attrs(work))
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        self.assertFalse(work.exists())
        self.assertIn("disposable-marker: set", self.read_attrs(self.tmp / "lidar/wt"))

    def ignored(self, checkout):
        return subprocess.run(
            ["git", "status", "--porcelain", "--untracked-files=all"],
            cwd=checkout,
            capture_output=True,
            text=True,
            check=True,
        ).stdout

    def test_full_move_retains_source_when_absolute_excludes_path_would_break(self):
        work = self.repo_with_remote()
        rules = work / ".git/private.ignore"
        rules.write_text("secret.env\n")
        (work / "secret.env").write_text("x")
        git(work, "config", "core.excludesFile", str(rules))
        self.assertNotIn("secret.env", self.ignored(work))
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok, why)
        self.assertIn("core.excludesFile changes", why)
        self.assertTrue(work.exists())
        self.assertNotIn("secret.env", self.ignored(work))

    def test_incoming_excludes_file_keeps_its_supplier(self):
        work = self.repo_with_remote()
        supplier = work.parent / "supplier"
        make_tree(supplier, {"ignore": b"secret.env\n"})
        git(work, "config", "core.excludesFile", "../supplier/ignore")
        result = dl.apply_plan(
            [dl.Step(str(supplier), "lidar")],
            str(self.tmp / "lidar"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(work.parent)],
        )
        _, ok, why = result[0]
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(supplier.exists())

    def test_internal_relative_excludes_file_still_works_in_copy(self):
        work = self.repo_with_remote()
        (work / ".git/private.ignore").write_text("secret.env\n")
        (work / "secret.env").write_text("x")
        git(work, "config", "core.excludesFile", ".git/private.ignore")
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        self.assertNotIn("secret.env", self.ignored(self.tmp / "lidar/wt"))


class OfflineWorktreesAndCheckoutRootModesTests(Base):
    def test_offline_locked_worktree_keeps_admin_in_root_and_nested_copy(self):
        work = self.repo_with_remote()
        linked = self.tmp / "removable/side"
        linked.parent.mkdir()
        git(work, "worktree", "add", "--detach", str(linked), "HEAD")
        (linked / "only-staged").write_bytes(b"unique staged data")
        git(linked, "add", "only-staged")
        git(work, "worktree", "lock", "--reason", "temporarily detached", str(linked))
        admin = work / ".git/worktrees/side"
        linked.rename(linked.with_name("offline"))
        make_tree(work, {}, old=True)
        self.assertIn(str(linked), dl.external_worktrees(str(work)))
        for source in (work, work.parent):
            with self.subTest(source=source), mock.patch.object(
                dl, "pr_states", NO_PRS
            ):
                ok, why = dl.apply_step(
                    dl.Step(str(source), "lidar"),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                )
                self.assertFalse(ok, why)
                self.assertIn("worktree", why)
                self.assertTrue((admin / "index").exists())
                stored = subprocess.check_output(
                    ["git", "--git-dir", str(admin), "show", ":only-staged"]
                )
                self.assertEqual(stored, b"unique staged data")

    def test_save_work_restores_0700_root_from_tar(self):
        work = self.repo_with_remote()
        git(work, "config", "core.filemode", "true")
        work.chmod(0o700)
        root_file = work / "only-root"
        root_file.write_bytes(b"synthetic root data")
        root_file.chmod(0o644)
        make_tree(work, {}, old=True)
        lidar = self.tmp / "lidar"
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save"),
                str(lidar),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        restore = self.tmp / "restored"
        git(self.tmp, "clone", "-b", "main", str(self.tmp / "remote.git"), str(restore))
        restore.chmod(0o755)
        tar = lidar / "wt.work/files.tar"
        subprocess.run(
            ["sh", "-c", 'umask 022 && tar -xpf "$1"', "sh", str(tar)],
            cwd=restore,
            check=True,
        )
        self.assertEqual(restore.stat().st_mode & 0o777, 0o700)
        self.assertEqual((restore / "only-root").stat().st_mode & 0o777, 0o644)
        self.assertEqual((restore / "only-root").read_bytes(), b"synthetic root data")


class LfsStorageThroughSourceAliasTests(Base):
    def test_absolute_lfs_storage_through_source_alias_is_pinned(self):
        work = self.repo_with_remote()
        external = self.tmp / "external-lfs"
        (external / "objects/ab").mkdir(parents=True)
        (external / "objects/ab/x").write_bytes(b"payload")
        os.symlink(external, work / "alias")
        (work / ".git/info/exclude").write_text("alias\n")
        git(work, "config", "lfs.storage", str(work / "alias"))
        self.assertIn(".git/config", dl.inner_lfs_storage(str(work)))
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(work.exists())
        dest = str(self.tmp / "lidar/wt/.git/config")
        got = subprocess.run(
            ["git", "config", "--file", dest, "--get", "lfs.storage"],
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(os.path.realpath(got), str(external.resolve()))
        self.assertFalse(got.startswith(str(work)))
        self.assertTrue(os.path.isfile(os.path.join(got, "objects/ab/x")))


class RemoteAliasStashRefsAndRemovalModeTests(Base):
    def test_remote_through_source_alias_is_pinned(self):
        work = self.repo_with_remote()
        os.symlink(self.tmp / "remote.git", work / "alias")
        (work / ".git/info/exclude").write_text("alias\n")
        git(work, "remote", "set-url", "origin", str(work / "alias"))
        self.assertTrue(dl.inner_remote_urls(str(work)))
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(work.exists())
        git(self.tmp / "lidar/wt", "ls-remote", "origin")

    def test_save_refuses_and_keeps_an_existing_stash_namespace_ref(self):
        work = self.repo_with_remote()
        git(work, "commit", "-q", "--allow-empty", "-m", "only here")
        git(work, "update-ref", "refs/data-logistics-stash/0", "HEAD")
        git(work, "reset", "-q", "--hard", "HEAD^")
        held = dl.run(["git", "rev-parse", "refs/data-logistics-stash/0"], cwd=work)
        (work / "a.txt").write_text("stashed")
        git(work, "stash", "-q")
        out = self.tmp / "out.bundle"
        refs = dl.unpushed_refs(False, dl.stash_commits(str(work)))
        _, problem = dl.bundle_unpushed(str(work), refs, str(out))
        self.assertIn("refs/data-logistics-stash/", problem)
        self.assertEqual(
            dl.run(["git", "rev-parse", "refs/data-logistics-stash/0"], cwd=work), held
        )

    def test_removal_adds_owner_bits_only(self):
        tree = self.tmp / "gone"
        (tree / "private").mkdir(parents=True)
        (tree / "private/secret").write_text("s")
        (tree / "readonly").mkdir()
        (tree / "readonly/f").write_text("f")
        os.chmod(tree / "private", 0o700)
        os.chmod(tree / "readonly", 0o500)
        seen = {}
        real_rmtree = shutil.rmtree

        def rmtree(path, *a, **kw):
            for name in ("private", "readonly"):
                seen[name] = stat.S_IMODE(os.lstat(os.path.join(path, name)).st_mode)
            return real_rmtree(path, *a, **kw)

        with mock.patch.object(dl.shutil, "rmtree", rmtree):
            dl.remove(str(tree), None)
        self.assertEqual(seen, {"private": 0o700, "readonly": 0o700})
        self.assertFalse(tree.exists())


class PrivateTrackedFolderModeTests(Base):
    def test_save_work_keeps_private_folder_of_unchanged_tracked_file(self):
        work = self.repo_with_remote()
        (work / "private").mkdir()
        (work / "private/secret").write_text("s")
        git(work, "add", "private/secret")
        git(work, "commit", "-q", "-m", "secret")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        os.chmod(work / "private", 0o700)
        g = dl.git_info(str(work), NO_PRS)
        make_tree(work, {}, old=True)
        lidar = str(self.tmp / "lidar")
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                lidar,
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertTrue(ok, why)
        tar = Path(lidar, "wt.work/files.tar")
        self.assertEqual(
            dl.tar_manifest(str(tar))["private" + dl.MODE_KEY], dl.mode_of(0o40700)
        )
        restored = self.tmp / "restored"
        git(self.tmp, "clone", "-q", str(self.tmp / "remote.git"), str(restored))
        subprocess.run(
            ["sh", "-c", 'umask 022 && tar -xpf "$1"', "sh", str(tar)],
            cwd=restored,
            check=True,
        )
        self.assertEqual(stat.S_IMODE(os.lstat(restored / "private").st_mode), 0o700)


class IncludeAliasesAndPrivateTrackedFilesTests(Base):
    def test_absolute_include_through_internal_alias_keeps_effective_settings(self):
        work = self.repo_with_remote()
        session = work.parent
        external = self.tmp / "shared-config"
        make_tree(external, {"extra": b"[dataLogistics]\n probe = synthetic\n"})
        os.symlink(external, session / "alias")
        git(work, "config", "include.path", str(session / "alias/extra"))
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(session.exists())
        copy = self.tmp / "lidar/roots/wt"
        val = subprocess.check_output(
            ["git", "config", "--get", "dataLogistics.probe"], cwd=copy
        )
        self.assertEqual(val, b"synthetic\n")

    def test_save_refuses_discarding_unchanged_tracked_private_file_mode(self):
        work = self.repo_with_remote()
        tracked = work / "a.txt"
        tracked.chmod(0o600)
        self.assertEqual(
            subprocess.check_output(["git", "status", "--porcelain"], cwd=work), b""
        )
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok, why)
        self.assertIn("private tracked file permissions", why)
        self.assertEqual(tracked.stat().st_mode & 0o777, 0o600)
        self.assertEqual(tracked.read_text(), "a")


class MovedCheckoutHookAliasTests(Base):
    def test_absolute_hooks_alias_inside_source_keeps_the_checkout(self):
        checkout = self.repo_with_remote()
        supplier = self.tmp / "external-hooks"
        make_tree(
            supplier,
            {"pre-commit": b"#!/bin/sh\necho disposable-rejection >&2\nexit 23\n"},
        )
        (supplier / "pre-commit").chmod(0o700)
        alias = checkout / "hook-alias"
        os.symlink(supplier, alias)
        git(checkout, "config", "core.hooksPath", str(alias))
        make_tree(checkout, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(checkout), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertFalse(ok, why)
        self.assertIn("core.hooksPath still depends on the source", why)
        self.assertTrue(checkout.exists())
        p = subprocess.run(
            [
                "git",
                "-c",
                "user.name=t",
                "-c",
                "user.email=t@example.com",
                "commit",
                "--allow-empty",
                "-m",
                "disposable test",
            ],
            cwd=checkout,
            capture_output=True,
        )
        self.assertNotEqual(p.returncode, 0)
        self.assertIn(b"disposable-rejection", p.stderr)


class GitFileSettingThroughSourceAliasTests(Base):
    def check(self, key, name):
        external = self.tmp / "external-rules"
        external.mkdir()
        (external / "ignore").write_text("secret.env\n")
        (external / "attributes").write_text("*.txt disposable-marker\n")
        work = self.repo_with_remote()
        os.symlink(external, work / "alias")
        (work / ".git/info/exclude").write_text("alias\n")
        git(work, "config", key, str(work / "alias" / name))
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertFalse(ok, why)
        self.assertIn(f"{key} changes", why)
        self.assertTrue(work.exists())

    def test_excludes_file_through_source_alias_keeps_the_source(self):
        self.check("core.excludesFile", "ignore")

    def test_attributes_file_through_source_alias_keeps_the_source(self):
        self.check("core.attributesFile", "attributes")


class SourceLocalRemoteProofTests(Base):
    def check(self, setup):
        work = self.tmp / "roots/wt"
        work.mkdir(parents=True)
        git(work, "init", "-q")
        (work / "a.txt").write_text("a")
        git(work, "add", "a.txt")
        git(work, "commit", "-q", "-m", "only here")
        setup(work)
        git(work, "fetch", "-q", "origin")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.unpushed, 0)
        make_tree(work, {}, old=True)
        for action in ("delete", "save"):
            with self.subTest(action=action), mock.patch.object(
                dl, "pr_states", NO_PRS
            ):
                ok, why = dl.apply_step(
                    dl.Step(str(work), action, dl.asdict(g)),
                    str(self.tmp / "lidar"),
                    "",
                    log=lambda s: None,
                    snapshot=NOBODY,
                    links=[],
                )
                self.assertFalse(ok, why)
                self.assertIn("inside the folder", why)
                self.assertTrue(work.exists())

    def test_origin_dot_does_not_prove_history_survives(self):
        self.check(lambda w: git(w, "remote", "add", "origin", "."))

    def test_bare_origin_under_git_dir_does_not_prove_history_survives(self):
        def setup(w):
            git(w, "clone", "-q", "--bare", ".", ".git/backup.git")
            git(w, "remote", "add", "origin", str(w / ".git/backup.git"))

        self.check(setup)


class SelfRemoteTagsAndScopedRemovalTests(Base):
    def test_self_remote_does_not_publish_a_blob_tag(self):
        work = self.repo_with_remote()
        (work / "blob.txt").write_text("unique")
        blob = subprocess.run(
            ["git", "hash-object", "-w", "blob.txt"],
            cwd=work,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        (work / "blob.txt").unlink()
        git(work, "tag", "blobtag", blob)
        self.assertEqual(dl.unpublished_tags(str(work)), 1)
        git(work, "remote", "add", "self", ".")
        self.assertEqual(dl.unpublished_tags(str(work)), 1)

    def test_removing_one_worktree_keeps_an_offline_sibling_registration(self):
        main = self.repo_with_remote()
        one, two = self.tmp / "one", self.tmp / "two"
        git(main, "worktree", "add", "-q", "--detach", str(one), "HEAD")
        git(main, "worktree", "add", "-q", "--detach", str(two), "HEAD")
        os.rename(two, self.tmp / "two-offline")
        admin = main / ".git/worktrees/two"
        self.assertTrue(admin.exists())
        dl.remove(str(one), {"worktree": True, "repo": str(main)})
        self.assertFalse(one.exists())
        self.assertTrue(admin.exists())


class FlatRefsModuleHooksAndIncomingWorkTreeTests(Base):
    def test_flat_remote_tracking_ref_is_not_trusted(self):
        work = self.repo_with_remote()
        git(work, "commit", "-q", "--allow-empty", "-m", "only here")
        git(work, "update-ref", "refs/remotes/main", "HEAD")
        self.assertEqual(dl.git_info(str(work), NO_PRS).unpushed, 0)
        self.assertIn("refs/remotes/main", dl.stale_remote_refs(str(work)))

    def test_retained_module_hooks_path_into_source_keeps_it(self):
        sub_src = self.tmp / "subsrc"
        sub_src.mkdir()
        git(sub_src, "init", "-q")
        git(sub_src, "commit", "-q", "--allow-empty", "-m", "s")
        work = self.repo_with_remote()
        git(
            work,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(sub_src),
            "module",
        )
        (work / "myhooks").mkdir()
        (work / ".git/info/exclude").write_text("myhooks/\n")
        git(work / "module", "config", "core.hooksPath", str(work / "myhooks"))
        git(work, "submodule", "deinit", "-q", "-f", "module")
        hooks, problem = dl.configured_hooks(str(work))
        self.assertEqual(problem, "")
        self.assertIn(os.path.join(".git", "modules", "module"), hooks)

    def test_external_git_dir_core_worktree_keeps_its_tree(self):
        root = self.tmp / "roots"
        tree = root / "session/tree"
        make_tree(tree, {"f.txt": b"f"})
        admin = root / "admin.git"
        git(root, "init", "-q", "--bare", str(admin))
        git(root, "--git-dir", str(admin), "config", "core.bare", "false")
        git(root, "--git-dir", str(admin), "config", "core.worktree", str(tree))
        session = root / "session"
        make_tree(session, {}, old=True)
        result = dl.apply_plan(
            [dl.Step(str(session), "lidar")],
            str(self.tmp / "lidar"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(root)],
        )
        _, ok, why = result[0]
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(tree.exists())


class NonCommitRefsOutsideTagsTests(Base):
    def test_blob_ref_outside_tags_blocks_delete_and_save(self):
        work = self.repo_with_remote()
        (work / "blob.txt").write_text("unique")
        blob = subprocess.run(
            ["git", "hash-object", "-w", "blob.txt"],
            cwd=work,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        (work / "blob.txt").unlink()
        git(work, "update-ref", "refs/archive/private", blob)
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual(g.unpushed_tags, 1)
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok, why)
        self.assertIn("non-commit object", why)
        git(work, "push", "-q", "origin", "refs/archive/private")
        self.assertEqual(dl.git_info(str(work), NO_PRS).unpushed_tags, 0)


class QuotedAlternateTests(Base):
    def test_quoted_absolute_alternate_is_relocated(self):
        session = self.tmp / "roots/session"
        supplier = session / "supplier"
        supplier.mkdir(parents=True)
        git(supplier, "init", "-q")
        (supplier / "f.txt").write_text("f")
        git(supplier, "add", "f.txt")
        git(supplier, "commit", "-q", "-m", "f")
        consumer = session / "consumer"
        git(session, "clone", "-q", "--shared", str(supplier), str(consumer))
        alt = consumer / ".git/objects/info/alternates"
        alt.write_text(dl._quote_alternate(str(supplier / ".git/objects")) + "\n")
        git(consumer, "cat-file", "-e", "HEAD^{tree}")
        self.assertEqual(
            dl.inner_alternates(str(session)),
            ["consumer/.git/objects/info/alternates"],
        )
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(session.exists())
        git(self.tmp / "lidar/session/consumer", "cat-file", "-e", "HEAD^{tree}")

    def test_undecodable_quoted_alternate_keeps_the_source(self):
        session = self.tmp / "roots/session"
        repo = session / "repo"
        repo.mkdir(parents=True)
        git(repo, "init", "-q")
        (repo / ".git/objects/info/alternates").write_text('"/nowhere\\q"\n')
        self.assertTrue(dl.inner_alternates(str(session)))


class FreshPrStateTests(Base):
    def test_pr_opened_after_scan_blocks_delete(self):
        work = self.repo_with_remote()
        git(work, "checkout", "-q", "-b", "feature")
        git(work, "push", "-q", "-u", "origin", "feature")
        responses = iter(["[]", '[{"headRefName": "feature", "state": "OPEN"}]'])
        real_run = dl.run

        def fake_run(cmd, *a, **kw):
            if cmd[:3] == ["gh", "pr", "list"]:
                return 0, next(responses)
            return real_run(cmd, *a, **kw)

        with mock.patch.object(dl, "run", fake_run), mock.patch.dict(
            dl._PR_CACHE, clear=True
        ):
            g = dl.git_info(str(work), dl.pr_states)
            self.assertEqual(g.pr, "")
            make_tree(work, {}, old=True)
            ok, why = dl.apply_step(
                dl.Step(str(work), "delete", dl.asdict(g)),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertFalse(ok, why)
        self.assertIn("open PR", why)
        self.assertTrue(work.exists())


class RetainedModuleGitFileSettingTests(Base):
    def test_retained_module_excludes_file_into_source_is_snapshotted(self):
        sub_src = self.tmp / "subsrc"
        sub_src.mkdir()
        git(sub_src, "init", "-q")
        git(sub_src, "commit", "-q", "--allow-empty", "-m", "s")
        work = self.repo_with_remote()
        git(
            work,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(sub_src),
            "module",
        )
        (work / "rules").mkdir()
        (work / "rules/ignore").write_text("secret.env\n")
        (work / ".git/info/exclude").write_text("rules/\n")
        git(work / "module", "config", "core.excludesFile", str(work / "rules/ignore"))
        git(work, "submodule", "deinit", "-q", "-f", "module")
        attrs, problem = dl.configured_attributes_files(str(work))
        self.assertEqual(problem, "")
        rel = os.path.join(".git", "modules", "module")
        self.assertIn((rel, "core.excludesFile"), attrs)
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertFalse(ok, why)
        self.assertIn("core.excludesFile", why)
        self.assertTrue((work / "rules/ignore").exists())


class UnlockedOfflineWorktreeTests(Base):
    def test_unlocked_offline_worktree_keeps_its_repository(self):
        main = self.repo_with_remote()
        side = self.tmp / "vol/side"
        side.parent.mkdir()
        git(main, "worktree", "add", "-q", "--detach", str(side), "HEAD")
        (side / "a.txt").write_text("staged only")
        git(side, "add", "a.txt")
        os.rename(self.tmp / "vol", self.tmp / "vol-offline")
        g = dl.git_info(str(main), NO_PRS)
        self.assertEqual(g.linked, [os.path.realpath(side)])
        self.assertFalse(dl.can_delete(dl.Candidate(str(main), git=g))[0])
        self.assertTrue((main / ".git/worktrees/side").exists())


class ModuleInsteadOfAndWorkTreeAliasTests(Base):
    def test_retained_module_insteadof_remote_into_source_keeps_it(self):
        sub_src = self.tmp / "subsrc"
        sub_src.mkdir()
        git(sub_src, "init", "-q")
        git(sub_src, "commit", "-q", "--allow-empty", "-m", "s")
        work = self.repo_with_remote()
        git(
            work,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(sub_src),
            "module",
        )
        supplier = work / "supplier.git"
        git(work, "clone", "-q", "--bare", str(sub_src), str(supplier))
        (work / ".git/info/exclude").write_text("supplier.git/\n")
        module = work / "module"
        git(module, "config", f"url.{supplier}.insteadOf", "sup:")
        git(module, "remote", "set-url", "origin", "sup:")
        git(work, "submodule", "deinit", "-q", "-f", "module")
        snapshot, problem = dl.local_remote_snapshot(str(work))
        self.assertEqual(problem, "")
        self.assertIn(os.path.join(".git", "modules", "module"), snapshot)
        make_tree(work, {}, old=True)
        g = dl.asdict(dl.git_info(str(work), NO_PRS))
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "lidar", g),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertFalse(ok, why)
        self.assertTrue(supplier.exists())

    def test_core_worktree_through_source_alias_is_pinned(self):
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        external = self.tmp / "external-tree"
        make_tree(external, {"f.txt": b"f"})
        os.symlink(external, session / "alias")
        admin = session / "admin.git"
        git(session, "init", "-q", "--bare", str(admin))
        git(session, "--git-dir", str(admin), "config", "core.bare", "false")
        git(
            session,
            "--git-dir",
            str(admin),
            "config",
            "core.worktree",
            str(session / "alias"),
        )
        self.assertIn("admin.git/config", dl.inner_core_worktree(str(session)))
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(session.exists())
        got = subprocess.run(
            [
                "git",
                "config",
                "--file",
                str(self.tmp / "lidar/session/admin.git/config"),
                "--get",
                "core.worktree",
            ],
            capture_output=True,
            text=True,
        ).stdout.strip()
        self.assertEqual(os.path.realpath(got), str(external.resolve()))
        git(
            external,
            "--git-dir",
            str(self.tmp / "lidar/session/admin.git"),
            "status",
            "--short",
        )


class UnchangedTrackedLinkTests(Base):
    def test_unchanged_absolute_tracked_link_into_checkout_blocks_save(self):
        work = self.repo_with_remote()
        os.symlink(work / "a.txt", work / "link")
        git(work, "add", "link")
        git(work, "commit", "-q", "-m", "link")
        git(work, "push", "-q", "origin", "HEAD:main")
        git(work, "fetch", "-q")
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual((g.dirty, g.unpushed), (0, 0))
        make_tree(work, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(work), "save", dl.asdict(g)),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
            )
        self.assertFalse(ok, why)
        self.assertIn("depends on where this checkout is", why)
        self.assertTrue(work.exists())


class AlternateThroughBridgeTests(Base):
    def test_outside_alias_through_source_bridge_is_pinned(self):
        external = self.tmp / "external-supplier"
        external.mkdir()
        git(external, "init", "-q")
        (external / "f.txt").write_text("f")
        git(external, "add", "f.txt")
        git(external, "commit", "-q", "-m", "f")
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        os.symlink(external, session / "bridge")
        os.symlink(session / "bridge", self.tmp / "outside-alias")
        consumer = session / "consumer"
        git(session, "clone", "-q", "--shared", str(external), str(consumer))
        alt = consumer / ".git/objects/info/alternates"
        alt.write_text(str(self.tmp / "outside-alias/.git/objects") + "\n")
        git(consumer, "cat-file", "-e", "HEAD^{tree}")
        self.assertTrue(dl.inner_alternates(str(session)))
        make_tree(session, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(session), "lidar"),
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                links=[],
            )
        self.assertTrue(ok, why)
        self.assertFalse(session.exists())
        git(self.tmp / "lidar/session/consumer", "cat-file", "-e", "HEAD^{tree}")


class StaleRefScopeTests(Base):
    """A stale tracking ref only blocks the folders whose commits it hides."""

    def deleted_branch(self, work):
        """Push a side branch, fetch it, then delete it on the server only."""
        git(work, "checkout", "-q", "-b", "side")
        (work / "side.txt").write_text("side")
        git(work, "add", "side.txt")
        git(work, "commit", "-q", "-m", "side")
        git(work, "push", "-q", "origin", "side")
        git(work, "fetch", "-q")
        git(work, "checkout", "-q", "main")
        git(self.tmp / "remote.git", "update-ref", "-d", "refs/heads/side")

    def test_other_branch_stale_ref_does_not_keep_a_pushed_worktree(self):
        work = self.repo_with_remote("main-repo")
        self.deleted_branch(work)
        wt = self.tmp / "roots/linked"
        git(work, "worktree", "add", "-q", "--detach", str(wt), "origin/main")
        self.assertEqual(dl.stale_remote_refs(str(wt), True), "")
        g = dl.git_info(str(wt), NO_PRS)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            ok, why = dl.apply_step(
                dl.Step(str(wt), "delete", dl.asdict(g)), "", "", snapshot=NOBODY
            )
        self.assertTrue(ok, why)
        self.assertFalse(wt.exists())

    def test_stale_ref_that_covers_the_worktree_head_keeps_it(self):
        work = self.repo_with_remote("main-repo")
        self.deleted_branch(work)
        wt = self.tmp / "roots/linked"
        git(work, "worktree", "add", "-q", "--detach", str(wt), "origin/side")
        self.assertEqual(dl.git_info(str(wt), NO_PRS).unpushed, 0)
        why = dl.stale_remote_refs(str(wt), True)
        self.assertIn("origin/side is stale", why)
        self.assertIn("covering 1 commit", why)

    def test_orphan_remote_ref_only_keeps_the_worktree_it_covers(self):
        # refs/remotes/pr/503 left behind by a removed remote: ls-remote cannot check it.
        work = self.repo_with_remote("main-repo")
        git(work, "commit", "-q", "--allow-empty", "-m", "only on the orphan ref")
        git(work, "update-ref", "refs/remotes/pr/503", "HEAD")
        git(work, "update-ref", "refs/remotes/flat", "HEAD")
        clean = self.tmp / "roots/clean"
        git(work, "worktree", "add", "-q", "--detach", str(clean), "origin/main")
        self.assertEqual(dl.stale_remote_refs(str(clean), True), "")
        covered = self.tmp / "roots/covered"
        git(work, "worktree", "add", "-q", "--detach", str(covered), "pr/503")
        why = dl.stale_remote_refs(str(covered), True)
        self.assertIn("(and 1 more)", why)  # the flat ref, then pr/503
        self.assertIn("covering 1 commit", why)
        git(work, "update-ref", "-d", "refs/remotes/flat")
        self.assertIn(
            "cannot be checked: remote pr", dl.stale_remote_refs(str(covered), True)
        )

    def test_standalone_clone_still_refuses_a_stale_refs_own_commits(self):
        work = self.repo_with_remote()
        self.deleted_branch(work)
        git(work, "branch", "-q", "-D", "side")
        self.assertIn("origin/side is stale", dl.stale_remote_refs(str(work)))
        git(work, "fetch", "-q", "--prune")
        self.assertEqual(dl.stale_remote_refs(str(work)), "")


class RemoteTrackedObjectsAndReturningAlternateTests(Base):
    def test_blob_under_a_remote_tracking_ref_counts_until_published(self):
        work = self.repo_with_remote()
        (work / "blob.txt").write_text("unique")
        blob = subprocess.run(
            ["git", "hash-object", "-w", "blob.txt"],
            cwd=work,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        (work / "blob.txt").unlink()
        git(work, "update-ref", "refs/remotes/origin/private", blob)
        g = dl.git_info(str(work), NO_PRS)
        self.assertEqual((g.unpushed, g.unpushed_tags), (0, 1))
        self.assertFalse(dl.can_delete(dl.Candidate(str(work), git=g))[0])
        git(work, "push", "-q", "origin", f"{blob}:refs/archive/private")
        self.assertEqual(dl.git_info(str(work), NO_PRS).unpushed_tags, 0)

    def test_relative_alternate_through_the_original_path_keeps_the_source(self):
        session = self.tmp / "roots/session"
        supplier = session / "supplier"
        supplier.mkdir(parents=True)
        git(supplier, "init", "-q")
        (supplier / "f.txt").write_text("f")
        git(supplier, "add", "f.txt")
        git(supplier, "commit", "-q", "-m", "f")
        consumer = session / "consumer"
        git(self.tmp, "clone", "-q", "--shared", str(supplier), str(consumer))
        objects = consumer / ".git/objects"
        up = os.path.relpath(self.tmp, objects)  # out of the folder entirely
        (objects / "info/alternates").write_text(
            os.path.join(up, "roots/session/supplier/.git/objects") + "\n"
        )
        git(consumer, "cat-file", "-e", "HEAD^{tree}")
        self.assertEqual(
            dl.external_relative_alternate(str(session)),
            "consumer/.git/objects/info/alternates",
        )


class IncomingWorktreeConfigTests(Base):
    def test_core_worktree_only_in_config_worktree_keeps_its_tree(self):
        root = self.tmp / "roots"
        tree = root / "session/tree"
        make_tree(tree, {"f.txt": b"f"})
        admin = root / "admin.git"
        git(root, "init", "-q", "--bare", str(admin))
        git(root, "--git-dir", str(admin), "config", "core.bare", "false")
        git(
            root, "--git-dir", str(admin), "config", "extensions.worktreeConfig", "true"
        )
        git(
            root,
            "--git-dir",
            str(admin),
            "config",
            "--worktree",
            "core.worktree",
            str(tree),
        )
        self.assertFalse(
            subprocess.run(
                ["git", "config", "--file", str(admin / "config"), "core.worktree"],
                capture_output=True,
            ).stdout
        )
        refs = dl.work_tree_reference(str(admin))
        self.assertIn(str(admin / "config.worktree"), [r for r, _ in refs])
        session = root / "session"
        make_tree(session, {}, old=True)
        result = dl.apply_plan(
            [dl.Step(str(session), "lidar")],
            str(self.tmp / "lidar"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(root)],
        )
        _, ok, why = result[0]
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(tree.exists())


class ReturningRelativeSettingTests(Base):
    def returning(self, session, rest):
        """A relative path from session/.git that climbs out of roots and comes back."""
        up = os.path.relpath(self.tmp, session / ".git")
        return os.path.join(up, "roots/session", rest)

    def test_returning_relative_lfs_storage_is_repaired_in_the_copy(self):
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        git(session, "init", "-q")
        git(session, "config", "lfs.storage", self.returning(session, ".git/lfs"))
        self.assertEqual(dl.inner_lfs_storage(str(session)), [".git/config"])
        dest = self.tmp / "lidar/session"
        shutil.copytree(session, dest, symlinks=True)
        self.assertEqual(
            dl.repair_lfs_storage(str(session), str(dest), [".git/config"]), ""
        )
        self.assertEqual(
            dl._lfs_storage(str(dest / ".git/config")),
            os.path.realpath(dest / ".git/lfs"),
        )

    def test_returning_relative_gitdir_pointer_is_repaired_in_the_copy(self):
        session = self.tmp / "roots/session"
        consumer = session / "consumer"
        consumer.mkdir(parents=True)
        git(consumer, "init", "-q", "--separate-git-dir", str(session / "admin.git"))
        up = os.path.relpath(self.tmp, consumer)
        (consumer / ".git").write_text(
            "gitdir: " + os.path.join(up, "roots/session/admin.git") + "\n"
        )
        git(consumer, "status")
        pairs = dl.inner_worktrees(str(session))
        self.assertEqual(pairs, [("consumer", "admin.git")])
        dest = self.tmp / "lidar/session"
        shutil.copytree(session, dest, symlinks=True)
        self.assertEqual(dl.repair_worktrees(str(dest), pairs), "")
        top = subprocess.run(
            ["git", "rev-parse", "--absolute-git-dir"],
            cwd=dest / "consumer",
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        self.assertEqual(os.path.realpath(top), os.path.realpath(dest / "admin.git"))

    def test_returning_relative_core_worktree_is_repaired_in_the_copy(self):
        session = self.tmp / "roots/session"
        tree = session / "tree"
        tree.mkdir(parents=True)
        git(session, "init", "-q")
        git(session, "config", "core.worktree", self.returning(session, "tree"))
        self.assertEqual(dl.inner_core_worktree(str(session)), [".git/config"])
        dest = self.tmp / "lidar/session"
        shutil.copytree(session, dest, symlinks=True)
        self.assertEqual(
            dl.repair_core_worktree(str(session), str(dest), [".git/config"]), ""
        )
        self.assertEqual(
            dl._config_dir(str(dest / ".git/config"), "core.worktree"),
            os.path.realpath(dest / "tree"),
        )


class OfflineWorktreeSettingsTests(Base):
    def test_offline_worktree_hooks_path_keeps_the_hooks_folder(self):
        root = self.tmp / "roots"
        work = self.repo_with_remote("main-repo")
        hooks = root / "hooks"
        make_tree(hooks, {"pre-commit": b"#!/bin/sh\nexit 1\n"}, old=True)
        away = self.tmp / "away/wt"
        away.parent.mkdir()
        git(work, "worktree", "add", "-q", "--detach", str(away), "HEAD")
        git(work, "config", "extensions.worktreeConfig", "true")
        git(away, "config", "--worktree", "core.hooksPath", str(hooks))
        offline = self.tmp / "away/wt-offline"
        away.rename(offline)  # unavailable: its checkout is not where git expects
        links = dl.link_index([str(root)])
        self.assertTrue(any(t == str(hooks.resolve()) for _, t in links), links)
        result = dl.apply_plan(
            [dl.Step(str(hooks), "lidar")],
            str(self.tmp / "lidar"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(root)],
        )
        _, ok, why = result[0]
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(hooks.exists())


class OfflineWorktreeLfsAndGitDirHooksTests(Base):
    def remove(self, folder, root):
        result = dl.apply_plan(
            [dl.Step(str(folder), "lidar")],
            str(self.tmp / "lidar"),
            "",
            log=lambda s: None,
            snapshot=NOBODY,
            ref_roots=[str(root)],
        )
        return result[0][1], result[0][2]

    def test_offline_worktree_lfs_storage_keeps_the_store(self):
        root = self.tmp / "roots"
        work = self.repo_with_remote("main-repo")
        store = root / "store"
        make_tree(store, {"objects/x": b"x"}, old=True)
        away = self.tmp / "away/wt"
        away.parent.mkdir()
        git(work, "worktree", "add", "-q", "--detach", str(away), "HEAD")
        git(work, "config", "extensions.worktreeConfig", "true")
        git(away, "config", "--worktree", "lfs.storage", str(store))
        away.rename(self.tmp / "away/wt-offline")
        ok, why = self.remove(store, root)
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(store.exists())

    def test_hooks_path_relative_to_the_git_dir_keeps_the_hooks(self):
        root = self.tmp / "roots"
        consumer = root / "repo"
        consumer.mkdir(parents=True)
        git(consumer, "init", "-q")
        hooks = root / "hooks"
        make_tree(hooks, {"pre-receive": b"#!/bin/sh\nexit 1\n"}, old=True)
        # From .git, ../../hooks is roots/hooks; from the working tree it is elsewhere.
        git(consumer, "config", "core.hooksPath", "../../hooks")
        ok, why = self.remove(hooks, root)
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(hooks.exists())


class IncomingSubmoduleUrlTests(Base):
    def remove_supplier(self, supplier, roots):
        make_tree(supplier, {"f": b"x"}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            result = dl.apply_plan(
                [dl.Step(str(supplier), "lidar")],
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                ref_roots=[str(roots)],
            )
        return result[0][1], result[0][2]

    def test_uninitialised_gitmodules_url_keeps_its_supplier(self):
        roots = self.tmp / "roots"
        supplier = roots / "supplier"
        consumer = roots / "consumer"
        consumer.mkdir(parents=True)
        git(consumer, "init", "-q")
        git(
            consumer,
            "config",
            "--file",
            ".gitmodules",
            "submodule.lib.url",
            str(supplier),
        )
        ok, why = self.remove_supplier(supplier, roots)
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(supplier.exists())

    def test_relative_url_against_local_origin_keeps_its_supplier(self):
        roots = self.tmp / "roots"
        supplier = roots / "supplier.git"
        origin = roots / "consumer.git"
        origin.mkdir(parents=True)
        git(origin, "init", "-q", "--bare")
        consumer = roots / "consumer"
        consumer.mkdir()
        git(consumer, "init", "-q")
        git(consumer, "remote", "add", "origin", str(origin))
        git(
            consumer,
            "config",
            "--file",
            ".gitmodules",
            "submodule.lib.url",
            "../supplier.git",
        )
        ok, why = self.remove_supplier(supplier, roots)
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(supplier.exists())

    def test_rewritten_relative_url_keeps_its_supplier(self):
        roots = self.tmp / "roots"
        supplier = roots / "supplier.git"
        consumer = roots / "consumer"
        consumer.mkdir(parents=True)
        git(consumer, "init", "-q")
        git(consumer, "remote", "add", "origin", "alias:super.git")
        git(consumer, "config", f"url.{roots}/.insteadOf", "alias:")
        git(
            consumer,
            "config",
            "--file",
            ".gitmodules",
            "submodule.lib.url",
            "../supplier.git",
        )
        ok, why = self.remove_supplier(supplier, roots)
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)
        self.assertTrue(supplier.exists())

    def test_relative_url_joins_like_git_submodule(self):
        self.assertEqual(dl._relative_url("/a/b.git", "../c.git"), "/a/c.git")
        self.assertEqual(dl._relative_url("alias:b.git", "../c.git"), "alias:c.git")
        self.assertEqual(dl._relative_url("/a/b", "./c"), "/a/b/c")

    def test_effective_file_url_keeps_its_supplier(self):
        roots = self.tmp / "roots"
        supplier = roots / "supplier"
        consumer = roots / "consumer"
        consumer.mkdir(parents=True)
        git(consumer, "init", "-q")
        git(consumer, "config", "submodule.lib.url", f"file://{supplier}")
        ok, why = self.remove_supplier(supplier, roots)
        self.assertFalse(ok, why)
        self.assertIn("referenced by", why)


class AliasPointerSubmoduleUrlAndTemplateTests(Base):
    def move(self, folder, ref_roots=()):
        make_tree(folder, {}, old=True)
        with mock.patch.object(dl, "pr_states", NO_PRS):
            result = dl.apply_plan(
                [dl.Step(str(folder), "lidar")],
                str(self.tmp / "lidar"),
                "",
                log=lambda s: None,
                snapshot=NOBODY,
                ref_roots=list(ref_roots),
            )
        return result[0][1], result[0][2]

    def test_relative_gitdir_through_outside_alias_is_repaired(self):
        session = self.tmp / "roots/session"
        consumer = session / "consumer"
        consumer.mkdir(parents=True)
        git(consumer, "init", "-q", "--separate-git-dir", str(session / "admin.git"))
        ext = self.tmp / "external"
        ext.mkdir()
        (ext / "admin.git").symlink_to(session / "admin.git")
        (session / "alias").symlink_to(ext)
        (consumer / ".git").write_text("gitdir: ../alias/admin.git\n")
        git(consumer, "status")
        pairs = dl.inner_worktrees(str(session))
        self.assertEqual(pairs, [("consumer", "admin.git")])
        dest = self.tmp / "lidar/session"
        shutil.copytree(session, dest, symlinks=True)
        self.assertEqual(dl.repair_worktrees(str(dest), pairs), "")
        top = subprocess.run(
            ["git", "rev-parse", "--absolute-git-dir"],
            cwd=dest / "consumer",
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        self.assertEqual(os.path.realpath(top), os.path.realpath(dest / "admin.git"))

    def test_rewritten_submodule_alias_inside_the_folder_keeps_the_source(self):
        session = self.tmp / "roots/session"
        supplier = session / "supplier"
        supplier.mkdir(parents=True)
        git(supplier, "init", "-q")
        sup = session / "super"
        sup.mkdir()
        git(sup, "init", "-q")
        git(sup, "config", f"url.{session}/.insteadOf", "local:")
        git(
            sup,
            "config",
            "--file",
            ".gitmodules",
            "submodule.lib.url",
            "local:supplier",
        )
        why = dl.source_submodule_url(str(session))
        self.assertIn("submodule.lib.url", why)

    def test_relative_submodule_url_from_the_superproject_follows_the_copy(self):
        session = self.tmp / "roots/session"
        sup = session / "super"
        sup.mkdir(parents=True)
        git(sup, "init", "-q")
        git(sup, "config", "--file", ".gitmodules", "submodule.lib.url", "../supplier")
        self.assertEqual(dl.source_submodule_url(str(session)), "")

    def test_retained_module_with_outside_worktree_keeps_the_source(self):
        lender = self.tmp / "lender"
        lender.mkdir()
        git(lender, "init", "-q")
        (lender / "s.txt").write_text("s")
        git(lender, "add", "s.txt")
        git(lender, "commit", "-q", "-m", "s")
        session = self.tmp / "roots/session"
        session.mkdir(parents=True)
        git(session, "init", "-q")
        git(
            session,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            str(lender),
            "sub",
        )
        sibling = self.tmp / "sibling"
        git(session / "sub", "worktree", "add", "-q", "--detach", str(sibling))
        git(session, "submodule", "deinit", "-q", "-f", "sub")
        sibling.rename(self.tmp / "sibling-offline")
        stranded = [why for _, why in dl.nested_checkouts(str(session)) if why]
        self.assertTrue(stranded)
        self.assertIn("retained module", stranded[0])

    def test_submodule_url_inside_the_folder_keeps_the_source(self):
        session = self.tmp / "roots/session"
        supplier = session / "supplier"
        supplier.mkdir(parents=True)
        git(supplier, "init", "-q")
        sup = session / "super"
        sup.mkdir()
        git(sup, "init", "-q")
        git(sup, "config", "--file", ".gitmodules", "submodule.lib.url", str(supplier))
        git(sup, "config", "submodule.lib.url", f"file://{supplier}")
        why = dl.source_submodule_url(str(session))
        self.assertIn("submodule.lib.url", why)
        self.assertIn("super/.gitmodules", why)
        ok, why = self.move(session)
        self.assertFalse(ok, why)
        self.assertIn("git submodule sync", why)
        self.assertTrue(session.exists())

    def test_commit_template_inside_the_folder_keeps_the_source(self):
        work = self.repo_with_remote()
        (work / "template.txt").write_text("subject\n")
        git(work, "config", "commit.template", str(work / "template.txt"))
        ok, why = self.move(work)
        self.assertFalse(ok, why)
        self.assertIn("commit.template", why)
        self.assertTrue((work / "template.txt").exists())


class SymlinkXattrTests(Base):
    def setUp(self):
        super().setUp()
        self.src = self.tmp / "roots/scratch"
        make_tree(self.src, {"a.txt": b"a"})
        os.symlink("a.txt", self.src / "link")
        rc = (
            subprocess.run(
                [
                    "xattr",
                    "-s",
                    "-w",
                    "user.keep",
                    "on-the-link",
                    str(self.src / "link"),
                ],
                capture_output=True,
            ).returncode
            if shutil.which("xattr")
            else 1
        )
        if rc:
            self.skipTest("cannot set an extended attribute on a symlink here")

    def test_symlink_attribute_is_in_the_manifest(self):
        man = dl.manifest(str(self.src))
        self.assertIn("link" + dl.XATTR_KEY + "user.keep", man)
        self.assertNotIn("a.txt" + dl.XATTR_KEY + "user.keep", man)

    def test_repaired_symlink_keeps_its_attribute(self):
        outside = self.tmp / "evidence"
        outside.mkdir()
        os.unlink(self.src / "link")
        os.symlink("../../evidence", self.src / "link")
        subprocess.run(
            ["xattr", "-s", "-w", "user.keep", "on-the-link", str(self.src / "link")],
            check=True,
        )
        dst = self.tmp / "copy"
        rc, err = dl.copy_tree(str(self.src) + "/", str(dst))
        self.assertEqual(rc, 0, err)
        self.assertEqual(dl.repair_links(str(self.src), str(dst), ["link"]), "")
        self.assertEqual(os.readlink(dst / "link"), str(outside.resolve()))
        self.assertEqual(dl.xattrs(str(dst / "link")), {"user.keep": b"on-the-link"})

    def test_restore_puts_back_an_attribute_a_repair_dropped(self):
        dst = self.tmp / "copy"
        rc, err = dl.copy_tree(str(self.src) + "/", str(dst))
        self.assertEqual(rc, 0, err)
        man = dl.manifest(str(self.src))
        subprocess.run(
            ["xattr", "-s", "-d", "user.keep", str(dst / "link")], check=True
        )
        self.assertNotIn("user.keep", dl.xattrs(str(dst / "link")))
        self.assertEqual(dl.restore_xattrs(str(self.src), str(dst), man), "")
        self.assertEqual(dl.compare(man, dl.manifest(str(dst))), [])

    def test_copy_keeps_the_symlink_attribute(self):
        dst = self.tmp / "copy"
        rc, err = dl.copy_tree(str(self.src) + "/", str(dst))
        self.assertEqual(rc, 0, err)
        self.assertEqual(
            dl.compare(dl.manifest(str(self.src)), dl.manifest(str(dst))), []
        )


if __name__ == "__main__":
    unittest.main()
