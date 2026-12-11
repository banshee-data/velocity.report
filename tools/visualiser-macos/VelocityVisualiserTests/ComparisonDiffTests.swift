import Foundation
import MetalKit
import XCTest
import zlib

@testable import VelocityVisualiser

final class ComparisonDiffTests: XCTestCase {
    func testExactDiffUsesGeometryMultiplicityInsteadOfTrackIDsOrOrdering() throws {
        let a = ComparisonGeometry(
            tracks: TrackSet(
                tracks: [track("first"), track("second", at: 7)], trails: [trail("first")]),
            time: 200)
        let b = ComparisonGeometry(
            tracks: TrackSet(
                tracks: [track("other", at: 7), track("unrelated-id")],
                trails: [trail("unrelated-id")]), time: 200)
        let (overlay, unchanged) = try XCTUnwrap(b.diff(from: a))
        XCTAssertTrue(overlay.replacesPrimary)
        XCTAssertEqual(unchanged, ComparisonChange(onlyA: 0, onlyB: 0, shared: 25))
        XCTAssertEqual(overlay.boxLines.count, 24 * 14)
        XCTAssertEqual(overlay.trailLines.count, 14)

        let repeated = ComparisonGeometry(
            tracks: TrackSet(tracks: [track("duplicate"), track("extra")]), time: 200)
        XCTAssertEqual(
            try XCTUnwrap(repeated.diff(from: a)?.1),
            ComparisonChange(onlyA: 13, onlyB: 12, shared: 12))
    }

    func testChangedOutputsAndEmptyPayloadDifferFromMissingPayload() throws {
        let a = ComparisonGeometry(
            tracks: TrackSet(tracks: [track("a")], trails: [trail("a")]), time: 200)
        let b = ComparisonGeometry(
            tracks: TrackSet(tracks: [track("b", at: 7)], trails: [trail("b", end: 2)]), time: 200)
        let (overlay, change) = try XCTUnwrap(b.diff(from: a))
        XCTAssertEqual(change, ComparisonChange(onlyA: 13, onlyB: 13, shared: 0))
        for lines in [overlay.boxLines, overlay.trailLines] {
            let colours = Set(
                stride(from: 0, to: lines.count, by: 7).map {
                    SIMD3(lines[$0 + 3], lines[$0 + 4], lines[$0 + 5])
                })
            XCTAssertEqual(
                colours, [ComparisonOverlay.baselineColour, ComparisonOverlay.candidateColour])
        }
        let empty = ComparisonGeometry(tracks: TrackSet(), time: 200)
        XCTAssertEqual(try XCTUnwrap(empty.diff(from: a)?.1).onlyA, 13)
        XCTAssertNil(ComparisonGeometry(frame: .init()).diff(from: a))
    }

    func testDiffCountsUndashedSupportAndKeepsHiddenGeometryOutOfTheOverlay() throws {
        let a = TrackSet(tracks: [track("a")], trails: [trail("a")])
        var bTrail = trail("b")
        bTrail.points[1].support = "coasted"
        let b = TrackSet(tracks: [track("b")], trails: [bTrail])
        let candidate = ComparisonGeometry(tracks: b, time: 200)
        let baseline = ComparisonGeometry(tracks: a, time: 200, hiddenTrackIDs: ["a"])
        let (sharedOverlay, changed) = try XCTUnwrap(candidate.diff(from: baseline))
        XCTAssertEqual(changed, ComparisonChange(onlyA: 0, onlyB: 0, shared: 13))
        XCTAssertTrue(sharedOverlay.boxLines.isEmpty)
        XCTAssertTrue(sharedOverlay.trailLines.isEmpty)

        let empty = ComparisonGeometry(tracks: TrackSet(), time: 200)
        let (removedOverlay, removed) = try XCTUnwrap(empty.diff(from: baseline))
        XCTAssertEqual(removed.onlyA, 13)
        XCTAssertTrue(removedOverlay.boxLines.isEmpty)
        XCTAssertTrue(removedOverlay.trailLines.isEmpty)
    }

    func testFlagNavigationAnchorsAtSelectedGapAndFollowsLaterTransport() {
        let selection = ComparisonFlagSelection(requested: 200, landedFrameIndex: 1)
        XCTAssertTrue(selection.isInGap(at: 300, frameIndex: 1))
        let flags: [Int64] = [100, 200, 400]
        XCTAssertEqual(flags.last { $0 < selection.anchor(at: 300, frameIndex: 1) }, 100)
        XCTAssertEqual(flags.first { $0 > selection.anchor(at: 300, frameIndex: 1) }, 400)
        XCTAssertEqual(selection.anchor(at: 450, frameIndex: 2), 450)
    }

    @MainActor func testMetalKeepsPrimaryWhenDiffBelongsToAnEarlierFrame() throws {
        let device = try XCTUnwrap(MTLCreateSystemDefaultDevice())
        let view = MTKView(frame: CGRect(x: 0, y: 0, width: 640, height: 480), device: device)
        let renderer = try XCTUnwrap(MetalRenderer(metalView: view))
        var frame = FrameBundle(
            frameID: 10, timestampNanos: 200,
            playbackInfo: PlaybackInfo(recordingHeaderSHA256: "sha256:test", sourceMode: .vrlog),
            frameType: .foreground)
        let original = try XCTUnwrap(ComparisonSourceFrame(frame))
        renderer.updateFrame(frame)
        renderer.setComparisonGeometry(ComparisonOverlay(replacesPrimary: true), for: original)
        XCTAssertTrue(renderer.comparisonDiffIsCurrent)
        frame.frameID = 11
        frame.timestampNanos = 300
        renderer.updateFrame(frame)
        XCTAssertFalse(renderer.comparisonDiffIsCurrent)
        renderer.setComparisonGeometry(ComparisonOverlay(), for: ComparisonSourceFrame(frame))
        XCTAssertFalse(renderer.comparisonDiffIsCurrent)
    }

    func testSidecarSeparatesUnrecordedRowsFromZeroReportsAndChecksHeader() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(
            UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        let header = Data("fixture header".utf8)
        try header.write(to: directory.appendingPathComponent("header.json"))
        let identity = ComparisonEvidence.headerIdentity(header)
        let file = directory.appendingPathComponent("filter_record.ndjson.gz")
        try gzip(["{\"version\":1}", "{\"t\":100}", "{\"t\":300}"], to: file)
        let a = try ComparisonEvidence.read(directory: directory, matching: identity)
        try gzip(
            [
                "{\"version\":1}", "{\"t\":100,\"shared_detections\":[{\"cluster_id\":4}]}",
                "{\"t\":200,\"shared_detections\":[{\"cluster_id\":8}]}", "{\"t\":300}",
            ], to: file)
        let b = try ComparisonEvidence.read(directory: directory, matching: identity)
        let events = ComparisonEvent.timeline(a: a, b: b)
        XCTAssertEqual(events.map(\.time), [100, 200])
        XCTAssertEqual(events.map(\.aReports), [0, nil])
        XCTAssertEqual(events.map(\.label), ["B-only flag", "B flag · A evidence unavailable"])
        XCTAssertThrowsError(try ComparisonEvidence.read(directory: directory, matching: "wrong"))
        let compressed = try Data(contentsOf: file)
        try compressed.dropLast(8).write(to: file)
        XCTAssertThrowsError(try ComparisonEvidence.read(directory: directory, matching: identity))
    }

    func testMarinaDiagnosticIndexPreservesRealCountsAndCoverage() throws {
        let env = ProcessInfo.processInfo.environment
        guard let a = env["VELOCITY_MARINA_BASELINE_VRLOG"],
            let b = env["VELOCITY_MARINA_SHADOW_VRLOG"]
        else { throw XCTSkip("Set the two local Marina recording directories.") }
        func read(_ path: String) throws -> ComparisonEvidence {
            let directory = URL(fileURLWithPath: path, isDirectory: true)
            let bytes = try Data(contentsOf: directory.appendingPathComponent("header.json"))
            return try ComparisonEvidence.read(
                directory: directory, matching: ComparisonEvidence.headerIdentity(bytes))
        }
        let baseline = try read(a)
        let shadow = try read(b)
        XCTAssertEqual(baseline.rows.count, 12021)
        XCTAssertEqual(Set(baseline.rows.keys), Set(shadow.rows.keys))
        XCTAssertEqual(baseline.flaggedReports, 0)
        XCTAssertEqual(shadow.flaggedReports, 255)
        let events = ComparisonEvent.timeline(a: baseline, b: shadow)
        XCTAssertEqual(events.count, 248)
        XCTAssertTrue(events.allSatisfy { $0.aReports == 0 && ($0.bReports ?? 0) > 0 })
    }

    private func track(_ id: String, at x: Float = 0) -> Track {
        Track(trackID: id, x: x, bboxLength: 4, bboxWidth: 2, bboxHeight: 1.5)
    }

    private func trail(_ id: String, end: Float = 1) -> TrackTrail {
        TrackTrail(
            trackID: id,
            points: [
                TrackPoint(x: 0, timestampNanos: 100, support: "observed"),
                TrackPoint(x: end, timestampNanos: 200, support: "observed"),
            ])
    }

    private func gzip(_ lines: [String], to url: URL) throws {
        let file = try XCTUnwrap(
            url.withUnsafeFileSystemRepresentation { $0.flatMap { gzopen($0, "wb") } })
        defer { XCTAssertEqual(gzclose(file), Z_OK) }
        let bytes = Data((lines.joined(separator: "\n") + "\n").utf8)
        XCTAssertEqual(
            bytes.withUnsafeBytes { gzwrite(file, $0.baseAddress, UInt32($0.count)) },
            Int32(bytes.count))
    }
}
