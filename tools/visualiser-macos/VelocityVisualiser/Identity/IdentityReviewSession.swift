import Combine
import Foundation
import simd

@MainActor final class IdentityReviewSession: ObservableObject {
    @Published var isOpen = false
    @Published var pinnedTrackID: String?
    @Published var showReviewed = false
    @Published private(set) var rotation: IdentityRotation?
    @Published private(set) var journal: IdentityJournal?
    @Published private(set) var draft: IdentityJournal?
    @Published private(set) var marks: [String: Mark] = [:]
    @Published private(set) var mask: IdentityMask?
    @Published private(set) var maskPackName: String?
    @Published var message: String?

    struct Mark: Equatable {
        let first: IdentityEvidenceAnchor
        var last: IdentityEvidenceAnchor?
    }

    private(set) var timeline = IdentityTimeline()
    private(set) var frame: FrameBundle?
    private var attachedLabels: IdentityMaskPack?
    private var lastMaskOrdinal: UInt64?
    private var replayKey: ReplayKey?
    private var currentRun: String?

    private struct ReplayKey: Equatable {
        let epoch: UInt64
        let header: String
        let path: String
    }

    init() {}

    func runChanged(_ id: String?) {
        guard currentRun != id else { return }
        currentRun = id
        clearRecording()
    }

    private func clearRecording() {
        replayKey = nil
        timeline = IdentityTimeline()
        rotation = nil
        frame = nil
        pinnedTrackID = nil
        journal = nil
        draft = nil
        marks = [:]
        showReviewed = false
        mask = nil
        maskPackName = nil
        attachedLabels = nil
        lastMaskOrdinal = nil
        message = nil
    }

    func receive(_ frame: FrameBundle) {
        guard isOpen, currentRun != nil, frame.frameType != .background,
            let playback = frame.playbackInfo, playback.sourceMode == .vrlog, playback.seekable
        else { return }
        let key = ReplayKey(
            epoch: playback.replayEpoch, header: playback.recordingHeaderSHA256,
            path: playback.recordingPath)
        if let replayKey, replayKey != key { clearRecording() }
        replayKey = key
        let latest = IdentityRotation(frame, index: playback.currentFrameIndex)
        self.frame = frame
        timeline.record(latest)
        showMask(on: frame, index: playback.currentFrameIndex)
        rotation = latest
    }

    func bind(_ recording: IdentityRecording, store: IdentityJournalStore) throws {
        guard currentRun == recording.runID, let frame, recording.contains(frame) else {
            throw IdentityReviewError.wrongRecording
        }
        journal = try store.load(recording)
        draft = nil
        message = nil
    }

    func setMaskPack(_ pack: IdentityMaskPack) {
        attachedLabels = pack
        maskPackName = pack.name
        lastMaskOrdinal = nil
        if let frame, let rotation { showMask(on: frame, index: rotation.index) }
    }

    private func showMask(on frame: FrameBundle, index: UInt64) {
        guard lastMaskOrdinal != index else { return }
        lastMaskOrdinal = index
        mask = attachedLabels?.mask(for: frame)
    }

    func sourceIDs(selected: String?) -> [String] {
        [pinnedTrackID, selected].compactMap { $0 }.reduce(into: []) {
            if !$0.contains($1) { $0.append($1) }
        }
    }

    func markStart(for trackID: String) {
        guard let rotation, let anchor = IdentityEvidenceAnchor(rotation, trackID: trackID) else {
            return
        }
        marks[trackID] = Mark(first: anchor)
    }

    func markEnd(for trackID: String) {
        guard let rotation, let anchor = IdentityEvidenceAnchor(rotation, trackID: trackID),
            var mark = marks[trackID], anchor.timestampNs >= mark.first.timestampNs
        else { return }
        mark.last = anchor
        marks[trackID] = mark
    }

    func preview(
        _ kind: IdentityDecision.Kind, selected: String?, objectName: String, author: String,
        reason: String, store: IdentityJournalStore
    ) throws {
        guard let previous = journal, let frame, previous.recording.contains(frame) else {
            throw IdentityReviewError.wrongRecording
        }
        let object = objectName.trimmingCharacters(in: .whitespacesAndNewlines)
        let identity = object.isEmpty ? UUID().uuidString : object
        func span(_ id: String, start: Int64, end: Int64, objectID: String) -> TrackCorrespondence {
            TrackCorrespondence(
                objectID: objectID, runID: previous.recording.runID, trackIDs: [id], startNs: start,
                endNs: end)
        }
        let decision: IdentityDecision
        switch kind {
        case .link:
            let links = marks.keys.sorted().compactMap { id -> (TrackCorrespondence, Mark)? in
                guard let mark = marks[id], let last = mark.last else { return nil }
                return (
                    span(
                        id, start: mark.first.timestampNs, end: last.timestampNs + 1,
                        objectID: identity), mark
                )
            }
            decision = IdentityDecision(
                kind: kind, author: author, reason: reason, spans: links.map { $0.0 },
                evidence: links.flatMap { [$0.1.first, $0.1.last].compactMap { $0 } })
        case .split, .falseDetection:
            guard let id = selected, let mark = marks[id], let last = mark.last else {
                throw IdentityReviewError.invalidDecision
            }
            let start = mark.first.timestampNs
            let end = last.timestampNs + 1
            if kind == .split {
                guard let rotation, let boundary = IdentityEvidenceAnchor(rotation, trackID: id),
                    boundary.timestampNs > start, boundary.timestampNs < end
                else { throw IdentityReviewError.invalidDecision }
                decision = IdentityDecision(
                    kind: kind, author: author, reason: reason,
                    spans: [
                        span(id, start: start, end: boundary.timestampNs, objectID: identity),
                        span(
                            id, start: boundary.timestampNs, end: end, objectID: UUID().uuidString),
                    ], evidence: [mark.first, boundary, last])
            } else {
                decision = IdentityDecision(
                    kind: kind, author: author, reason: reason,
                    spans: [span(id, start: start, end: end, objectID: identity)],
                    evidence: [mark.first, last])
            }
        case .undo:
            guard let id = previous.active.last?.id else {
                throw IdentityReviewError.invalidDecision
            }
            decision = IdentityDecision(kind: .undo, author: author, reason: reason, undoOf: id)
        }
        var next = previous
        try next.append(decision)
        if kind == .undo {
            try store.save(next, replacing: previous)
            journal = next
            message = "Undo saved."
        } else {
            draft = next
            showReviewed = true
            message = "Review the preview, then save or discard this decision."
        }
    }

    func discardDraft() {
        draft = nil
        message = nil
    }

    func saveDraft(store: IdentityJournalStore) throws {
        guard let draft, let journal, let frame, journal.recording.contains(frame) else {
            throw IdentityReviewError.wrongRecording
        }
        try store.save(draft, replacing: journal)
        self.journal = draft
        self.draft = nil
        marks = [:]
        message = "Decision saved."
    }
}

struct IdentityMask {
    struct Point {
        let position: SIMD2<Float>
        let reviewed: Bool
    }

    let sampleID: Int
    let revision: Int
    let points: [Point]
}

struct IdentityMaskPack {
    private let pack: AnnotationPack
    private let document: MembershipDocument
    private let samples: [Int64: [AnnotationSample]]
    private let masks: [Int: [FrameMask]]
    private let reviewedObjects: Set<String>

    var name: String { pack.directory.lastPathComponent }

    init(directory: URL) throws {
        pack = try AnnotationPack.open(directory: directory)
        let linked = try LabelSetLink.read(packDirectory: directory)
        let labelGrant = linked.flatMap {
            PackFolderAccess().beginAccess(for: $0.directory(packDirectory: directory))
        }
        defer { labelGrant?.end() }
        document = try LabelSetMembership(pack: pack).load(allowRecovery: false)
        samples = Dictionary(grouping: pack.samples, by: \.timestampNs)
        masks = Dictionary(grouping: document.sidecar.masks, by: \.sampleID)
        reviewedObjects = Set(
            document.sidecar.objects.filter { $0.status == .reviewed }.map(\.objectID))
    }

    /// Require exact time, frame and per-sample packet identifiers. The pack
    /// supplies its own point coordinates and mask indices.
    func mask(for frame: FrameBundle) -> IdentityMask? {
        guard
            let matching = samples[frame.timestampNanos]?.filter({
                $0.sourceFrameID == frame.frameID
            }), matching.count == 1, let sample = matching.first,
            let layout = pack.manifest.returnLayout, layout.perPacket > 0,
            let packets = frame.pointCloud?.packetKeys, !packets.isEmpty
        else { return nil }
        let start = sample.returnStart / layout.perPacket
        let end = sample.returnEnd / layout.perPacket
        guard end <= UInt64(pack.packets.count), start < end else { return nil }
        let packKeys = Set(pack.packets[Int(start)..<Int(end)])
        let replayKeys = Set(packets)
        // An exported pack can omit the extra replay packet at a rotation edge.
        guard packKeys.isSubset(of: replayKeys), replayKeys.count - packKeys.count <= 1,
            let points = try? pack.points(sampleID: sample.sampleID)
        else { return nil }
        let selected = (masks[sample.sampleID] ?? []).flatMap { mask in
            let reviewed = mask.status == .reviewed && reviewedObjects.contains(mask.objectID)
            return mask.pointIndices.compactMap { index -> IdentityMask.Point? in
                guard points.x.indices.contains(index) else { return nil }
                return IdentityMask.Point(
                    position: SIMD2(points.x[index], points.y[index]), reviewed: reviewed)
            }
        }
        return IdentityMask(
            sampleID: sample.sampleID, revision: document.revision, points: selected)
    }
}
