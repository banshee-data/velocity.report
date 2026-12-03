# iOS capture and perception

The field operator has two jobs. During a survey they need to get sensor packets safely onto disk. Afterwards they need to find out what the velocity.report engine sees in that recording. The first job must work on a phone that has never installed the second app.

## Product decision

Keep **velocity.report p-Capture** as the standalone iPhone and iPad recorder. Add **VelocityPerception** as a sibling iOS app target in this repository, with its own bundle identifier and release decision. Perception starts with file replay. The first build opens and inspects captures. The proposed engine integration depends on the [physical iPhone comparison](../plans/lidar-ios-perception-replay-plan.md). A successful comparison permits a design review of extraction. It does not commit the project to extracting anything.

```mermaid
flowchart LR
    S[Hesai sensor] -->|UDP| C[p-Capture]
    C -->|Checkpoint and close| F[Classic PCAP]
    W[Wireshark or another recorder] --> N[PCAP or PCAPNG]
    F -->|Files| P[Perception app]
    N -->|Files| P
    P -.->|Proposed replay job| G[Existing Go replay engine]
    G -.-> R[Result manifest and VRLOG]
```

| Responsibility                                                                                       | Owner                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Sensor connection, receive timestamps, buffering, free-space reserve, checkpoints, stop and recovery | p-Capture. The recorder can start in app storage. Files export can wait until the session has closed.                                    |
| File selection and structural inspection                                                             | Both UIs compile the same Swift inspector. Either can count records in a general capture. Perception opens external documents read-only. |
| Sensor selection, packet eligibility, frame assembly, perception, result publication                 | The proposed replay job uses the existing Go path. The Swift file summary can include unrelated traffic and untimed packets.             |
| Live on a phone                                                                                      | Deferred. Only one component may own the sensor socket and recording file within a field session.                                        |

The app boundary isolates the recorder's binary, dependencies, lifecycle and release schedule. It does not guarantee a maximum power-loss window or a lower packet-loss rate. Preserve the recorder's own field tests for checkpoint recovery, sustained receive rate, low storage and real power interruption. Keep a valid partial-azimuth capture available for other tools even when this engine cannot form a rotation. See the [recorder runbook](../../tools/ipad-capture/README.md).

## Alternatives and proposed edits

Effort and token ranges below are planning estimates for one engineer familiar with the repository, including focused tests and review. Tokens approximate model-assisted implementation and review traffic in thousands. These are independent estimates from the current baseline, overlap where they share work, and exclude profile waits, App Review and field trials.

| Option                                                                | Effort / tokens                                                | Value                                                                                           | Objection and proposed edit                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Two targets and Files** (adopt)                                  | 1–3 days / 15–45k for the shell, handoff and tests             | Small recorder install, independent releases, works with third-party recordings                 | A large staged copy can exhaust free space. Inspect in place, then preflight input and output space when a replay job needs a stable snapshot. Keep the original operator-owned.                                                                               |
| **B. Keep the existing Go runner behind one file job** (qualify next) | 3–7 days / 45–110k                                             | Fastest route to offline perception with desktop behaviour and one engine                       | A successful build hides memory cost, and a blocking Go call cannot honour cancellation by itself. Measure process footprint on the phone and establish cancellation points before shipping jobs.                                                              |
| **C. Share the two apps' files through an App Group**                 | 2–5 days / 25–70k after A                                      | Could avoid a large local copy for frequent field handoffs                                      | Shared deletion and recovery can damage a recording. Require measured handoff pain first. Publish only closed, immutable captures, use reader leases and keep deletion under recorder ownership.                                                               |
| **D. Extract a small Go packet consumer after parity**                | 1–3 weeks / 80–220k after B                                    | One tested route from packet metadata and payload to frames for future replay and live adapters | File and live paths already differ in timing and RPM application. Freeze observed behaviour in fixtures, then extract one seam at a time. A file adapter remains responsible for its container semantics.                                                      |
| **E. Combine recording and live preview in an optional field target** | 2–5 weeks / 140–350k after B and targeted D                    | A single foreground app could record and show immediate feedback away from a Pi                 | Memory pressure, a crash or thermal throttling can still interrupt recording in the same process. Reuse the one recorder, give the preview a bounded queue, drop preview batches and count gaps. Admit it only after field comparison with recorder-only runs. |
| **F. Run live perception on the existing Pi**                         | 3–8 days / 40–120k for a thin client on an existing deployment | Near-term live output with independent compute and an established engine                        | Depends on available hardware and network topology. Display link health and leave file replay available offline. Use the existing server feed for results.                                                                                                     |

A and B stack directly. C changes file delivery but can supply the same staged-input job. D can sit behind B without changing the user-facing job or result manifest. E and F are separate choices for live operation. A Swift port of the perception algorithms would create another numerical implementation to qualify for every change. Reconsider a port only if profiling isolates a specific component that cannot meet the device budget in Go.

## Operational consequences

- End capture before handing a file to Perception. A second foreground app is a poor basis for a continuous sensor pipeline on iOS. Extra background time can help finish a checkpoint. [Apple background execution guidance](https://developer.apple.com/documentation/uikit/extending-your-app-s-background-execution-time)
- The first handoff uses Files and each app's ordinary sandbox. App Groups add an entitlement and a shared container for the participating apps. [Apple App Groups documentation](https://developer.apple.com/documentation/xcode/configuring-app-groups)
- Measure download and installed sizes per device from a Release archive and its app thinning report. Record the recorder, empty perception shell and engine-linked perception app separately. An XCFramework on disk includes build material that customers may never receive. “A few MB” and “50+ MB” are planning assumptions until measured this way. [Apple app size guidance](https://developer.apple.com/documentation/xcode/reducing-your-app-s-size)

The [packet and job contract](../lidar/architecture/mobile-replay-contract.md) defines what should travel between components. The [delivery plan](../plans/lidar-ios-perception-replay-plan.md) names what would change this decision. The [iPad scene replay design](ipad-scene-replay.md) covers five-minute file rolls, web trail parity and Swift components shared with VelocityVisualiser.
