# arrow-worker experiment harness

The implementation and [operator runbook](../../docs/platform/operations/experiment-harness.md)
cover the v0.5.2 mechanical runner. The systemd deployment keeps publication disabled.

Use a dedicated clone with local `main` checked out. Install a stamped `velocity`
binary built through `make build-velocity`, Go at `go.mod`'s exact version, libpcap development
headers and Git. The systemd unit sets `GOTOOLCHAIN=local`, so the distribution's Go is not
enough when it is older: install the toolchain the module needs (on arrow-worker,
`/usr/local/go-1.27.4`, copied from the module cache's `golang.org/toolchain@…` directory) and
put its `bin` first on the unit's `PATH`. Refresh it whenever `go.mod` raises its version. Populate the service user's Go module cache while connected. The
per-commit tool build uses `GOPROXY=off` and `GOTOOLCHAIN=local`; it never downloads
missing dependencies during a replay. The tool build uses embed stubs and does not
need Node at runtime. Building the complete `velocity` distribution still needs the
normal documentation and Typst build dependencies.

Installation, by an administrator on arrow-worker:

1. Create `/etc/sysusers.d` if the image lacks it, install `velocity-harness.sysusers` as
   `/etc/sysusers.d/velocity-harness.conf`, then run `systemd-sysusers`. If `/var` is small
   (arrow-worker's is 2.3 GB), make `/var/lib/velocity-harness` a bind mount of a directory
   on a larger disk before anything else is created there.
2. With the captures and results mounts available, install
   `velocity-harness.tmpfiles` as `/etc/tmpfiles.d/velocity-harness.conf`, then
   run `systemd-tmpfiles --create`. Check the mounts before creating directories. On the NAS
   share the `fchmod` of `/mnt/results/velocity-harness` fails with EPERM and tmpfiles exits
   73; the directory still exists and that is expected.
3. Place the dedicated clone at `/var/lib/velocity-harness/repo`, owned by
   `velocity-harness`, with local `main` checked out and a read-capable `origin`. Copy the
   Go module cache (`<GOPATH>/pkg/mod`) to `/var/lib/velocity-harness/cache/go/pkg/mod`
   while connected: the builds run with `GOPROXY=off`. Install the stamped `velocity`
   at `/usr/local/bin/velocity`.
4. Copy `arrow-worker.example.json` to `/var/lib/velocity-harness/host.json` and
   check every path, corpus and capability. The example advertises S2 captures;
   the example also maps kirk0 at the capture root and advertises `pcap:kirk`.
   Verify those reads as the service user. Corpus-specific `capture_root` replaces both
   legacy path fields, so Kirk can sit beside `s2` without moving or copying captures.
   On macOS set it to the corresponding `/Volumes/...` directory in the local host profile.
   Selection checks each scoring unit’s reference binding and file availability before
   building or replaying. Labels and frozen scoring references remain separate prerequisites; advertise
   `labels:kirk` only when they are installed and verified. The NAS
   refuses `O_EXCL` and `chmod`, so the example keeps `evidence_root` there with
   `stage_attempts` and a local `build_root` ([runbook](../../docs/platform/operations/experiment-harness.md)).
5. Create the eligibility inputs the unit's `VELOCITY_*` variables name. The use ledger is a
   database at schema 70 or later: as the service user run
   `velocity data migrate --db-path /var/lib/velocity-harness/eligibility.db up` (without
   `--db-path` the command creates `sensor_data.db` in the current directory). The cohort
   manifest is the checked-in `config/cohorts/cohort-manifest.json`; development replays are
   refused for any capture it does not assign, and the S2 sites are unassigned until the
   owner assigns them.
6. Omit `publish` from the host profile and keep `-no-publish` in the unit.
   Leave GitHub App keys and write credentials off the worker. Git fetch uses
   read access. Keep the local disk floor at 22 GB plus each job's requirement.
7. As the service user, run a dry tick with `-no-publish -dry-run`. Use a separate
   evidence root and local status directory for an approved fixture. Run it with
   `-offline -no-publish` and validate its note with `velocity experiments check-note`.
8. From this directory, install the helpers and units as root. Review the alert
   unit's operator account and the watchdog's mount sources on other hosts.

   ```sh
   install -d /usr/local/libexec
   install -m 0755 check-build.sh /usr/local/libexec/velocity-harness-check-build
   install -m 0755 watch.py /usr/local/libexec/velocity-harness-watch
   install -m 0755 alert.py /usr/local/libexec/velocity-harness-alert
   install -m 0644 velocity-harness*.service velocity-harness*.timer /etc/systemd/system/
   systemctl daemon-reload
   systemctl enable --now velocity-harness.timer
   systemctl start velocity-harness.service
   systemctl enable --now velocity-harness-watch.timer
   systemctl start velocity-harness-watch.service
   ```

9. Check both timers, the service journal and the local status files. Include
   `if [ -s "$HOME/.local/state/velocity-harness/alert" ]; then cat "$HOME/.local/state/velocity-harness/alert" >&2; fi`
   in the operator's interactive Bash startup for alerts across logins. Test
   watchdog behaviour with `python3 -B -m unittest discover -s deploy/harness` from
   the repository root. A week of observation and an interruption/resume drill
   are separate acceptance work.

For a Go update, use the service account with the unit's Go paths, a disposable
copy of the tracked `go.mod` and `go.sum`, and a connected maintenance session.
Run `go mod download` with the normal proxy and checksum verification enabled,
check the module files for changes, then run `go mod verify` offline. After a
cache repair, remove the service's `status/build-ready` stamp and start a tick to
force a fresh offline build. Never clear the offline module cache during cleanup.

The service opens no port, has no sudo access, reads captures read-only and kills
its entire process group on stop. It can write its own clone, cache and evidence
paths.

For read-only storage surveys, verified NAS archival, and guarded retirement of old
linked worktrees, see [worker storage hygiene](../../docs/platform/operations/worker-hygiene.md).
Keep the offline module cache and active service data out of cleanup batches.
