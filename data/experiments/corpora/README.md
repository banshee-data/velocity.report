# Experiment corpora

`first-segment-corpus.json` and `first-segment-site-index.json` select the first indexed
capture from each of the 23 tuning and screening sites in
`tools/s2-archive/site-index.json`. Embarcadero–Folsom is held out and omitted.
Capture order and compass bearings come from that index. These are authored input
manifests, not experiment output; source bytes are hashed again before each replay.

`kirk-labelled-corpus.json` and `kirk-labelled-site-index.json` select the
existing kirk0 capture for development scoring. The name identifies the specs'
corpus contract; labels and frozen scoring references must be supplied separately.
Host-specific mount paths belong in the harness host profile's per-corpus
`capture_root`, never in these portable indexes.

## Verify the portable catalogue

[The capture catalogue](capture-catalogue.json) pins the ordered 23 first segments
and Kirk0 by corpus, case, capture ID, filename, length and SHA-256. Version 1
covers one PCAPNG per case, including captures named `.pcap`. The selected
`kirk-labelled` subset is Kirk0 only. Do not substitute Kirk1, trimmed placements
or another segment. Eligibility, labels, calibration and permitted uses remain
separate checks.

Run the verifier from the repository root using the same Git revision on both
machines. It reads about 19.1 GB per host without copying captures, fetching,
publishing or executing a replay. An unsuccessful check exits non-zero, lists
bad inputs on stderr and emits no receipt. Keep receipts outside Git.

On Arrow, use the live service account and its host profile. For a checkout
without a service installation, the [example](../../../deploy/harness/arrow-worker.example.json)
provides the same archive bindings.

```sh
go run ./cmd/tools/experiments verify-captures \
  -host deploy/harness/arrow-worker.example.json > "$HOME/arrow-captures.json"
```

On Hydra, inspect the archive under `/Volumes/lidar/lidar/pcaps`. Copy the
[verification profile](../../../deploy/harness/hydra.captures.json) outside the
repository if local mounts differ. Confirm the checksum of Arrow's receipt
using the value supplied with the handoff. Set `ARROW_RECEIPT` to that file.

```sh
go run ./cmd/tools/experiments verify-captures \
  -host deploy/harness/hydra.captures.json \
  -compare "$ARROW_RECEIPT" > "$HOME/hydra-captures.json"
```

The two receipts have different worker names and UTC completion times. Compare
their ordered `catalogue` fields. Use trusted, recent receipts. They describe the
bytes at verification time and are not signed attestations. If no receipt is
available, omit `-compare` for a local check only. Do not claim cross-host parity
until both scans have succeeded against the same catalogue.

### Resolving a failure

- Run with a clean checkout and current host bindings. A corpus `capture_root`
  replaces the global root and subdirectory. A `case_subdirs` entry then replaces
  the subdirectory for that case, relative to its effective root. Use `.` for
  the root itself. Check both the basename and SHA before adopting a new path.
- Arrow's `s2/s2-sf-0.pcapng` is an SMB link stub. The override selects the
  archive-root file for `ashbury-downey-full-20260901`. On Hydra check the actual
  bytes at the indexed path. If the real capture lives at the root, set
  `"case_subdirs": {"ashbury-downey": "."}` under `d2-first-segment` in the
  local profile. Keep the historical link identity out of replay.
- A changed digest requires provenance review. Never overwrite a trusted digest
  with a newly observed value automatically. Review changes to case membership,
  site order, capture identity and cohort assignment together.
- A count-only spec needs explicit `cases.sites` for unattended baseline or box
  replay. The worker reports `capture wait` before taking a retry when an input
  fails preflight. Correct the mapping or supply the verified capture, then let
  the next tick retry. A dry tick checks selection only.
