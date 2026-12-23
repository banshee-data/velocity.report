#!/usr/bin/python3
"""Check the worker's local heartbeat independently of the NAS."""

import datetime
import json
import pathlib
import subprocess
import sys
import time


def health(status, now, starting):
    age = now - datetime.datetime.fromisoformat(status["updated"]).timestamp()
    state = status["state"]
    running = state == "checking" or state.startswith("running ")
    if age < -60 or age > (900 if running else 2700):
        return f"heartbeat clock or freshness problem ({int(age)}s, {state})"
    if state == "error":
        return "scheduler reported an error"
    if running and not starting:
        return "tick ended without a final heartbeat"
    if "sync" in status.get("skipped", {}):
        return "Git synchronisation failed"
    for slug, reason in status.get("skipped", {}).items():
        if reason.startswith(("disk wait", "staging archive wait", "failed")):
            return f"{slug}: {reason}"
    if state not in ("idle", "paused") and not running:
        return f"unexpected state {state}"
    return ""


def problems():
    output = subprocess.check_output(
        [
            "systemctl",
            "show",
            "velocity-harness.service",
            "velocity-harness.timer",
            "-p",
            "ActiveState",
            "--value",
        ],
        text=True,
        timeout=10,
    )
    service, timer = output.strip().split()
    if timer != "active":
        yield f"timer is {timer}"
    if service == "failed":
        yield "last systemd tick or offline build failed"
    directory = pathlib.Path.home() / "status"
    status = json.loads((directory / "heartbeat.json").read_text())
    issue = health(status, time.time(), service in ("active", "activating"))
    if issue:
        yield issue
    last = directory / "last-run.json"
    if last.exists():
        run = json.loads(last.read_text())
        if run.get("publish_error"):
            yield "publication error"
        if run["state"] in ("failed", "disk wait", "staging archive wait"):
            yield "last experiment: " + run["state"]
    mounts = pathlib.Path("/proc/self/mountinfo").read_text().splitlines()
    for folder, mode in [("results", "rw"), ("captures", "ro")]:
        source = f"arrow-local:/mnt/arrow/banshee/{folder}"
        if not any(
            line.split()[4] == "/mnt/" + folder
            and line.split(" - ")[1].split()[1] == source
            and mode in line.split()[5].split(",")
            for line in mounts
        ):
            yield f"expected {mode} NAS mount missing at /mnt/{folder}"


if __name__ == "__main__":
    errors = list(problems())
    if errors:
        sys.exit("Velocity harness alert: " + ", ".join(errors))
    print("Velocity harness timer, heartbeat and mounts OK")
