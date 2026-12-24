#!/usr/bin/env python3
"""Compatibility entry point for D-32/D-37 checks; use the single tag parser."""

from pathlib import Path
import subprocess
import sys

if __name__ == "__main__":
    raise SystemExit(subprocess.call([
        sys.executable,
        str(Path(__file__).with_name("backlog-tags.py")),
        "--check",
        *sys.argv[1:],
    ]))
