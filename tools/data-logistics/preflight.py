"""Check storage before an unattended phase. With -- COMMAND, serialise guarded phases."""

from __future__ import annotations

import argparse
import fcntl
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys

# -I omits the script directory. Only load the supervisor beside this file.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import storage_watch as watch

sys.path.pop(0)

GIB = watch.GIB
LIDAR = Path("/Volumes/lidar")
STATE = Path.home() / ".local/state/data-logistics"


def internal_worktrees() -> list[Path]:
    """Count present linked checkouts on the home device, including detached ones."""
    data = subprocess.check_output(
        ["git", "worktree", "list", "--porcelain", "-z"], timeout=15
    )
    records = data.rstrip(b"\0").split(b"\0\0")
    home_device = Path.home().stat().st_dev
    paths = []
    remnants = 0
    for i, record in enumerate(records):
        first = record.split(b"\0", 1)[0]
        if not first.startswith(b"worktree /"):
            raise ValueError("cannot read the Git worktree inventory")
        path = Path(os.fsdecode(first[9:]))
        if i and b"\0prunable" in record:
            # A stale registration may still contain valuable files. The disk
            # reserve accounts for them, but these are not usable checkouts.
            remnants += 1
            continue
        device = path.stat().st_dev
        if i == 0:
            if device != home_device:
                raise ValueError("primary checkout must be on the home volume")
        elif device == home_device:
            paths.append(path)
    if remnants:
        print(
            f"{remnants} stale registrations excluded, inspect residual files separately"
        )
    return paths


def allocated(paths: list[Path]) -> int:
    """Count ignored outputs too. An incomplete walk must not admit a checkout."""
    total = 0
    for path in paths:
        size = subprocess.check_output(["du", "-skx", str(path)], timeout=30)
        total += int(size.split(maxsplit=1)[0]) * 1024
    return total


def verify_lidar(uuid: str, outputs: list[Path]) -> None:
    if not uuid or not LIDAR.is_mount():
        raise ValueError("missing pinned volume UUID or lidar mount")
    info = plistlib.loads(
        subprocess.check_output(
            ["/usr/sbin/diskutil", "info", "-plist", str(LIDAR)], timeout=10
        )
    )
    if (
        info.get("VolumeUUID", "").lower() != uuid.lower()
        or info.get("MountPoint") != str(LIDAR)
        or info.get("Internal") is not False
        or info.get("WritableVolume") is not True
    ):
        raise ValueError("unexpected or read-only lidar volume")
    for output in outputs:
        real = output.resolve(strict=True)
        if (
            not real.is_dir()
            or LIDAR not in real.parents
            or real.stat().st_dev != LIDAR.stat().st_dev
            or not os.access(real, os.W_OK)
        ):
            raise ValueError(
                f"expected an existing writable directory on lidar: {output}"
            )


def enough(path: Path, floor: int, estimate: int) -> bool:
    free = shutil.disk_usage(path).free
    print(
        f"{path}  {free / GIB:.1f} GiB free, {estimate} GiB peak growth, {floor} GiB reserve"
    )
    return free >= (floor + estimate) * GIB


def external_checkout() -> bool:
    return Path.cwd().stat().st_dev != Path.home().stat().st_dev


def check(args: argparse.Namespace) -> bool:
    ok = enough(Path.home(), args.internal_floor, args.internal_gib)
    for name, path in destinations(args).items():
        if watch.forecast_hold(STATE, name, path):
            print(f"HOLD {name} projected to reach reserve within 15 minutes")
            ok = False
    if args.linked_gib and external_checkout():
        # A checkout on the evidence disk can fill it even during an otherwise
        # internal build. Require that destination in the managed job's budget.
        if not args.lidar_gib or LIDAR not in Path.cwd().parents:
            print("HOLD external checkout needs an explicit lidar budget")
            ok = False
    if args.new_worktree or args.linked_gib:
        paths = internal_worktrees()
        print(f"{len(paths)} internal linked checkouts, limit {args.max_linked}")
        if len(paths) + int(args.new_worktree) > args.max_linked:
            ok = False
        elif ok:
            size = allocated(paths)
            print(
                f"{size / GIB:.2f} GiB linked, {args.linked_gib} GiB growth, limit {args.max_linked_gib} GiB"
            )
            ok = size + args.linked_gib * GIB <= args.max_linked_gib * GIB
            # Recheck free space after the potentially slow directory walk.
            ok = enough(Path.home(), args.internal_floor, args.internal_gib) and ok
    if args.lidar_gib:
        verify_lidar(args.lidar_uuid, args.lidar_output)
        ok = enough(LIDAR, args.lidar_floor, args.lidar_gib) and ok
    return ok


def destinations(args):
    paths = {"internal": Path.home()}
    if args.lidar_gib:
        paths["lidar"] = LIDAR
    return paths


CHECK_ERRORS = (
    OSError,
    ValueError,
    subprocess.SubprocessError,
    plistlib.InvalidFileException,
)


def sample() -> int:
    readings = {}
    for name, path in (("internal", Path.home()), ("lidar", LIDAR)):
        try:
            if name == "lidar":
                verify_lidar(os.environ.get("VR_LIDAR_UUID", ""), [])
            readings[name] = (path.stat().st_dev, shutil.disk_usage(path).free)
        except CHECK_ERRORS:
            readings[name] = None
    watch.sample(STATE, readings)
    return 0


def pressure(args) -> str:
    try:
        for name, path in destinations(args).items():
            if name == "lidar":
                verify_lidar(args.lidar_uuid, args.lidar_output)
            if shutil.disk_usage(path).free <= watch.LIMITS[name][2] * GIB:
                return f"{name} critical"
    except CHECK_ERRORS:
        return f"cannot verify {name}"
    return ""


def recovered(args) -> bool:
    try:
        return check(args) and all(
            shutil.disk_usage(path).free >= watch.LIMITS[name][0] * GIB
            for name, path in destinations(args).items()
        )
    except CHECK_ERRORS:
        return False


def build_environment(args) -> dict:
    home = Path.home()
    env = os.environ.copy()
    env["VR_STORAGE_MANAGED"] = "1"
    env["VR_STORAGE_LIDAR_GIB"] = str(args.lidar_gib)
    if sys.platform == "darwin":
        env.update(
            GOCACHE=str(home / "Library/Caches/go-build"),
            GOMODCACHE=str(home / "go/pkg/mod"),
            PNPM_CONFIG_STORE_DIR=str(home / "Library/pnpm/store"),
            PIP_CACHE_DIR=str(home / "Library/Caches/pip"),
        )
        scratch = home / ".cache/velocity-report/agent-build/tmp"
        if scratch.is_dir() and scratch.stat().st_dev == home.stat().st_dev:
            env["GOTMPDIR"] = str(scratch)
    session = Path(__file__).with_name("session.mk").resolve()
    if session.is_file() and session.parent.name == "agent-storage":
        inherited = env.get("MAKEFILES", "").split()
        if str(session) not in inherited:
            env["MAKEFILES"] = " ".join([str(session), *inherited])
    return env


def preparing_worktree() -> bool:
    """Git's files backend exposes the pending checkout before HEAD is committed."""
    registry = Path(__file__).resolve().parent.parent / "worktrees"
    if not registry.exists():
        return False
    pending = []
    for entry in registry.iterdir():
        if (entry / "HEAD.lock").exists() and not (entry / "HEAD").exists():
            pending.append(entry)
        elif (entry / "locked").exists() and (
            entry / "locked"
        ).read_bytes().strip() == b"initializing":
            raise ValueError("another checkout is still being populated")
    if not pending:
        return False
    if len(pending) != 1:
        raise ValueError("concurrent checkout creation, retry one at a time")
    gitfile = (pending[0] / "gitdir").read_bytes().rstrip(b"\n")
    path = Path(os.fsdecode(gitfile)).parent
    if not path.is_absolute() or path.stat().st_dev != Path.home().stat().st_dev:
        raise ValueError("new checkout must be on the internal device")
    return True


def positive(value: str) -> int:
    n = int(value)
    if n < 1:
        raise argparse.ArgumentTypeError("expected a positive whole number")
    return n


def main(argv: list[str]) -> int:
    if argv == ["--watch", "sample"]:
        return sample()
    if argv in (["--watch"], ["--watch", "status"], ["--watch", "resume"]):
        return watch.control(STATE, argv[-1])
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--internal-gib",
        type=positive,
        required=True,
        help="peak additional internal GiB including checkout growth",
    )
    p.add_argument("--internal-floor", type=positive, default=48)
    p.add_argument("--git-hook", action="store_true", help=argparse.SUPPRESS)
    p.add_argument("--new-worktree", action="store_true")
    p.add_argument(
        "--linked-gib",
        type=positive,
        default=0,
        help="part of the internal estimate written within linked checkouts",
    )
    p.add_argument("--max-linked", type=positive, default=8)
    p.add_argument("--max-linked-gib", type=positive, default=16)
    p.add_argument("--lidar-gib", type=positive, default=0)
    p.add_argument("--lidar-floor", type=positive, default=128)
    p.add_argument("--lidar-output", type=Path, action="append", default=[])
    p.add_argument("--lidar-uuid", default=os.environ.get("VR_LIDAR_UUID", ""))
    # The pending directory is already in Git's inventory at this point.
    if argv == ["--git-hook"]:
        argv = [*argv, "--internal-gib", "2", "--linked-gib", "2"]
    split = argv.index("--") if "--" in argv else len(argv)
    args = p.parse_args(argv[:split])
    command = argv[split + 1 :]
    if split < len(argv) and not command:
        p.error("missing command after --")
    if args.new_worktree and not args.linked_gib:
        p.error("a new worktree needs --linked-gib")
    # A shell alias runs at the checkout root. Charge an unspecified
    # linked phase its entire estimate rather than skipping the inventory.
    if command and not args.linked_gib and Path(".git").is_file():
        args.linked_gib = args.internal_gib
    if args.linked_gib > args.internal_gib:
        p.error("--internal-gib must include --linked-gib")
    if bool(args.lidar_output) != bool(args.lidar_gib):
        p.error("supply --lidar-output and --lidar-gib together")
    try:
        fd = None
        if args.git_hook and not preparing_worktree():
            return 0
        if command:
            STATE.mkdir(parents=True, exist_ok=True)
            # Only the foreground supervisor owns this per-user lock.
            fd = os.open(
                STATE / "phase.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600
            )
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                print("HOLD another guarded phase is running", file=sys.stderr)
                return 1

        if not check(args):
            print("HOLD storage budget exceeded", file=sys.stderr)
            return 1
        print("PASS storage preflight", flush=True)
        if command:
            return watch.supervise(
                STATE,
                command,
                build_environment(args),
                lambda: pressure(args),
                lambda: recovered(args),
            )
        return 0
    except CHECK_ERRORS as exc:
        print(f"HOLD cannot verify storage: {exc}", file=sys.stderr)
        return 2
    finally:
        if fd is not None:
            os.close(fd)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
