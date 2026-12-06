import Foundation
import Testing

@testable import VelocityVisualiser

struct IdentityReviewTests {
    private let recording = IdentityRecording(
        runID: "run", capture: "capture.pcapng", recordingPath: "/recording.vrlog",
        vrlogSHA256: "recording", headerSHA256: "sha256:header", startNs: 100, endNs: 199,
        totalFrames: 100)

    private func rotation(at time: Int64, _ rows: [(String, Int, Float)]) -> IdentityRotation {
        IdentityRotation(
            FrameBundle(
                frameID: UInt64(time + 1000), timestampNanos: time,
                tracks: TrackSet(
                    tracks: rows.map { Track(trackID: $0.0, misses: $0.1, speedMps: $0.2) })),
            index: UInt64(time - 100))
    }

    private func span(
        _ track: String, _ start: Int64, _ end: Int64, object: String = "car"
    ) -> TrackCorrespondence {
        TrackCorrespondence(
            objectID: object, runID: recording.runID, trackIDs: [track], startNs: start, endNs: end)
    }

    @Test func bothSourcesSurviveAnOverlapAndOnlyUnambiguousObservationsSetThePeak() throws {
        let prefix = rotation(at: 100, [("early", 0, 11)])
        let overlap = rotation(at: 101, [("early", 1, 80), ("late", 0, 18)])
        let stopped = rotation(at: 102, [("late", 0, 0), ("neighbour", 0, 35)])
        let coast = rotation(at: 103, [("late", 1, 100)])
        var timeline = IdentityTimeline()
        for frame in [prefix, overlap, stopped, coast] { timeline.record(frame) }
        var journal = IdentityJournal(recording: recording)
        try journal.append(
            IdentityDecision(
                kind: .link, author: "Reviewer", reason: "Same physical car on the evidence",
                spans: [span("early", 100, 102), span("late", 101, 105)],
                evidence: [
                    try #require(IdentityEvidenceAnchor(prefix, trackID: "early")),
                    try #require(IdentityEvidenceAnchor(overlap, trackID: "late")),
                ]))

        #expect(journal.assignment(trackID: "early", at: 101) == .linked("car"))
        #expect(journal.assignment(trackID: "late", at: 101) == .linked("car"))
        #expect(journal.assignment(trackID: "neighbour", at: 102) == .raw)
        #expect(journal.observedPeak(in: timeline, objectID: "car") == 11)
        #expect(overlap.sources["early"]?.observed == false)
        #expect(stopped.sources["late"]?.observedSpeed == 0)
        #expect(
            timeline.moments(for: ["early", "late"]).map(\.kind) == [.start, .overlap, .handoff])
    }

    @Test func onlyConsecutiveVisitedRotationsCanIdentifyAReacquisition() {
        var timeline = IdentityTimeline()
        for frame in [
            rotation(at: 100, [("car", 0, 0)]), rotation(at: 101, [("car", 3, 50)]),
            rotation(at: 102, [("car", 0, 0)]), rotation(at: 104, [("car", 0, 2)]),
        ] { timeline.record(frame) }
        #expect(timeline.moments(for: ["car"]).map(\.kind) == [.start, .reacquired, .start])
    }

    @Test func firstSeenSourceStartsAndOnlyReturnsWithinVisitedSegmentReacquire() {
        var timeline = IdentityTimeline()
        for frame in [
            rotation(at: 100, [("other", 0, 1)]),
            rotation(at: 101, [("car", 0, 2)]),
            rotation(at: 102, []),
            rotation(at: 103, [("car", 0, 3)]),
            rotation(at: 105, []),
            rotation(at: 106, [("car", 0, 4)]),
        ] { timeline.record(frame) }
        let moments = timeline.moments(for: ["car"])
        #expect(moments.map(\.rotation.timestamp) == [101, 103, 106])
        #expect(moments.map(\.kind) == [.start, .reacquired, .start])
    }

    @Test func saveReopenAndUndoPreserveTheTimedSplitAndRawRows() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(
            UUID().uuidString, isDirectory: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = IdentityJournalStore(directory: directory)
        let first = rotation(at: 105, [("mix", 0, 10)])
        let boundary = rotation(at: 108, [("mix", 0, 2)])
        let empty = try store.load(recording)
        var journal = empty
        let split = IdentityDecision(
            kind: .split, author: "Reviewer", reason: "Ownership changes here",
            spans: [span("mix", 105, 108), span("mix", 108, 112, object: "second")],
            evidence: [
                try #require(IdentityEvidenceAnchor(first, trackID: "mix")),
                try #require(IdentityEvidenceAnchor(boundary, trackID: "mix")),
            ])
        try journal.append(split)
        try store.save(journal, replacing: empty)
        let reopened = try store.load(recording)
        #expect(reopened == journal)
        #expect(reopened.assignment(trackID: "mix", at: 104) == .raw)
        #expect(reopened.assignment(trackID: "mix", at: 107) == .linked("car"))
        #expect(reopened.assignment(trackID: "mix", at: 108) == .linked("second"))
        #expect(boundary.sources["mix"]?.speedMps == 2)

        try journal.append(
            IdentityDecision(
                kind: .undo, author: "Reviewer", reason: "Reopened review", undoOf: split.id))
        #expect(throws: IdentityReviewError.changedJournal) {
            try store.save(journal, replacing: empty)
        }
        try store.save(journal, replacing: reopened)
        let restored = try store.load(recording)
        #expect(restored.decisions.count == 2)
        #expect(restored.assignment(trackID: "mix", at: 108) == .raw)
        #expect(
            try store.load(recording).decisions.first?.evidence.last?.frameID == boundary.frameID)
    }

    @MainActor @Test func sessionPreviewsAndSavesOnlyForItsBoundNativeReplay() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(
            UUID().uuidString, isDirectory: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = IdentityJournalStore(directory: directory)
        let review = IdentityReviewSession()
        review.runChanged(recording.runID)
        review.isOpen = true
        var playback = PlaybackInfo(
            recordingPath: recording.recordingPath, recordingHeaderSHA256: "wrong",
            logStartNs: recording.startNs, logEndNs: recording.endNs,
            totalFrames: recording.totalFrames, seekable: true, sourceMode: .vrlog)
        func frame(_ timestamp: Int64, _ id: String) -> FrameBundle {
            FrameBundle(
                frameID: UInt64(timestamp + 1000), timestampNanos: timestamp,
                tracks: TrackSet(tracks: [Track(trackID: id)]), playbackInfo: playback)
        }

        review.receive(frame(100, "a"))
        #expect(throws: IdentityReviewError.wrongRecording) {
            try review.bind(recording, store: store)
        }
        playback.recordingHeaderSHA256 = recording.headerSHA256
        review.receive(frame(100, "a"))
        try review.bind(recording, store: store)
        review.pinnedTrackID = "a"
        #expect(review.sourceIDs(selected: "b") == ["a", "b"])
        review.markStart(for: "a")
        review.markEnd(for: "a")
        playback.currentFrameIndex = 1
        review.receive(frame(101, "b"))
        review.markStart(for: "b")
        review.markEnd(for: "b")
        try review.preview(
            .link, selected: "b", objectName: "car", author: "Reviewer",
            reason: "Same object across the inspected handoff", store: store)
        #expect(review.draft?.assignment(trackID: "b", at: 101) == .linked("car"))
        #expect(try store.load(recording).active.isEmpty)
        #expect(review.frame?.tracks?.tracks.first?.trackID == "b")
        try review.saveDraft(store: store)

        let reopened = IdentityReviewSession()
        reopened.runChanged(recording.runID)
        reopened.isOpen = true
        reopened.receive(frame(101, "b"))
        try reopened.bind(recording, store: store)
        #expect(reopened.journal?.assignment(trackID: "b", at: 101) == .linked("car"))
        try reopened.preview(
            .undo, selected: nil, objectName: "", author: "Reviewer", reason: "Reviewed again",
            store: store)
        #expect(try store.load(recording).assignment(trackID: "b", at: 101) == .raw)
        #expect(reopened.frame?.tracks?.tracks.first?.trackID == "b")
        reopened.runChanged("other-run")
        #expect(reopened.journal == nil)
        #expect(reopened.rotation == nil)
    }

    @Test func maskAcceptsOneReplayBoundaryPacketAndRejectsUnmatchedCapture() throws {
        let directory = try PackFixture.writeLabellable()
        defer { removePack(directory) }
        let pack = try AnnotationPack.open(directory: directory)
        let sample = try #require(pack.samples.first)
        let key = try #require(pack.packets.first)
        let reader = try IdentityMaskPack(directory: directory)
        var frame = FrameBundle(
            frameID: sample.sourceFrameID, timestampNanos: sample.timestampNs,
            pointCloud: PointCloudFrame(packetKeys: [key, key + 10]))
        #expect(reader.mask(for: frame)?.sampleID == sample.sampleID)
        frame.pointCloud?.packetKeys = [key + 10]
        #expect(reader.mask(for: frame) == nil)
        frame.pointCloud?.packetKeys = [key, key + 10, key + 11]
        #expect(reader.mask(for: frame) == nil)
    }

    @Test func flagsOnlyTheMarkedSpanAndRejectsConflictingEdits() throws {
        let source = rotation(at: 110, [("false", 0, 0), ("stop", 0, 0)])
        let anchor = try #require(IdentityEvidenceAnchor(source, trackID: "false"))
        var journal = IdentityJournal(recording: recording)
        try journal.append(
            IdentityDecision(
                kind: .falseDetection, author: "Reviewer", reason: "Fixed clutter",
                spans: [span("false", 110, 111)], evidence: [anchor]))
        #expect(journal.assignment(trackID: "false", at: 110) == .excluded)
        #expect(journal.assignment(trackID: "false", at: 111) == .raw)
        #expect(journal.assignment(trackID: "stop", at: 110) == .raw)
        #expect(throws: IdentityReviewError.invalidDecision) {
            try journal.append(
                IdentityDecision(
                    kind: .falseDetection, author: "Reviewer", reason: "Duplicate edit",
                    spans: [span("false", 110, 112)], evidence: [anchor]))
        }
    }
}
