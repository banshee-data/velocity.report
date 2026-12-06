# velocity.report Perception for iPhone and iPad

This sibling target opens PCAP and PCAPNG files from Files, reads them in place and displays their format, count of complete packet records and incomplete-tail status. You can cancel a long inspection and open another recording. An imported file can be structurally valid and still lack a usable LiDAR rotation.

## Build

Open the shared **VelocityPerception** scheme in `VelocityPerception.xcodeproj` or run `make build-ios-perception` from the repository root for an unsigned arm64 device build. Override `IOS_PERCEPTION_BUILD_DIR` to put DerivedData on another volume. The shell uses the existing velocity.report field app icon. The target supports iOS and iPadOS 17 onwards. Its bundle identifier is `report.velocity` for the full perception product. The [distribution plan](../../docs/ui/ios-capture-and-perception.md#app-identities-and-distribution) covers signing, App Store Connect and the older p-Capture builds. To regenerate the project after changing `project.yml`, run `xcodegen generate --spec tools/ios-perception/project.yml` from the repository root.

The target compiles the same Swift capture inspector as the recorder. It has no UDP listener, capture recovery controls or Go framework. Real engine replay is pending the [physical iPhone acceptance runs](../../docs/plans/lidar-ios-perception-replay-plan.md). The [product decision](../../docs/ui/ios-capture-and-perception.md) and [job and packet contract](../../docs/lidar/architecture/mobile-replay-contract.md) describe the intended first replay release. The [iPad scene replay design](../../docs/ui/ipad-scene-replay.md) compares a local web player with shared Swift 2D and Metal viewers.
