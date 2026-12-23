#!/usr/bin/python3
"""Notify the operator on SSH and persist an alert for the next login."""

import os
from pathlib import Path
import re
import stat
import subprocess
import time


def notify(message):
    print(message, flush=True)
    sessions = subprocess.check_output(
        ["loginctl", "list-sessions", "--no-legend", "--no-pager"], text=True, timeout=5
    )
    terminals = set()
    for line in sessions.splitlines():
        fields = line.split()
        if len(fields) < 3 or fields[1] != str(os.getuid()):
            continue
        result = subprocess.run(
            ["loginctl", "show-session", fields[0], "-p", "TTY", "--value"],
            capture_output=True,
            text=True,
            timeout=4,
        )
        tty = result.stdout.strip()
        if not re.fullmatch(r"pts/\d+", tty) or tty in terminals:
            continue
        terminals.add(tty)
        try:
            fd = os.open(
                "/dev/" + tty, os.O_WRONLY | os.O_NOFOLLOW | os.O_NOCTTY | os.O_NONBLOCK
            )
            try:
                info = os.fstat(fd)
                if info.st_uid == os.getuid() and stat.S_ISCHR(info.st_mode):
                    os.write(fd, f"\r\n{message}\r\n".encode())
            finally:
                os.close(fd)
        except OSError:
            continue


def main():
    marker = Path.home() / ".local/state/velocity-harness/alert"
    marker.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    failed = []
    for name in ("velocity-harness", "velocity-harness-watch"):
        state = subprocess.check_output(
            ["systemctl", "show", name + ".service", "-p", "ActiveState", "--value"],
            text=True,
        )
        if state.strip() == "failed":
            failed.append(name)
    if not failed:
        if marker.exists():
            marker.unlink()
            notify("Velocity harness monitoring recovered.")
        return
    message = "Velocity harness alert. Inspect " + " and ".join(
        "journalctl -u " + unit for unit in failed
    )
    if (
        marker.exists()
        and marker.read_text().strip() == message
        and time.time() - marker.stat().st_mtime < 3600
    ):
        return
    marker.write_text(message + "\n")
    notify(message)


if __name__ == "__main__":
    main()
