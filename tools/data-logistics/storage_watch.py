"""Bounded disk samples and supervision of a single foreground process group."""

from __future__ import annotations

import fcntl
import json
import os
from pathlib import Path
import secrets
import signal
import subprocess
import sys
import tempfile
import time

GIB = 1024**3
# Recovery target, admission floor and critical free space in GiB.
LIMITS = {"internal": (64, 48, 32), "lidar": (192, 128, 64)}
INTERVAL = 30
POLL = 5


def read(path: Path) -> dict:
    try:
        return json.loads(path.read_text())
    except FileNotFoundError:
        return {}


def write(path: Path, value: dict) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        try:
            tmp.write(json.dumps(value).encode())
            tmp.close()
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def notify(message: str) -> None:
    print(message, file=sys.stderr, flush=True)
    if sys.platform == "darwin":
        try:
            subprocess.run(
                [
                    "/usr/bin/osascript",
                    "-e",
                    'on run argv\n display notification (item 1 of argv) with title "Velocity storage"\nend run',
                    message,
                ],
                timeout=5,
                check=False,
                capture_output=True,
            )
        except (OSError, subprocess.SubprocessError):
            pass


def sample(state: Path, readings: dict) -> dict:
    """Use a five-minute window, invalidating history on a gap or device change."""
    file = state / "storage.json"
    old = read(file)
    now = int(time.time())
    result = {"at": now, "devices": {}}
    changes = []
    for name, reading in readings.items():
        target, floor, critical = LIMITS[name]
        prev = old.get("devices", {}).get(name, {})
        level = "unavailable"
        info = {}
        if reading is not None:
            device, free = reading
            points = []
            if prev.get("device") == device and 0 <= now - old["at"] <= 3 * INTERVAL:
                points = [p for p in prev["history"] if now - 300 <= p[0] < now]
            points = (points + [[now, free]])[-11:]
            age = now - points[0][0]
            rate = (points[0][1] - free) / age if age >= 60 else 0
            if free <= critical * GIB:
                level = "critical"
            elif free <= floor * GIB:
                level = "hold"
            elif free - 900 * max(0, rate) <= floor * GIB:
                level = "forecast"
            elif free < target * GIB:
                level = "low"
            else:
                level = "ok"
            info = {"device": device, "free": free, "history": points}
        result["devices"][name] = dict(info, level=level)
        if level != prev.get("level") and (prev or level != "ok"):
            changes.append(f"{name} {level}")
    write(file, result)
    if changes:
        notify(", ".join(changes) + ". Check git vr-watch status.")
    return result


def forecast_hold(state: Path, name: str, path: Path) -> bool:
    snap = read(state / "storage.json")
    last = snap.get("devices", {}).get(name, {})
    return (
        last.get("level") == "forecast"
        and 0 <= time.time() - snap["at"] <= 3 * INTERVAL
        and last["device"] == path.stat().st_dev
    )


def control(state: Path, action: str) -> int:
    job = read(state / "job.json")
    if job:
        try:
            phase = (state / "phase.lock").open("rb")
        except FileNotFoundError:
            print("Missing phase lock. Check the previous job.", file=sys.stderr)
            return 1
        with phase as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                pass
            else:
                print(
                    "Stale phase record. Check the previous job before retrying.",
                    file=sys.stderr,
                )
                return 1
    if action == "resume":
        if job.get("status") != "paused":
            print("No paused job", file=sys.stderr)
            return 1
        write(state / "resume.json", {"token": job["token"]})
        print(
            "Resume requested. The supervisor will recheck the budget and recovery targets."
        )
        return 0
    snap = read(state / "storage.json")
    age = int(time.time()) - snap.get("at", 0)
    fresh = 0 <= age <= 3 * INTERVAL
    print(f"Sampler {str(age) + 's ago' if fresh else 'stale or missing'}")
    for name, item in snap.get("devices", {}).items():
        free = f"{item['free'] / GIB:.1f} GiB free" if "free" in item else "unverified"
        print(f"{name} {free}, {item['level']}")
    print("Managed phase", job.get("status", "idle"), job.get("reason", ""))
    return 0 if fresh else 1


def supervise(state: Path, command: list[str], env: dict, pressure, recovered) -> int:
    """Only signal the session we just started. Never restore process IDs from disk."""
    job = state / "job.json"
    request = state / "resume.json"
    paused = None
    proc = subprocess.Popen(command, env=env, start_new_session=True)

    def send(sig):
        try:
            os.killpg(proc.pid, sig)
        except ProcessLookupError:
            pass

    def cancel(sig, frame):
        send(sig)
        # A cancellation may be pending on a stopped process. Only the
        # checked resume path may release the group to handle that signal.

    handlers = {}
    try:
        for sig in (signal.SIGHUP, signal.SIGTERM, signal.SIGINT):
            handlers[sig] = signal.signal(sig, cancel)
        write(job, {"status": "running"})
        while proc.poll() is None:
            if not paused:
                reason = pressure()
                if reason:
                    paused = secrets.token_hex(16)
                    send(signal.SIGSTOP)
                    write(job, {"status": "paused", "reason": reason, "token": paused})
                    notify(
                        f"Paused managed job ({reason}). Recover space, then git vr-watch resume."
                    )
            elif read(request).get("token") == paused:
                request.unlink(missing_ok=True)
                if recovered():
                    send(signal.SIGCONT)
                    paused = None
                    write(job, {"status": "running"})
                    notify("Managed job resumed after storage checks.")
                else:
                    write(
                        job,
                        {
                            "status": "paused",
                            "reason": "recovery checks failed",
                            "token": paused,
                        },
                    )
                    notify("Storage hold remains. Request resume again after recovery.")
            try:
                proc.wait(timeout=POLL)
            except subprocess.TimeoutExpired:
                pass
        return proc.returncode if proc.returncode >= 0 else 128 - proc.returncode
    finally:
        for sig, handler in handlers.items():
            signal.signal(sig, handler)
        if proc.poll() is None:
            # A supervisor error must not leave a writer running unsupervised.
            send(signal.SIGSTOP)
            notify(
                "Storage supervisor failed. Check stopped process group "
                + str(proc.pid)
            )
        else:
            job.unlink(missing_ok=True)
            request.unlink(missing_ok=True)
