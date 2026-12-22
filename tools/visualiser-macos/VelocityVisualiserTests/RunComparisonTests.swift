import Foundation
import MetalKit
import SwiftProtobuf
import XCTest

@testable import VelocityVisualiser

final class RunComparisonTests: XCTestCase {
    func testSplitWindowDiscardsOnlyBackgroundAtSharedTime() async throws {
        let frame = makeFrame()
        var extra = frame
        extra.frameID += 1
        var track = SplitFragment(id: "track")
        let point = SplitObservation(
            time: frame.timestampNs, x: 0, y: 0, vx: 0, vy: 0, cluster: nil, meanX: nil, meanY: nil)
        track.append(point)
        let pair = SplitCase(before: track, after: track, last: point, first: point)
        let duplicate = try writeRecording([frame, extra])
        defer { try? FileManager.default.removeItem(at: duplicate) }
        do {
            _ = try await ComparisonRecording(directory: duplicate).splitDetail(
                pair, comparedTo: nil)
            XCTFail("Accepted two foreground rotations")
        } catch SplitIssue.mismatchedState {}
        extra.frameType = .background
        let directory = try writeRecording([extra, frame])
        defer { try? FileManager.default.removeItem(at: directory) }
        let detail = try await ComparisonRecording(directory: directory).splitDetail(
            pair, comparedTo: nil)
        XCTAssertEqual(detail.samples.map(\.rotation), [frame.frameID, frame.frameID])
    }

    func testExactRotationChecksRecordedInputBeforeReturningGeometry() async throws {
        let frame = makeFrame()
        var background = frame
        background.frameType = .background
        let directory = try writeRecording([background, frame])
        defer { try? FileManager.default.removeItem(at: directory) }
        let source = try ComparisonRecording(directory: directory)
        let baseline = try XCTUnwrap(ComparisonSourceFrame(asBaseline(frame)))

        let result = try await source.sample(for: baseline)
        guard case .matched(let geometry) = result else { return XCTFail(result.label) }
        XCTAssertEqual(geometry.trackCount, 1)
        XCTAssertEqual(geometry.trailCount, 1)
        XCTAssertGreaterThan(geometry.overlap().boxLines.count, 0)
        XCTAssertGreaterThan(geometry.overlap().trailLines.count, 0)

        var wrong = asBaseline(frame)
        wrong.timestampNanos += 1
        let missing = try await source.sample(for: XCTUnwrap(ComparisonSourceFrame(wrong)))
        guard case .noRotation = missing else { return XCTFail(missing.label) }

        wrong = asBaseline(frame)
        wrong.pointCloud?.packetKeys = [1, 9]
        let packets = try await source.sample(for: XCTUnwrap(ComparisonSourceFrame(wrong)))
        guard case .differentPackets = packets else { return XCTFail(packets.label) }

        wrong.pointCloud?.packetKeys = []
        let absent = try await source.sample(for: XCTUnwrap(ComparisonSourceFrame(wrong)))
        guard case .missingPackets = absent else { return XCTFail(absent.label) }

        wrong = asBaseline(frame)
        wrong.coordinateFrame?.originAlt += 0.25
        let coordinates = try await source.sample(for: XCTUnwrap(ComparisonSourceFrame(wrong)))
        guard case .differentCoordinates = coordinates else { return XCTFail(coordinates.label) }
    }

    func testIndexRefusesDuplicateAndTruncatedRotations() async throws {
        let frame = makeFrame()
        let directory = try writeRecording([frame, frame])
        defer { try? FileManager.default.removeItem(at: directory) }
        let reader = try ComparisonRecording(directory: directory)
        let baseline = try XCTUnwrap(ComparisonSourceFrame(asBaseline(frame)))
        let duplicate = try await reader.sample(for: baseline)
        guard case .duplicateRotation = duplicate else { return XCTFail(duplicate.label) }
        let index = directory.appendingPathComponent("index.bin")
        let data = try Data(contentsOf: index)
        try Data(data.dropLast()).write(to: index)
        XCTAssertThrowsError(try ComparisonRecording(directory: directory))
    }

    @MainActor func testBrowserTracksOnlyTheActiveRotationAndClearsOnCloseOrSourceChange()
        async throws
    {
        let first = makeFrame()
        var second = first
        second.frameID += 1
        second.timestampNs += 100_000_000
        let directory = try writeRecording([first, second])
        defer { try? FileManager.default.removeItem(at: directory) }
        let session = RunComparison()
        var shown: [ComparisonRotation] = []
        var clears = 0
        session.publishGeometry = { geometry, baseline in
            if let baseline, geometry != nil {
                shown.append(baseline.rotation)
            } else {
                clears += 1
            }
        }
        session.setVisible(true)
        session.open(directory)
        session.receive(asBaseline(first))
        session.receive(asBaseline(second))
        try await waitFor { session.result?.trackCount == 1 }
        XCTAssertEqual(shown.map(\.frameID), [second.frameID])
        XCTAssertEqual(session.baselineRotation?.frameID, second.frameID)

        let clearCount = clears
        session.setVisible(false)
        XCTAssertNil(session.result)
        XCTAssertGreaterThan(clears, clearCount)
        XCTAssertNotNil(session.recording)
        session.setVisible(true)
        try await waitFor { session.result?.trackCount == 1 }
        XCTAssertEqual(session.result?.rotation.frameID, second.frameID)

        var live = asBaseline(second)
        live.playbackInfo?.sourceMode = .live
        session.receive(live)
        XCTAssertNil(session.result)
        XCTAssertNil(session.baselineRotation)
        session.removeRecording()
        XCTAssertNil(session.recording)
    }

    /// Opt-in local evidence check. CI uses the smaller hand-authored fixture.
    /// Pass the two recording directories through TEST_RUNNER_ variables when
    /// invoking xcodebuild so the host runner receives these environment keys.
    func testMarinaRecordedPairAroundKnownMergeAndAtDistantControls() async throws {
        let env = ProcessInfo.processInfo.environment
        guard let a = env["VELOCITY_MARINA_BASELINE_VRLOG"],
            let b = env["VELOCITY_MARINA_SHADOW_VRLOG"]
        else {
            throw XCTSkip("Set both local Marina VRLOG paths to run the replay evidence check.")
        }
        let baseURL = URL(fileURLWithPath: a, isDirectory: true)
        let shadow = try ComparisonRecording(directory: URL(fileURLWithPath: b, isDirectory: true))
        XCTAssertEqual(shadow.info.rotationCount, 12021)

        let ids: [UInt64] = [
            12022, 12298, 12299, 12300, 12301, 12302, 12303, 12304, 12305, 12311, 12312, 12313,
            16653, 17389,
        ]
        for id in ids {
            let baseline = try readLocalFrame(baseURL, id: id)
            let source = try XCTUnwrap(ComparisonSourceFrame(asBaseline(baseline)))
            let result = try await shadow.sample(for: source)
            guard case .matched(let actual) = result else {
                return XCTFail("Marina rotation \(id): \(result.label)")
            }
            XCTAssertFalse(source.packetKeys.isEmpty)
            let expected = ComparisonGeometry(frame: baseline)
            XCTAssertEqual(actual.trackCount, expected.trackCount, "rotation \(id)")
            XCTAssertEqual(actual.trailCount, expected.trailCount, "rotation \(id)")
            XCTAssertEqual(
                linePairs(actual.overlap().boxLines), linePairs(expected.overlap().boxLines),
                "rotation \(id)")
            XCTAssertEqual(
                linePairs(actual.overlap().trailLines), linePairs(expected.overlap().trailLines),
                "rotation \(id)")
            let difference = try XCTUnwrap(actual.diff(from: expected)?.1)
            XCTAssertEqual(difference.onlyA, 0, "rotation \(id)")
            XCTAssertEqual(difference.onlyB, 0, "rotation \(id)")
            XCTAssertGreaterThan(difference.shared, 0, "rotation \(id)")
        }
    }

    @MainActor func testMarinaNativeReplaySeeksAndStepsWithoutLoadingBOnTheServer() async throws {
        let env = ProcessInfo.processInfo.environment
        guard let api = env["VELOCITY_MARINA_PLAYBACK_API"],
            let stream = env["VELOCITY_MARINA_PLAYBACK_GRPC_PORT"],
            let b = env["VELOCITY_MARINA_SHADOW_VRLOG"]
        else {
            throw XCTSkip(
                "Start the isolated baseline replay server to verify the native replay clock.")
        }
        let server = try VelocityReportServer.parse(url: api, streamPort: stream)
        var loadA = URLRequest(url: server.httpURL.appendingPathComponent("api/lidar/vrlog/load"))
        loadA.httpMethod = "POST"
        loadA.setValue("application/json", forHTTPHeaderField: "Content-Type")
        loadA.httpBody = Data(#"{"run_id":"6f00dc2d-2eb4-4ff3-a06c-ee4c82d73128"}"#.utf8)
        let (_, response) = try await URLSession.shared.data(for: loadA)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)

        let app = AppState(autoConnectOnStartup: false, serverDefaults: nil)
        let device = try XCTUnwrap(MTLCreateSystemDefaultDevice())
        let view = MTKView(frame: CGRect(x: 0, y: 0, width: 640, height: 480), device: device)
        let renderer = try XCTUnwrap(MetalRenderer(metalView: view))
        app.registerRenderer(renderer)
        defer {
            app.disconnect()
            withExtendedLifetime(renderer) {}
        }
        XCTAssertTrue(app.useVelocityReportServer(server))
        app.toggleComparisonBrowser()
        try await waitFor("the active A replay") {
            app.sourceMode == .vrlog && app.isSeekable && app.isConnected
                && app.runComparison.baselineRotation != nil
        }
        if !app.isPaused { app.togglePlayPause() }
        try await waitFor("the pause acknowledgement") { app.isPaused && !app.playbackControlsBusy }
        let timelineBefore = app.totalFrames
        let activePath = app.currentFrame?.playbackInfo?.recordingPath
        let activeEpoch = app.currentFrame?.playbackInfo?.replayEpoch
        app.runComparison.open(URL(fileURLWithPath: b, isDirectory: true))
        try await waitFor("the initial B match") { app.runComparison.result?.trackCount != nil }

        func settled(at rotation: UInt64) -> Bool {
            !app.playbackControlsBusy && app.currentFrameID == rotation
                && app.runComparison.result?.rotation.frameID == rotation
                && app.runComparison.result?.trackCount != nil
        }
        let timestamp: Int64 = 1_788_368_632_526_881_330
        app.seekToTimestamp(timestamp)
        try await waitFor("seek to rotation 12301") { settled(at: 12301) }
        app.runComparison.setMode(.diff)
        try await waitFor("the exact Diff and shadow event at rotation 12301") {
            app.runComparison.result?.change != nil && renderer.comparisonDiffIsCurrent
                && app.runComparison.events.first { $0.time == timestamp }?.aReports == 0
        }
        XCTAssertEqual(app.runComparison.result?.change?.onlyA, 0)
        XCTAssertEqual(app.runComparison.result?.change?.onlyB, 0)
        XCTAssertEqual(
            app.runComparison.events.first { $0.time == timestamp }?.label, "B-only flag")
        XCTAssertEqual(app.runComparison.events.first { $0.time == timestamp }?.bReports, 1)
        XCTAssertEqual(app.currentTimestamp, timestamp)
        XCTAssertEqual(app.runComparison.result?.rotation.timestampNanos, timestamp)
        XCTAssertEqual(
            app.replayProgress, Double(app.currentFrameIndex) / Double(app.totalFrames - 1),
            accuracy: 0.001)

        app.stepForward()
        try await waitFor("forward step to rotation 12302") { settled(at: 12302) }
        app.stepBackward()
        try await waitFor("backward step to rotation 12301") { settled(at: 12301) }
        XCTAssertTrue(renderer.comparisonDiffIsCurrent)
        XCTAssertEqual(app.runComparison.result?.change?.onlyA, 0)
        XCTAssertEqual(app.runComparison.result?.change?.onlyB, 0)

        let longVehicle: Int64 = 1_788_369_141_326_905_330
        let flag = try XCTUnwrap(app.runComparison.events.first { $0.time == longVehicle })
        app.seekToTimestamp(flag.time)
        try await waitFor("seek from the diagnostic index to rotation 17389") { settled(at: 17389) }
        XCTAssertEqual(flag.aReports, 0)
        XCTAssertEqual(flag.bReports, 2)
        XCTAssertEqual(app.runComparison.result?.change?.onlyA, 0)
        XCTAssertEqual(app.runComparison.result?.change?.onlyB, 0)
        XCTAssertEqual(app.totalFrames, timelineBefore)
        XCTAssertEqual(app.currentFrame?.playbackInfo?.recordingPath, activePath)
        XCTAssertEqual(app.currentFrame?.playbackInfo?.replayEpoch, activeEpoch)
        XCTAssertTrue(app.showComparisonBrowser)
        var gapSelection: ComparisonFlagSelection?
        app.seekToTimestamp(timestamp - 1) { index in
            gapSelection = ComparisonFlagSelection(
                requested: timestamp - 1, landedFrameIndex: index)
        }
        try await waitFor("seek just before rotation 12301 and receive its index") {
            settled(at: 12301) && gapSelection != nil
        }
        XCTAssertTrue(
            try XCTUnwrap(gapSelection).isInGap(
                at: app.currentTimestamp, frameIndex: app.currentFrameIndex))

        let comparison = app.runComparison
        comparison.setMode(.delta)
        comparison.selectDeltaTrack("trk_3617429d-1ba6-427f-8ca0-731e4a3ff1e8")
        try await waitFor("the two real nearby B candidates") {
            comparison.deltaCandidates.count == 2
        }
        // A genuine overlap has an equally plausible coasting peer inside
        // the hint radius. The UI must require an explicit choice.
        XCTAssertTrue(comparison.deltaCandidates.contains { $0.support == "coasted" })
        XCTAssertNil(comparison.deltaPair)
        XCTAssertNil(comparison.deltaWindow)
        comparison.acceptDeltaCandidate("trk_c9437945-b94a-4600-978e-9dc29929753e")
        try await waitFor("the accepted pair on the native shared timeline") {
            comparison.deltaCursor?.jitter != nil
        }
        XCTAssertEqual(comparison.deltaCursor?.rotation.frameID, 12301)
        comparison.setVariable(.jitter)
        comparison.reverseDelta()
        XCTAssertTrue(comparison.deltaReversed)
        XCTAssertEqual(comparison.deltaCursor?.jitter?.delta, 0)
        app.stepForward()
        try await waitFor("Delta following the next native rotation") {
            !app.playbackControlsBusy && app.currentFrameID == 12302
                && comparison.result?.rotation.frameID == 12302
                && comparison.deltaCursor?.rotation.frameID == 12302
        }
        XCTAssertEqual(comparison.deltaCursor?.jitter?.delta, 0)
        XCTAssertEqual(app.currentFrame?.playbackInfo?.replayEpoch, activeEpoch)

    }

    @MainActor private func waitFor(
        _ stage: String = "the comparison result", _ condition: () -> Bool
    ) async throws {
        let deadline = ContinuousClock.now + .seconds(15)
        while !condition() && .now < deadline {
            do { try await Task.sleep(for: .milliseconds(25)) } catch {
                throw ComparisonTimeout(stage: stage, cancelled: true)
            }
        }
        guard condition() else { throw ComparisonTimeout(stage: stage, cancelled: false) }
    }

    private struct MissingBaselineRotation: LocalizedError {
        let id: UInt64
        var errorDescription: String? { "Requested baseline rotation \(id) is absent." }
    }

    private struct ComparisonTimeout: LocalizedError {
        let stage: String
        let cancelled: Bool
        var errorDescription: String? {
            "\(cancelled ? "Cancelled" : "Timed out") waiting for \(stage)."
        }
    }

    private func linePairs(_ values: [Float]) -> [[Float]] {
        stride(from: 0, to: values.count, by: 14).map { Array(values[$0..<($0 + 14)]) }.sorted {
            $0.lexicographicallyPrecedes($1)
        }
    }

    private func makeFrame() -> Velocity_Visualiser_V1_FrameBundle {
        let timestamp: Int64 = 1_000_000_000
        return .with {
            $0.frameID = 15
            $0.timestampNs = timestamp
            $0.frameType = .foreground
            $0.sensorID = "sensor"
            $0.coordinateFrame = .with {
                $0.frameID = "sensor/frame"
                $0.referenceFrame = "ENU"
            }
            $0.pointCloud = .with { $0.packetKeys = [1, 2] }
            $0.tracks = .with {
                $0.tracks = [
                    .with {
                        $0.trackID = "track"
                        $0.bboxWidth = 2
                        $0.bboxLength = 4
                        $0.bboxHeight = 1.4
                    }
                ]
                $0.trails = [
                    .with {
                        $0.trackID = "track"
                        $0.points = [
                            .with {
                                $0.timestampNs = timestamp - 100_000_000
                                $0.support = "observed"
                            },
                            .with {
                                $0.timestampNs = timestamp
                                $0.x = 1
                                $0.support = "observed"
                            },
                        ]
                    }
                ]
            }
        }
    }

    private func asBaseline(_ source: Velocity_Visualiser_V1_FrameBundle) -> FrameBundle {
        FrameBundle(
            frameID: source.frameID, timestampNanos: source.timestampNs, sensorID: source.sensorID,
            coordinateFrame: CoordinateFrameInfo(
                frameID: source.coordinateFrame.frameID,
                referenceFrame: source.coordinateFrame.referenceFrame,
                originLat: source.coordinateFrame.originLat,
                originLon: source.coordinateFrame.originLon,
                originAlt: source.coordinateFrame.originAlt,
                rotationDeg: source.coordinateFrame.rotationDeg),
            pointCloud: PointCloudFrame(packetKeys: source.pointCloud.packetKeys),
            playbackInfo: PlaybackInfo(
                recordingHeaderSHA256: "sha256:baseline", sourceMode: .vrlog),
            frameType: .foreground)
    }

    private func writeRecording(_ frames: [Velocity_Visualiser_V1_FrameBundle]) throws -> URL {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(
            UUID().uuidString)
        let chunks = directory.appendingPathComponent("frames")
        try FileManager.default.createDirectory(at: chunks, withIntermediateDirectories: true)
        let header = try JSONSerialization.data(withJSONObject: [
            "version": "0.5", "total_frames": frames.count, "start_ns": 1_000_000_000,
            "end_ns": 1_100_000_000, "build_git_sha": "fixture", "rotation_frames": frames.count,
        ])
        try header.write(to: directory.appendingPathComponent("header.json"))
        var chunk = Data()
        var index = Data()
        for frame in frames {
            append(frame.frameID, to: &index)
            append(frame.timestampNs, to: &index)
            append(UInt32(0), to: &index)
            append(UInt32(chunk.count), to: &index)
            let bytes = try frame.serializedData()
            append(UInt32(bytes.count), to: &chunk)
            chunk.append(bytes)
        }
        try chunk.write(to: chunks.appendingPathComponent("chunk_0000.pb"))
        try index.write(to: directory.appendingPathComponent("index.bin"))
        return directory
    }

    private func append<T: FixedWidthInteger>(_ item: T, to data: inout Data) {
        var little = item.littleEndian
        Swift.withUnsafeBytes(of: &little) { data.append(contentsOf: $0) }
    }

    private func readLocalFrame(
        _ directory: URL, id: UInt64
    ) throws -> Velocity_Visualiser_V1_FrameBundle {
        let index = try Data(contentsOf: directory.appendingPathComponent("index.bin"))
        for entry in stride(from: 0, to: index.count - 23, by: 24) {
            let key = index.withUnsafeBytes {
                UInt64(littleEndian: $0.loadUnaligned(fromByteOffset: entry, as: UInt64.self))
            }
            guard key == id else { continue }
            let chunk = index.withUnsafeBytes {
                UInt32(littleEndian: $0.loadUnaligned(fromByteOffset: entry + 16, as: UInt32.self))
            }
            let offset = index.withUnsafeBytes {
                UInt32(littleEndian: $0.loadUnaligned(fromByteOffset: entry + 20, as: UInt32.self))
            }
            let url = directory.appendingPathComponent("frames").appendingPathComponent(
                String(format: "chunk_%04u.pb", chunk))
            let file = try FileHandle(forReadingFrom: url)
            defer { try? file.close() }
            try file.seek(toOffset: UInt64(offset))
            let prefix = try XCTUnwrap(file.read(upToCount: 4))
            let length = prefix.withUnsafeBytes {
                UInt32(littleEndian: $0.loadUnaligned(as: UInt32.self))
            }
            let frame = try Velocity_Visualiser_V1_FrameBundle(
                serializedBytes: XCTUnwrap(file.read(upToCount: Int(length))))
            if frame.frameType != .background { return frame }
        }
        throw MissingBaselineRotation(id: id)
    }
}
