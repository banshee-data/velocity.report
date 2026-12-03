# Mobile replay and packet contract

This is the proposed v1 contract between a mobile file-replay UI and the velocity.report engine. The app-target decision is [recorded separately](../../ui/ios-capture-and-perception.md). The only executable boundary in the new target today is coordinated, read-only file inspection.

## What the operator can do in v1

Choose a closed PCAP or PCAPNG in Files, inspect it, select the Pandar40P UDP destination port and start one foreground analysis. Show phase, filtered packet count, progress when a denominator is known, and Cancel. At completion show capture time range, rotations and result files. Raw capture counts and filtered LiDAR counts have separate labels. A damaged container, an empty selection and a well-formed partial sweep need different explanations.

The shell can inspect in place. For analysis Swift obtains a coordinated read and streams a snapshot into an app-owned per-job directory, checking space and handling provider/download failure, short reads and disk-full errors. Close and release the security-scoped URL before calling Go. For a rolling session, stage and hash each selected file separately, then submit the ordered sequence as one job. Hash single-file inputs the same way, restrict engine input/output to job-owned paths, and never modify the imported original. Treat provider storage and external media removal as ordinary failures.

## App to engine

The feasibility spike calls `RunCapture(path, outDir, udpPort)` synchronously off the UI thread. Keep that narrow binding for the comparison. For a shippable wrapper, put job state, cancellation and publication behind one owner. A Swift worker may own the lifecycle if Go exposes progress and a cooperative cancellation handle. Agree those semantics before exposing a remote service or a generic API.

| Proposed operation       | Contract                                                                                                                                                                                                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Capabilities()`         | Contract major/minor, engine build, supported inputs, profiles and manifest major. Advertise only working features.                                                                                                                                                                                      |
| `StartAnalysis(request)` | One immutable staged input, or an ordered list when the runner advertises `ordered_inputs`, plus port, named tuning profile and client request ID. Return a job ID promptly. Reject concurrent distinct jobs as busy. An identical retry returns the same ID. Reuse with different inputs is a conflict. |
| `GetStatus(id)`          | A monotonic revision, state, phase, optional work counters and stable failure code plus operator detail. Poll at UI rate.                                                                                                                                                                                |
| `CancelAnalysis(id)`     | Idempotent. A cancellation checked before the publication commit wins. After commit it returns success for the completed job. No work or output may leak into the next job.                                                                                                                              |
| `GetResultManifest(id)`  | Available after success. Return safe relative paths, sizes and digests, engine and tuning fingerprints, ordered input hashes, join grades, port, counts, time range and artifact schema versions. Use decimal strings for epoch nanoseconds crossing JSON.                                               |

A job moves from queued to running, then succeeds, fails or is cancelled. On loss of foreground request cooperative cancellation in v1. A killed process may never run cleanup. Persist the job ID before acknowledging it, write outputs privately and atomically publish a completion manifest last. On restart recognise a committed result, mark any other active job interrupted and discard only its job-owned scratch. Preserve retryable inputs. Suggested stable errors include `invalid_capture`, `unsupported_link_type`, `ambiguous_source`, `no_matching_packets`, `missing_packet_time`, `partial_sweep`, `out_of_space` and `interrupted`.

Use a small UTF-8 JSON envelope for coarse requests and summaries if a structured value exceeds gomobile's binding types. New optional fields and advertised optional features are minor changes. Reject an unknown required feature or incompatible major before processing. Version the manifest separately so an older app can still read a saved result. Test oldest-supported requests and unknown optional fields against each wrapper change. Keep raw packets, points and frame geometry outside this envelope.

The single-file request remains valid. The sequence form is mutually exclusive with it. Deduplicate retries by ordered content hashes and analysis parameters. Reject a sequence on an older runner before starting. A successful job may list a separately versioned local scene manifest for the tracks export. [Five-minute captures and iPad trails](../../ui/ipad-scene-replay.md)

## Packet interface for future adapters

This is a logical L1 input shape and lifetime rule, sketched for review. Keep it inside Go until two real sources need it. One request carries staged paths across the mobile bridge per job. PCAP and PCAPNG supply recorded datagrams through the existing file reader. A future live consumer could accept the same shape from the one socket owner.

```text
Packet
  ordinal                 original record order or live receive order
  source                  stream identity; file section + interface when available
  captureTime?            Unix seconds + fractional ticks and resolution, clock provenance
  sender?, destination?   address and UDP port when known
  capturedLen, originalLen, linkType?   frame lengths and encapsulation when known
  payload                 borrowed, immutable UDP data
Consume(packet) -> continue | stop(error)
```

| Rule                                                | Consequence                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preserve arrival order and timestamp meaning        | Never sort by time or silently use wall time during file replay. Preserve coarse precision, missing time and regressions. Sensor time decoded from payload is a distinct clock. Count untimed records during inspection. Reject selected packets lacking time if a replay profile requires it.                      |
| Resolve the stream before frame assembly            | PCAPNG interface IDs are section-local. Respect interface timestamp resolution/offset, link type and snapshot length. Count unrelated traffic separately. Require an explicit single stream if multiple sensors match. Surface unsupported framing or truncated selected UDP separately.                            |
| Keep ownership short                                | The consumer may borrow bytes only until it returns. An asynchronous consumer must own its bounded copy. A file reader can pause or cancel at batch boundaries. A future live preview must drop its own queued work on overload, report the discontinuity and reset affected state. It must never stall the writer. |
| Preserve what was observed                          | The mobile recorder synthesises Ethernet and IPv4 headers around the UDP payload and records userspace receive time. Carry that provenance from a trusted source when available. Treat it as unknown for arbitrary imports. The engine should never use synthetic MAC addresses as sensor identity.                 |
| Centralise packet-to-frame semantics when justified | The existing live listener applies RPM before adding points. The file reader currently applies RPM afterwards. Add a fixture that changes RPM across a frame boundary and compare timing, sequence gaps and frame membership before moving either path.                                                             |
| Bound incomplete rotations                          | Cap points before growth, stop the replay when the bound is crossed, and report measured coverage and required coverage. Keep a final fragment after earlier full rotations distinct from an input that never made a complete rotation. Apply the perception error to the job only.                                 |

Conformance fixtures should include timestamped equivalent payloads in both wrappers, an untimed simple PCAPNG packet, two PCAPNG sections reusing an interface number, a truncated UDP record, backwards capture time, an RPM change and a partial rotation. A lightweight Swift container inspector and a Go engine reader are legitimate separate consumers with different responsibilities. Share the fixtures and expected semantics across them. Do not force both to do two full passes before starting a large replay.

Implementation references include the [Swift inspector](../../../tools/ipad-capture/App/PCAP.swift), [PCAPNG reader](../../../tools/ipad-capture/App/PCAPNG.swift), [Go file reader](../../../internal/lidar/l1packets/network/pcap.go) and [live listener](../../../internal/lidar/l1packets/network/listener.go).
