"""Cover how a scene is resolved to packets, which is the part that can be wrong quietly.

A replay that names the wrong file still runs; it just publishes the wrong
junction. These tests pin the join between the site index and the corpus
manifest, and the path arithmetic the replay API needs.
"""

import contextlib
import importlib.util
import io
import json
import os
import sqlite3
import struct
import sys
import tempfile
import time
import unittest
from datetime import datetime
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))

# The script is named with a hyphen, so it is not importable by name.
spec = importlib.util.spec_from_file_location(
    "publish_scenes", os.path.join(HERE, "publish-scenes.py")
)
publish_scenes = importlib.util.module_from_spec(spec)
sys.modules["publish_scenes"] = publish_scenes
spec.loader.exec_module(publish_scenes)


def site(site_id, where="Somewhere", captures=("cap_20260901120000_00001.pcap",)):
    return {
        "id": site_id,
        "site": "s01",
        "where": where,
        "start": "2026-09-01T12:05:00-07:00",
        "end": "2026-09-01T12:25:00-07:00",
        "minutes": 20.0,
        "captures": list(captures),
    }


def capture(slug, path, seconds=1200.0):
    return {
        "sensor_type": "lidar",
        "site_slug": slug,
        "raw_path": path,
        "duration_seconds": seconds,
    }


class ReplayRelativeTests(unittest.TestCase):
    def test_path_inside_the_replay_directory_is_made_relative(self):
        self.assertEqual(
            publish_scenes.replay_relative("/vol/data/set/raw/a.pcapng", "/vol/data"),
            os.path.join("set", "raw", "a.pcapng"),
        )

    def test_path_outside_the_replay_directory_is_refused(self):
        self.assertIsNone(publish_scenes.replay_relative("/elsewhere/a.pcapng", "/vol"))

    def test_no_replay_directory_is_refused(self):
        self.assertIsNone(publish_scenes.replay_relative("/vol/a.pcapng", ""))


class LoadCorpusTests(unittest.TestCase):
    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.root = held.name

    def write(self, entries):
        path = os.path.join(self.root, publish_scenes.CORPUS_MANIFEST)
        with open(path, "w") as fh:
            json.dump(entries, fh)
        return path

    def test_indexes_lidar_captures_by_slug(self):
        self.write(
            [
                capture("laguna-eddy", "raw/lidar/a.pcapng"),
                {"sensor_type": "radar", "site_slug": "laguna-eddy"},
            ]
        )
        corpus = publish_scenes.load_corpus(self.root)
        self.assertEqual(list(corpus), ["laguna-eddy"])
        self.assertEqual(corpus["laguna-eddy"]["raw_path"], "raw/lidar/a.pcapng")

    def test_two_captures_for_one_site_are_refused_rather_than_picked_between(self):
        self.write(
            [
                capture("laguna-eddy", "raw/lidar/a.pcapng"),
                capture("laguna-eddy", "raw/lidar/b.pcapng"),
            ]
        )
        with self.assertRaisesRegex(RuntimeError, "appears twice"):
            publish_scenes.load_corpus(self.root)


class ScenesFromCorpusTests(unittest.TestCase):
    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.pcap_dir = held.name
        self.corpus_dir = os.path.join(self.pcap_dir, "dataset")
        os.makedirs(os.path.join(self.corpus_dir, "raw", "lidar"))

    def materialise(self, name):
        path = os.path.join(self.corpus_dir, "raw", "lidar", name)
        with open(path, "wb") as fh:
            fh.write(b"\0")
        return os.path.join("raw", "lidar", name)

    def test_a_site_becomes_one_file_replayed_whole(self):
        relative = self.materialise("a.pcapng")
        entry = site("laguna-eddy", where="Laguna at Eddy")
        entry["end"] = "2026-09-01T12:26:48-07:00"
        scenes, problems = publish_scenes.scenes_from_corpus(
            [entry],
            {"laguna-eddy": capture("laguna-eddy", relative, seconds=1308.0)},
            self.corpus_dir,
            self.pcap_dir,
        )
        self.assertEqual(problems, [])
        (scene,) = scenes
        self.assertEqual(scene["files"], [os.path.join("dataset", relative)])
        self.assertEqual(scene["start_secs"], 0.0)
        self.assertEqual(scene["duration"], 1308.0)
        self.assertEqual(scene["title"], "Laguna at Eddy")
        self.assertEqual(scene["source"], "corpus")

    def test_the_manifest_duration_wins_over_the_index_minutes(self):
        relative = self.materialise("a.pcapng")
        entry = site("laguna-eddy")
        entry["end"] = "2026-09-01T12:26:48-07:00"
        scenes, _ = publish_scenes.scenes_from_corpus(
            [entry],  # rounded index minutes say 20.0; timestamps say 21.8
            {"laguna-eddy": capture("laguna-eddy", relative, seconds=1308.0)},
            self.corpus_dir,
            self.pcap_dir,
        )
        self.assertAlmostEqual(scenes[0]["minutes"], 21.8)

    def test_a_stale_corpus_duration_is_reported(self):
        relative = self.materialise("a.pcapng")
        scenes, problems = publish_scenes.scenes_from_corpus(
            [site("laguna-eddy")],
            {"laguna-eddy": capture("laguna-eddy", relative, seconds=699.227)},
            self.corpus_dir,
            self.pcap_dir,
        )
        self.assertEqual(scenes, [])
        self.assertIn("rebuild the capture and manifest", problems[0])

    def test_a_site_missing_from_the_corpus_is_reported_not_skipped(self):
        scenes, problems = publish_scenes.scenes_from_corpus(
            [site("laguna-eddy")], {}, self.corpus_dir, self.pcap_dir
        )
        self.assertEqual(scenes, [])
        self.assertIn("not in the corpus manifest", problems[0])

    def test_a_capture_the_manifest_names_but_disk_lacks_is_reported(self):
        scenes, problems = publish_scenes.scenes_from_corpus(
            [site("laguna-eddy")],
            {"laguna-eddy": capture("laguna-eddy", "raw/lidar/gone.pcapng")},
            self.corpus_dir,
            self.pcap_dir,
        )
        self.assertEqual(scenes, [])
        self.assertIn("is not on disk", problems[0])

    def test_a_corpus_outside_the_replay_directory_is_reported(self):
        relative = self.materialise("a.pcapng")
        scenes, problems = publish_scenes.scenes_from_corpus(
            [site("laguna-eddy")],
            {"laguna-eddy": capture("laguna-eddy", relative)},
            self.corpus_dir,
            os.path.join(self.pcap_dir, "somewhere-else"),
        )
        self.assertEqual(scenes, [])
        self.assertIn("outside the replay directory", problems[0])

    def test_a_manifest_without_a_duration_is_reported(self):
        relative = self.materialise("a.pcapng")
        scenes, problems = publish_scenes.scenes_from_corpus(
            [site("laguna-eddy")],
            {"laguna-eddy": capture("laguna-eddy", relative, seconds=0)},
            self.corpus_dir,
            self.pcap_dir,
        )
        self.assertEqual(scenes, [])
        self.assertIn("no duration", problems[0])


class ScenesFromArchiveTests(unittest.TestCase):
    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.pcap_dir = held.name
        os.makedirs(os.path.join(self.pcap_dir, publish_scenes.PCAP_SUBDIR))

    def materialise(self, *names):
        ticks = int(
            datetime.fromisoformat("2026-09-01T12:00:00.500000-07:00").timestamp()
            * 1_000_000
        )

        def block(kind, body):
            length = len(body) + 12
            return struct.pack("<II", kind, length) + body + struct.pack("<I", length)

        section = block(0x0A0D0D0A, struct.pack("<IHHq", 0x1A2B3C4D, 1, 0, -1))
        interface = block(1, struct.pack("<HHI", 1, 0, 65535))
        packet = block(
            6, struct.pack("<IIIII", 0, ticks >> 32, ticks & 0xFFFFFFFF, 4, 4) + b"data"
        )
        for name in names:
            path = os.path.join(self.pcap_dir, publish_scenes.PCAP_SUBDIR, name)
            with open(path, "wb") as fh:
                fh.write(section + interface + packet)

    def test_the_start_offset_comes_from_the_first_capture_stamp(self):
        self.materialise("cap_20260901120000_00001.pcap")
        scenes, problems = publish_scenes.scenes_from_archive(
            [site("laguna-eddy")], self.pcap_dir
        )
        self.assertEqual(problems, [])
        # The capture's first packet is 0.5 s after its rounded filename stamp.
        self.assertEqual(scenes[0]["start_secs"], 299.5)
        self.assertEqual(scenes[0]["source"], "archive")

    def test_exact_timestamps_win_over_rounded_index_minutes(self):
        self.materialise("cap_20260901120000_00001.pcap")
        entry = site("laguna-eddy")
        entry["end"] = "2026-09-01T12:25:13.025964-07:00"
        entry["minutes"] = 20.2
        scenes, problems = publish_scenes.scenes_from_archive([entry], self.pcap_dir)
        self.assertEqual(problems, [])
        self.assertEqual(scenes[0]["duration"], 1213.025964)

    def test_an_unstamped_capture_uses_its_first_packet(self):
        self.materialise("one-off.pcapng")
        scenes, _ = publish_scenes.scenes_from_archive(
            [site("laguna-eddy", captures=("one-off.pcapng",))], self.pcap_dir
        )
        self.assertEqual(scenes[0]["start_secs"], 299.5)

    def test_classic_pcap_uses_its_first_packet(self):
        name = "one-off.pcap"
        path = os.path.join(self.pcap_dir, publish_scenes.PCAP_SUBDIR, name)
        seconds = int(datetime.fromisoformat("2026-09-01T12:00:00-07:00").timestamp())
        with open(path, "wb") as fh:
            fh.write(b"\xd4\xc3\xb2\xa1" + struct.pack("<HHIIII", 2, 4, 0, 0, 65535, 1))
            fh.write(struct.pack("<IIII", seconds, 500_000, 4, 4) + b"data")
        scenes, problems = publish_scenes.scenes_from_archive(
            [site("laguna-eddy", captures=(name,))], self.pcap_dir
        )
        self.assertEqual(problems, [])
        self.assertEqual(scenes[0]["start_secs"], 299.5)

    def test_a_capture_that_is_not_on_disk_is_reported(self):
        scenes, problems = publish_scenes.scenes_from_archive(
            [site("laguna-eddy")], self.pcap_dir
        )
        self.assertEqual(scenes, [])
        self.assertIn("not on disk", problems[0])


class DbProblemTests(unittest.TestCase):
    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.db = os.path.join(held.name, "runs.db")
        patched = mock.patch.object(publish_scenes, "DB", self.db)
        patched.start()
        self.addCleanup(patched.stop)

    def test_a_missing_or_unreadable_database_is_reported(self):
        for state in ("missing", "unreadable", "invalid"):
            path = f"{self.db}.{state}"
            with self.subTest(state=state), mock.patch.object(
                publish_scenes, "DB", path
            ):
                if state == "unreadable":
                    # A directory cannot be opened as a DB, even when run as root.
                    os.mkdir(path)
                elif state == "invalid":
                    with open(path, "wb") as fh:
                        fh.write(b"not a SQLite database")
                problem = publish_scenes.db_problem()
                self.assertIn(f"cannot read run records from {path}", problem)
                self.assertIn("LIDAR_DB_PATH (or DB_PATH)", problem)
                if state == "missing":
                    self.assertFalse(os.path.exists(path))

    def test_a_database_without_run_records_is_reported(self):
        with contextlib.closing(sqlite3.connect(self.db)) as connection:
            connection.execute("CREATE TABLE unrelated (id INTEGER)")
            connection.commit()
        problem = publish_scenes.db_problem()
        self.assertIn(f"cannot read run records from {self.db}", problem)
        self.assertIn("no such table: lidar_runs", problem)

    def test_a_readable_run_records_table_has_no_problem(self):
        with contextlib.closing(sqlite3.connect(self.db)) as connection:
            connection.execute("CREATE TABLE lidar_runs (run_id TEXT)")
            connection.commit()
            for state in ("empty", "populated"):
                with self.subTest(state=state):
                    if state == "populated":
                        connection.execute(
                            "INSERT INTO lidar_runs VALUES (?)", ("run-1",)
                        )
                        connection.commit()
                    self.assertIsNone(publish_scenes.db_problem())


class ReportStatusTests(unittest.TestCase):
    """The summary an operator reads before committing an evening to a rebuild."""

    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.scenes_dir = held.name
        patched = mock.patch.object(publish_scenes, "SCENES", self.scenes_dir)
        patched.start()
        self.addCleanup(patched.stop)

    def mark(self, site_id):
        os.makedirs(os.path.join(self.scenes_dir, site_id), exist_ok=True)
        open(os.path.join(self.scenes_dir, site_id, ".rebuilt"), "w").close()

    def scene(self, site_id, minutes=20.0):
        return {"site": site_id, "minutes": minutes}

    def capture_report(self, scenes, problems):
        buffer = io.StringIO()
        with contextlib.redirect_stdout(buffer):
            code = publish_scenes.report_status(scenes, problems)
        return code, buffer.getvalue()

    def test_a_marked_scene_reads_as_published(self):
        self.mark("laguna-eddy")
        code, text = self.capture_report([self.scene("laguna-eddy")], [])
        self.assertEqual(code, 0)
        self.assertIn("published", text)
        self.assertIn("1 published, 0 outstanding", text)
        self.assertNotIn("of replay", text)

    def test_an_unmarked_scene_is_outstanding_and_carries_an_estimate(self):
        with mock.patch.object(publish_scenes, "SETTLE", False):
            code, text = self.capture_report([self.scene("laguna-eddy", 20.0)], [])
        self.assertEqual(code, 0)
        self.assertIn("OUTSTANDING", text)
        self.assertIn("0 published, 1 outstanding", text)
        self.assertIn("about 0.7 h of replay", text)

    def test_the_settling_pass_doubles_the_estimate(self):
        with mock.patch.object(publish_scenes, "SETTLE", True):
            _, text = self.capture_report([self.scene("laguna-eddy", 20.0)], [])
        self.assertIn("about 1.5 h of replay", text)

    def test_an_unresolved_site_makes_the_status_fail(self):
        self.mark("laguna-eddy")
        code, text = self.capture_report(
            [self.scene("laguna-eddy")], ["howard-6th: not in the corpus manifest"]
        )
        self.assertEqual(code, 1)
        self.assertIn("UNRESOLVED", text)
        self.assertIn("1 unresolved", text)


class StartFrameTests(unittest.TestCase):
    """A settled recording keeps its opening; an unsettled one drops the transient."""

    def test_a_settled_recording_exports_from_its_first_rotation(self):
        with mock.patch.object(publish_scenes, "SETTLE", True):
            self.assertEqual(publish_scenes.start_frame(), 0)

    def test_an_unsettled_recording_drops_the_transient(self):
        with mock.patch.object(publish_scenes, "SETTLE", False):
            self.assertEqual(
                publish_scenes.start_frame(), publish_scenes.TRANSIENT_FRAMES
            )


class CarryOverTests(unittest.TestCase):
    """A rebuild replaces assets/ wholesale; what was chosen by hand must survive it."""

    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.live = os.path.join(held.name, "assets")
        self.assets = os.path.join(held.name, "assets.new")
        os.makedirs(self.live)
        os.makedirs(self.assets)
        patched = mock.patch.object(publish_scenes, "export")
        self.export = patched.start()
        self.addCleanup(patched.stop)

    def write(self, relative, content):
        path = os.path.join(self.live, relative)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as fh:
            fh.write(content)
        return content

    def carry_over(self):
        publish_scenes.carry_over(
            "run.vrlog", self.live, self.assets, "columbus-broadway", "Columbus"
        )

    def read(self, relative):
        with open(os.path.join(self.assets, relative)) as fh:
            return fh.read()

    def test_a_clip_is_exported_again_over_its_recorded_frames(self):
        patched = mock.patch.object(publish_scenes, "SETTLE", False)
        patched.start()
        self.addCleanup(patched.stop)
        manifest = self.write(
            "clip/manifest.json",
            json.dumps(
                {
                    "fade_out_seconds": 5,
                    "selection": {"source_start_frame": 400, "source_frame_count": 301},
                }
            ),
        )
        self.carry_over()
        self.export.assert_called_once_with(
            "run.vrlog",
            os.path.join(self.assets, "clip", "part-000"),
            "columbus-broadway",
            "Columbus",
            kind="clip",
            extra=[
                "--start-frame",
                "400",
                "--frame-count",
                "301",
                "--max-points",
                "1200",
                "--chunk-seconds",
                "10",
            ],
        )
        # The manifest records the selection, so it is kept, not remade.
        self.assertEqual(self.read("clip/manifest.json"), manifest)

    def test_a_settled_scene_starts_its_clip_where_its_tracks_start(self):
        # The player overlays the clip from scene time 0 and hides it unless
        # both exports share a start_ns, so the clip follows the tracks to 0.
        patched = mock.patch.object(publish_scenes, "SETTLE", True)
        patched.start()
        self.addCleanup(patched.stop)
        selection = {
            "source_start_frame": 400,
            "source_frame_count": 301,
            "method": "Highest 30-second window",
        }
        self.write(
            "clip/manifest.json",
            json.dumps({"fade_out_seconds": 5, "selection": selection}),
        )
        self.carry_over()
        extra = self.export.call_args.kwargs["extra"]
        self.assertEqual(extra[:4], ["--start-frame", "0", "--frame-count", "301"])
        written = json.loads(self.read("clip/manifest.json"))
        self.assertEqual(written["fade_out_seconds"], 5)
        self.assertEqual(written["selection"], {**selection, "source_start_frame": 0})

    def test_vantages_are_kept_as_they_are(self):
        vantages = self.write("vantages.json", '{"vantages": []}\n')
        self.carry_over()
        self.assertEqual(self.read("vantages.json"), vantages)
        self.export.assert_not_called()

    def test_a_scene_without_a_clip_does_not_gain_one(self):
        self.carry_over()
        self.export.assert_not_called()
        self.assertEqual(os.listdir(self.assets), [])


class PlanTests(unittest.TestCase):
    def test_an_unknown_site_name_stops_the_run(self):
        with self.assertRaisesRegex(SystemExit, "not in site-index.json"):
            publish_scenes.plan("archive", ["not-a-site"], "", "")

    def test_the_corpus_source_needs_a_corpus(self):
        with self.assertRaisesRegex(SystemExit, "S2_CORPUS_DIR"):
            publish_scenes.plan("corpus", [], "", "/vol")

    def test_a_corpus_directory_without_a_manifest_says_so(self):
        with tempfile.TemporaryDirectory() as empty:
            with self.assertRaisesRegex(SystemExit, "manifest.json"):
                publish_scenes.plan("corpus", [], empty, "/vol")


class NewestRunTests(unittest.TestCase):
    """Which run a replay is answered with, once one capture is replayed more than once."""

    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.db = os.path.join(held.name, "runs.db")
        patched = mock.patch.object(publish_scenes, "DB", self.db)
        patched.start()
        self.addCleanup(patched.stop)
        with contextlib.closing(sqlite3.connect(self.db)) as connection:
            connection.execute(
                "CREATE TABLE lidar_runs (run_id TEXT, created_at INTEGER,"
                " source_path TEXT, status TEXT, vrlog_path TEXT)"
            )
            connection.executemany(
                "INSERT INTO lidar_runs VALUES (?, ?, ?, ?, ?)",
                [
                    ("early", 1_000, "/vol/raw/site.pcapng", "completed", "/v/early"),
                    ("late", 2_000, "/real/raw/site.pcapng", "completed", "/v/late"),
                    ("other", 3_000, "/vol/raw/other.pcapng", "completed", "/v/other"),
                ],
            )
            connection.commit()

    def test_without_a_bound_the_newest_run_of_the_file_is_taken(self):
        self.assertEqual(publish_scenes.newest_run("site.pcapng")[0], "late")

    def test_a_run_from_before_the_start_is_not_taken(self):
        self.assertEqual(
            publish_scenes.newest_run("site.pcapng", since_ns=1_500)[0], "late"
        )
        self.assertIsNone(publish_scenes.newest_run("site.pcapng", since_ns=2_001))


class ReplayTests(unittest.TestCase):
    """What the replay start is asked for, and what a replay says it ran."""

    def scene(self):
        return {"files": ["raw/site.pcapng"], "start_secs": 60.0, "duration": 100.0}

    def replay(self, *args, **kwargs):
        calls = []

        def api(path, payload=None, timeout=900):
            calls.append((path, payload))
            return {
                "status": "started",
                "tuning_config": kwargs.get("tuning_config") or "",
            }

        with tempfile.TemporaryDirectory() as vrlog, mock.patch.object(
            publish_scenes, "api", side_effect=api
        ), mock.patch.object(publish_scenes, "stop_any_replay"), mock.patch.object(
            publish_scenes, "wait_for_idle", return_value=True
        ), mock.patch.object(
            publish_scenes.time, "sleep"
        ), mock.patch.object(
            publish_scenes, "newest_run", return_value=("run-9", "completed", vrlog)
        ) as newest:
            open(os.path.join(vrlog, "header.json"), "w").close()
            result = publish_scenes.replay(*args, **kwargs)
        starts = [payload for path, payload in calls if path.startswith("/pcap/start")]
        self.assertEqual(len(starts), 1)
        return result, starts[0], newest

    def test_a_tuning_config_is_sent_on_the_start(self):
        result, payload, _ = self.replay(
            self.scene(), tuning_config="experiments/a2.json"
        )
        self.assertEqual(payload["tuning_config"], "experiments/a2.json")
        self.assertEqual(payload["start_seconds"], 60.0)
        self.assertEqual(payload["duration_seconds"], 100.0)
        self.assertEqual(result["run_id"], "run-9")
        self.assertEqual(result["start"]["tuning_config"], "experiments/a2.json")

    def test_without_one_the_start_is_what_it_was(self):
        _, payload, _ = self.replay(self.scene())
        self.assertNotIn("tuning_config", payload)

    def test_the_run_is_looked_up_from_the_start_request(self):
        before = time.time_ns()
        _, _, newest = self.replay(self.scene())
        since = newest.call_args.kwargs["since_ns"]
        self.assertLessEqual(since, before)
        self.assertGreater(since, before - 2_000_000_000)

    def test_replay_stretch_returns_the_vrlog_and_the_run(self):
        with mock.patch.object(
            publish_scenes,
            "replay",
            return_value={"vrlog": "/v/x", "run_id": "r", "start": {}},
        ) as replay:
            replayed = publish_scenes.replay_stretch(self.scene())
            self.assertEqual(replayed["vrlog"], "/v/x")
            self.assertEqual(replayed["run_id"], "r")
        # The batch's tuning file is named on every start, so a scene never runs
        # whatever file the server last had applied.
        replay.assert_called_once_with(self.scene(), publish_scenes.TUNING_CONFIG)
        self.assertEqual(publish_scenes.TUNING_CONFIG, "tuning.defaults.json")


class AssetsTests(unittest.TestCase):
    def test_the_manifest_names_one_part_from_the_start(self):
        with tempfile.TemporaryDirectory() as assets:
            publish_scenes.write_assets_manifest(assets, "site", "A Site")
            with open(os.path.join(assets, "manifest.json")) as fh:
                manifest = json.load(fh)
        self.assertEqual(
            manifest,
            {
                "version": 1,
                "site": {"id": "site", "title": "A Site"},
                "parts": [{"url": "./part-000/", "start_seconds": 0}],
            },
        )

    def test_swap_checks_the_actual_candidate_before_retiring_any_files(self):
        vectors = publish_scenes.scene_vectors
        lane = {
            "id": "north",
            "properties": {"layer": "street_use", "kind": "travel_lane"},
        }
        with tempfile.TemporaryDirectory() as root:
            live, new = os.path.join(root, "assets"), os.path.join(root, "assets.new")
            os.mkdir(new)
            os.mkdir(live + ".old")
            previous = {"site": "placed", "features": [lane]}
            path = vectors.write_collection(previous, live)
            for candidate in (None, {**previous, "features": []}):
                if candidate is not None:
                    vectors.write_collection(candidate, new)
                with self.assertRaisesRegex(RuntimeError, "north"):
                    publish_scenes.swap_assets(new, live)
                self.assertEqual(vectors.read_background(path), previous)
                self.assertTrue(os.path.isdir(live + ".old"))
                self.assertTrue(os.path.isdir(new))
            vectors.write_collection(previous, new)
            publish_scenes.swap_assets(new, live)
            self.assertEqual(vectors.read_background(path), previous)
            self.assertFalse(os.path.exists(new))

    def test_swap_rejects_same_id_with_changed_shape_or_partial_scope(self):
        vectors = publish_scenes.scene_vectors
        a = dict(
            source_vrlog_sha256="a" * 64,
            part_start_ns="100",
            start_ns="101",
            end_ns="120",
        )
        b = dict(a, start_ns="121", end_ns="140")

        def collection(line, windows):
            return {
                "site": "placed",
                "features": [
                    {
                        "id": "north",
                        "geometry": {"type": "LineString", "coordinates": line},
                        "properties": {
                            "layer": "street_use",
                            "kind": "travel_lane",
                            "reviewed_lane_windows": windows,
                        },
                    }
                ],
            }

        line = [[0, 1], [2, 3]]
        previous = collection(line, [a, b])
        for candidate in (collection(line[::-1], [a, b]), collection(line, [b])):
            with tempfile.TemporaryDirectory() as root:
                live, new = os.path.join(root, "assets"), os.path.join(
                    root, "assets.new"
                )
                path = vectors.write_collection(previous, live)
                vectors.write_collection(candidate, new)
                with self.assertRaisesRegex(RuntimeError, "north"):
                    publish_scenes.swap_assets(new, live)
                self.assertEqual(vectors.read_background(path), previous)
                self.assertTrue(os.path.isdir(new))

    def test_a_swap_replaces_the_live_assets_whole(self):
        with tempfile.TemporaryDirectory() as root:
            live, new = os.path.join(root, "assets"), os.path.join(root, "assets.new")
            for path, name in ((live, "old"), (new, "new")):
                os.makedirs(path)
                open(os.path.join(path, name), "w").close()
            publish_scenes.swap_assets(new, live)
            self.assertEqual(os.listdir(live), ["new"])
            self.assertFalse(os.path.exists(new))
            self.assertFalse(os.path.exists(live + ".old"))


if __name__ == "__main__":
    unittest.main()


class TrailTests(unittest.TestCase):
    def run_export(self, trail=None, kind=None):
        with mock.patch.object(publish_scenes.subprocess, "run") as run:
            run.return_value = mock.Mock(returncode=0, stdout="wrote x\n", stderr="")
            publish_scenes.export(
                "run.vrlog", "out", "site", "Title", kind=kind, trail=trail
            )
        return run.call_args.args[0]

    def test_the_default_trail_is_the_online_one(self):
        self.assertEqual(publish_scenes.TRAIL, "online")
        self.assertNotIn("--smoothed-trail", self.run_export())
        self.assertNotIn("--smoothed-trail", self.run_export(kind="clip"))

    def test_a_smoothed_trail_is_asked_of_the_exports_that_carry_tracks(self):
        self.assertIn("--smoothed-trail", self.run_export(trail="smoothed"))
        self.assertIn(
            "--smoothed-trail", self.run_export(trail="smoothed", kind="clip")
        )
        self.assertNotIn(
            "--smoothed-trail", self.run_export(trail="smoothed", kind="background")
        )

    def test_the_batch_setting_is_the_default_and_an_unknown_one_is_refused(self):
        with mock.patch.object(publish_scenes, "TRAIL", "smoothed"):
            self.assertIn("--smoothed-trail", self.run_export())
            self.assertIsNone(publish_scenes.trail_problem())
        with mock.patch.object(publish_scenes, "TRAIL", "wavy"):
            self.assertIn("wavy", publish_scenes.trail_problem())
            with self.assertRaises(RuntimeError):
                self.run_export()
            with self.assertRaises(SystemExit):
                publish_scenes.main()


class LaneFieldStepTests(unittest.TestCase):
    """The lane step after each replay: the server's run form, never fatal."""

    def test_the_run_form_is_called_with_the_site_as_dataset_id(self):
        calls = []

        def fake_api(path, payload=None, timeout=900):
            calls.append(path)
            return {"high": 6, "medium": 2, "outstanding": 8}

        with mock.patch.object(publish_scenes, "api", fake_api), mock.patch.object(
            publish_scenes, "LANE_FIELDS", "on"
        ):
            marker, said = publish_scenes.land_lane_fields("columbus-broadway", "run-9")
        self.assertEqual(
            calls, ["/runs/run-9/lane-proposals?dataset_id=columbus-broadway"]
        )
        self.assertEqual(marker, "high=6,medium=2")
        self.assertIn("8 to review", said)

    def test_a_refusal_is_logged_and_the_scene_goes_on(self):
        def refusing(path, payload=None, timeout=900):
            raise RuntimeError(
                "409 on /runs/r/lane-proposals: the clip is not registered\nmore"
            )

        with mock.patch.object(publish_scenes, "api", refusing), mock.patch.object(
            publish_scenes, "LANE_FIELDS", "on"
        ):
            marker, said = publish_scenes.land_lane_fields("morg", "r")
        self.assertEqual(marker, "skipped")
        self.assertIn("not registered", said)
        self.assertNotIn("more", said)

    def test_off_calls_nothing(self):
        with mock.patch.object(publish_scenes, "api") as api, mock.patch.object(
            publish_scenes, "LANE_FIELDS", "off"
        ):
            self.assertEqual(publish_scenes.land_lane_fields("x", "r")[0], "off")
        api.assert_not_called()


class LaneStatusTests(unittest.TestCase):
    """--status shows each site's lanes when the server answers, nothing when not."""

    def test_each_dataset_id_reads_its_lanes(self):
        listed = {
            "clips": [
                {
                    "dataset_id": "a",
                    "registration": {"state": "registered"},
                    "lanes": {"latest": {"high": 4, "medium": 1}, "current": True},
                },
                {
                    "dataset_id": "b",
                    "registration": {"state": "registered"},
                    "lanes": {"current": False},
                },
                {
                    "dataset_id": "c",
                    "registration": {"state": "ambiguous"},
                    "lanes": {},
                },
                {"registration": {"state": "registered"}},
            ]
        }
        with mock.patch.object(publish_scenes, "api", return_value=listed):
            got = publish_scenes.lane_status()
        self.assertEqual(got["a"], "lanes: 4 high, 1 medium, current")
        self.assertEqual(got["b"], "lanes: none yet")
        self.assertEqual(got["c"], "ambiguous")
        self.assertEqual(len(got), 3)

    def test_no_server_leaves_the_column_blank(self):
        with mock.patch.object(
            publish_scenes, "api", side_effect=RuntimeError("refused")
        ):
            self.assertEqual(publish_scenes.lane_status(), {})
