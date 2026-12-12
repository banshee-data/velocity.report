# iOS capture and perception

The field operator has two jobs. During a survey they need to get sensor packets safely onto disk. Afterwards they need to find out what the velocity.report engine sees in that recording. The first job must work on a phone that has never installed the second app.

## Product decision

Keep **p-Capture** as the standalone iPhone and iPad recorder. Add **VelocityPerception** as a sibling iOS app target in this repository, with its own bundle identifier and release decision. Perception starts with file replay. The first build opens and inspects captures. The proposed engine integration depends on the [physical iPhone comparison](../plans/lidar-ios-perception-replay-plan.md). A successful comparison permits a design review of extraction. It does not commit the project to extracting anything.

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

## App identities and distribution

| Product                    | iOS bundle ID              | App Store Connect                                                                   |
| -------------------------- | -------------------------- | ----------------------------------------------------------------------------------- |
| velocity.report Perception | `report.velocity`          | Flagship for the full pipeline. The current build is the replay inspection shell.   |
| p-Capture                  | `report.velocity.pcapture` | Standalone recorder. Apple ID `6842736039` identifies its App Store Connect record. |

The Xcode targets and p-Capture release script have cut over to these bundle IDs.
Earlier capture archives used `report.velocity`. The earlier unsigned Perception
target used `report.velocity.perception`. The first signed p-Capture upload under
`report.velocity.pcapture` will be processed under Apple ID `6842736039`.

Use the numeric Apple ID from the App Store Connect record when linking to the App Store. The bundle ID selects the signing identity and app record. [Apple ID reference](https://developer.apple.com/help/glossary/apple-id/) and [App Store Connect app information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-and-compliance-information)

1. Confirm the existing record and build history for `report.velocity` on the Apple Developer team. Earlier p-Capture archives used that ID. If it already received a build, the bundle ID is fixed to that record. Repurpose that existing record for Perception as a deliberate cutover. This keeps its numeric App Store ID and the same app identity for existing installs. If an empty record exists, retain it for Perception. If the ID is unregistered, register it and create the Perception record. [Apple's bundle ID guidance](https://developer.apple.com/documentation/xcode/changing-the-bundle-identifier)
2. Sign p-Capture with the registered `report.velocity.pcapture` identifier on the same team. Confirm the uploaded build appears under App Store Connect record `6842736039`. Before sending Perception as an update to the older identity, have capture testers export the recordings they need through Files and install the new p-Capture build. The new ID starts with a separate app sandbox. Test the update on a device with an existing capture installation, including access to recordings through Files. [Apple's app update guidance](https://developer.apple.com/library/archive/technotes/tn2285/)
3. Archive and upload the apps separately after their records and signing are ready. `make testflight-ios` uploads the new p-Capture ID by default. The [Perception build](../../tools/ios-perception/README.md) currently produces an unsigned app. TestFlight distributes one build per app. An eligible public App Store bundle could offer one-tap installation, subject to Apple's pricing and subscription rules. [TestFlight](https://developer.apple.com/testflight/) and [App Store bundle rules](https://developer.apple.com/help/app-store-connect/create-an-app-record/create-and-submit-app-bundles/)
4. Keep Files as the initial handoff. When direct sharing is implemented, register `group.report.velocity.capture` on that team, assign it to both App IDs, add the entitlement to both targets and refresh both provisioning profiles. Publish only closed captures for in-place inspection. Existing private recordings need explicit export or migration. [Apple App Groups](https://developer.apple.com/documentation/xcode/configuring-app-groups) and [capability and profile setup](https://developer.apple.com/help/account/identifiers/enable-app-capabilities/)

## Direct on-device handoff (follow-up)

Use Files first. The old `report.velocity` recorder and `report.velocity.pcapture` have
different private containers. Adding an App Group does not make existing files in either
private container accessible to the other app. An automatic bridge requires an update
under the original bundle ID, signed by the same team with the same App Group entitlement
as p-Capture. That build can export its own closed recordings before the app ID is
repurposed for Perception. Keep the old recorder installed until the export is verified.

If direct sharing is worth the extra signing and storage work, use the group for immutable
closed captures, not for live writes. Stage each complete run and its summary, check disk
space and file digests, then publish a manifest atomically. Retries must keep both copies
when contents differ. The reader opens files read-only, and cleanup stays recorder-owned.
Keep Files available for transfer to other devices and when one of the two apps is absent.

Validate on a physical device with both signed builds and recordings in the original app:
copy a closed split run, interrupt and retry, then compare bytes, parts and the saved summary
in the sibling app. A same-app simulator upgrade does not establish cross-app access.

## Operational consequences

- End capture before handing a file to Perception. A second foreground app is a poor basis for a continuous sensor pipeline on iOS. Extra background time can help finish a checkpoint. [Apple background execution guidance](https://developer.apple.com/documentation/uikit/extending-your-app-s-background-execution-time)
- The first handoff uses Files and each app's ordinary sandbox. App Groups add an entitlement and a shared container for the participating apps. [Apple App Groups documentation](https://developer.apple.com/documentation/xcode/configuring-app-groups)
- Measure download and installed sizes per device from a Release archive and its app thinning report. Record the recorder, empty perception shell and engine-linked perception app separately. An XCFramework on disk includes build material that customers may never receive. “A few MB” and “50+ MB” are planning assumptions until measured this way. [Apple app size guidance](https://developer.apple.com/documentation/xcode/reducing-your-app-s-size)

The [packet and job contract](../lidar/architecture/mobile-replay-contract.md) defines what should travel between components. The [delivery plan](../plans/lidar-ios-perception-replay-plan.md) names what would change this decision. The [iPad scene replay design](ipad-scene-replay.md) covers five-minute file rolls, web trail parity and Swift components shared with VelocityVisualiser.
