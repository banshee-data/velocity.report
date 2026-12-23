"""Offline checks for the arrow-worker watchdog and operator notification."""

import datetime
import json
import os
import pty
import select
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import alert
import watch


class TestWatch(unittest.TestCase):
    def test_thresholds(self):
        for state, active, age, healthy in [
            ("idle", False, 2700, True),
            ("idle", False, 2701, False),
            ("paused", False, 60, True),
            ("checking", True, 901, False),
            ("running host0099", True, 900, True),
            ("running host0099", True, 901, False),
            ("running host0099", False, 1, False),
            ("idle", False, -61, False),
            ("error", False, 0, False),
            ("unknown", False, 1, False),
        ]:
            with self.subTest(state=state, age=age):
                status = dict(state=state, updated="1970-01-01T00:00:00Z")
                self.assertEqual(not watch.health(status, age, active), healthy)

    def test_service_and_mounts(self):
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        status = dict(state="idle", updated=now, skipped={"sync": "error"})
        with tempfile.TemporaryDirectory() as folder, patch.object(
            Path, "home", return_value=Path(folder)
        ), patch("watch.subprocess.check_output", return_value="failed\n\ninactive\n"):
            directory = Path(folder) / "status"
            directory.mkdir()
            (directory / "heartbeat.json").write_text(json.dumps(status))
            (directory / "last-run.json").write_text('{"state":"failed"}')
            issues = list(watch.problems())
            self.assertIn("timer is inactive", issues)
            self.assertIn("last systemd tick or offline build failed", issues)
            self.assertIn("Git synchronisation failed", issues)
            self.assertIn("last experiment: failed", issues)

    def test_operator_terminal(self):
        master, slave = pty.openpty()
        self.addCleanup(os.close, slave)
        self.addCleanup(os.close, master)
        sessions = f"1 {os.getuid()} operator\n2 {os.getuid()} operator\n"
        with patch("alert.subprocess.check_output", return_value=sessions), patch(
            "alert.subprocess.run"
        ) as show, patch("builtins.print"):
            show.return_value.stdout = os.ttyname(slave).removeprefix("/dev/")
            alert.notify("test heartbeat warning")
        self.assertTrue(select.select([master], [], [], 1)[0])
        self.assertEqual(os.read(master, 4096).count(b"test heartbeat warning"), 1)

    def test_alert_and_recovery(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(
            Path, "home", return_value=Path(folder)
        ), patch(
            "alert.subprocess.check_output", return_value="failed\n"
        ) as systemctl, patch(
            "alert.notify"
        ) as notify:
            marker = Path(folder) / ".local/state/velocity-harness/alert"
            alert.main()
            self.assertIn("journalctl -u velocity-harness-watch", marker.read_text())
            alert.main()
            notify.assert_called_once()
            systemctl.return_value = "inactive\n"
            alert.main()
            self.assertFalse(marker.exists())
            notify.assert_called_with("Velocity harness monitoring recovered.")
