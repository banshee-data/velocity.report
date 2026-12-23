#!/bin/bash
# Run after a successful tick, using the same offline environment as the worker.
set -euo pipefail
commit=$(git rev-parse HEAD)
stamp="$HOME/status/build-ready"
fingerprint="$commit $(go version)"
if [[ -f "$stamp" && $(cat "$stamp") == "$fingerprint" ]]; then
    exit 0
fi

# Keep generated embeds, executables and build products out of the scheduler clone.
python3 - <<'PY'
import json, os, pathlib, shutil
profile = json.loads((pathlib.Path.home() / "host.json").read_text())
if shutil.disk_usage(os.environ["TMPDIR"]).free < (profile["disk_floor_gb"] + 1) * 1e9:
    raise SystemExit("Offline build check needs 1 GB above the harness disk floor")
PY
stage=$(mktemp -d "$TMPDIR/readiness.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
go mod verify
git archive "$commit" | tar -x -C "$stage"
make -C "$stage" build-experiment-tools GIT_SHA="$commit" EXPERIMENT_TOOLS_DIR="$stage/bin"
for name in lidar-state-estimation-baseline lidar-box-eval lidar-ground-truth-eval; do
    "$stage/bin/$name" -version 2>&1 | grep -F "git sha:  $commit"
done
printf '%s\n' "$fingerprint" > "$stage/verified"
mv "$stage/verified" "$stamp"
