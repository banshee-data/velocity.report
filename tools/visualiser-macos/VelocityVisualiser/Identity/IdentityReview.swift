import CryptoKit
import Darwin
import Foundation

/// The same header/index digest used by scene exports, scoped to the server run
/// and capture named by the recording. Time ranges are native nanoseconds.
struct IdentityRecording: Codable, Equatable, Sendable {
    let runID: String
    let capture: String
    let recordingPath: String
    let vrlogSHA256: String
    let headerSHA256: String
    let startNs: Int64
    let endNs: Int64
    let totalFrames: UInt64

    private struct Header: Decodable {
        let start_ns: Int64
        let end_ns: Int64
        let total_frames: UInt64
        let pcap_path: String?
    }

    static func open(_ directory: URL, for run: Run) throws -> IdentityRecording {
        guard let path = run.vrlogPath,
            directory.resolvingSymlinksInPath()
                == URL(fileURLWithPath: path, isDirectory: true).resolvingSymlinksInPath()
        else { throw IdentityReviewError.wrongRecording }
        let headerBytes = try Data(contentsOf: directory.appendingPathComponent("header.json"))
        let header = try JSONDecoder().decode(Header.self, from: headerBytes)
        let index = try Data(
            contentsOf: directory.appendingPathComponent("index.bin"), options: .mappedIfSafe)
        guard header.total_frames > 0, header.total_frames == UInt64(index.count / 24),
            index.count % 24 == 0, header.start_ns > 0, header.end_ns >= header.start_ns,
            header.end_ns < Int64.max
        else { throw IdentityReviewError.wrongRecording }
        guard
            let capture = [header.pcap_path, run.clipId, run.sourcePath].compactMap({ $0 }).first(
                where: { !$0.isEmpty })
        else { throw IdentityReviewError.missingCapture }
        var digest = SHA256()
        digest.update(data: headerBytes)
        digest.update(data: index)
        return IdentityRecording(
            runID: run.runId, capture: capture,
            recordingPath: directory.resolvingSymlinksInPath().path,
            vrlogSHA256: digest.finalize().map { String(format: "%02x", $0) }.joined(),
            headerSHA256: "sha256:"
                + SHA256.hash(data: headerBytes).map { String(format: "%02x", $0) }.joined(),
            startNs: header.start_ns, endNs: header.end_ns, totalFrames: header.total_frames)
    }

    func contains(_ frame: FrameBundle) -> Bool {
        guard let playback = frame.playbackInfo, playback.sourceMode == .vrlog else { return false }
        return playback.recordingPath == recordingPath
            && playback.recordingHeaderSHA256 == headerSHA256 && playback.totalFrames == totalFrames
            && playback.logStartNs == startNs && playback.logEndNs == endNs
            && frame.timestampNanos >= startNs && frame.timestampNanos <= endNs
    }
}

enum IdentityReviewError: LocalizedError, Equatable {
    case wrongRecording, missingCapture, invalidDecision, changedJournal

    var errorDescription: String? {
        switch self {
        case .wrongRecording: return "Choose the VRLOG for the active recorded run."
        case .missingCapture: return "The recording has no capture identifier."
        case .invalidDecision: return "Check the marked frames, author and decision reason."
        case .changedJournal:
            return "The review journal changed. Reopen the recording to reload it."
        }
    }
}

struct IdentitySourceEvidence: Equatable {
    let trackID: String
    let misses: Int
    let speedMps: Float

    init(_ track: Track) {
        trackID = track.trackID
        misses = track.misses
        speedMps = track.speedMps
    }

    var observed: Bool { misses == 0 }
    var observedSpeed: Float? { observed && speedMps.isFinite && speedMps >= 0 ? speedMps : nil }
}

struct IdentityRotation: Equatable {
    let frameID: UInt64
    let index: UInt64
    let timestamp: Int64
    let sources: [String: IdentitySourceEvidence]

    init(_ frame: FrameBundle, index: UInt64) {
        frameID = frame.frameID
        self.index = index
        timestamp = frame.timestampNanos
        sources = Dictionary(
            (frame.tracks?.tracks ?? []).filter { !$0.trackID.isEmpty && $0.state != .deleted }.map
            { ($0.trackID, IdentitySourceEvidence($0)) }, uniquingKeysWith: { first, _ in first })
    }
}

struct IdentityMoment: Identifiable, Equatable {
    enum Kind: String {
        case start = "Start of visited segment"
        case overlap = "Overlap starts"
        case handoff = "Source changes"
        case reacquired = "Reacquisition"
    }
    let rotation: IdentityRotation
    let kind: Kind
    var id: UInt64 { rotation.index }
}

/// Indexes delivered rotations only. An unvisited or skipped index is
/// never treated as absence or used to infer a transition.
struct IdentityTimeline {
    private(set) var rotations: [UInt64: IdentityRotation] = [:]

    mutating func record(_ rotation: IdentityRotation) { rotations[rotation.index] = rotation }

    func moments(for ids: [String]) -> [IdentityMoment] {
        var previous: IdentityRotation?
        var seenInSegment = Set<String>()
        let relevant = Set(ids)
        return rotations.values.sorted { $0.index < $1.index }.compactMap { rotation in
            let current = Set(rotation.sources.keys).intersection(relevant)
            defer {
                previous = rotation
                seenInSegment.formUnion(current)
            }
            guard let previous, rotation.index > 0, previous.index == rotation.index - 1 else {
                seenInSegment.removeAll()
                return current.isEmpty ? nil : IdentityMoment(rotation: rotation, kind: .start)
            }
            guard !current.isEmpty else { return nil }
            let prior = Set(previous.sources.keys).intersection(relevant)
            if current.count > 1 && prior.count < 2 {
                return IdentityMoment(rotation: rotation, kind: .overlap)
            }
            if current.count == 1, !prior.isEmpty, current != prior {
                return IdentityMoment(rotation: rotation, kind: .handoff)
            }
            if prior.isEmpty, current.isDisjoint(with: seenInSegment) {
                return IdentityMoment(rotation: rotation, kind: .start)
            }
            if current.contains(where: {
                seenInSegment.contains($0) && rotation.sources[$0]?.observed == true
                    && previous.sources[$0]?.observed != true
            }) {
                return IdentityMoment(rotation: rotation, kind: .reacquired)
            }
            return nil
        }
    }
}

struct IdentityDecision: Codable, Equatable, Identifiable {
    enum Kind: String, Codable { case link, split, falseDetection, undo }

    let id: UUID
    let kind: Kind
    let author: String
    let reason: String
    let createdAt: Date
    let spans: [TrackCorrespondence]
    let evidence: [IdentityEvidenceAnchor]
    var undoOf: UUID? = nil

    init(
        kind: Kind, author: String, reason: String, spans: [TrackCorrespondence] = [],
        evidence: [IdentityEvidenceAnchor] = [], undoOf: UUID? = nil
    ) {
        id = UUID()
        self.kind = kind
        self.author = author.trimmingCharacters(in: .whitespacesAndNewlines)
        self.reason = reason.trimmingCharacters(in: .whitespacesAndNewlines)
        createdAt = Date()
        self.spans = spans
        self.evidence = evidence
        self.undoOf = undoOf
    }
}

struct IdentityEvidenceAnchor: Codable, Equatable {
    let frameID: UInt64
    let frameIndex: UInt64
    let timestampNs: Int64
    let trackID: String
    let misses: Int

    init?(_ frame: IdentityRotation, trackID: String) {
        guard let source = frame.sources[trackID] else { return nil }
        frameID = frame.frameID
        frameIndex = frame.index
        timestampNs = frame.timestamp
        self.trackID = trackID
        misses = source.misses
    }
}

struct IdentityJournal: Codable, Equatable {
    let schemaVersion: Int
    let recording: IdentityRecording
    private(set) var decisions: [IdentityDecision]

    init(recording: IdentityRecording) {
        schemaVersion = 1
        self.recording = recording
        decisions = []
    }

    var active: [IdentityDecision] {
        let reverted = Set(decisions.compactMap(\.undoOf))
        return decisions.filter { $0.kind != .undo && !reverted.contains($0.id) }
    }

    mutating func append(_ decision: IdentityDecision) throws {
        guard !decision.author.isEmpty, !decision.reason.isEmpty,
            !decisions.contains(where: { $0.id == decision.id })
        else { throw IdentityReviewError.invalidDecision }
        if decision.kind == .undo {
            guard let id = decision.undoOf, decision.spans.isEmpty, decision.evidence.isEmpty,
                active.contains(where: { $0.id == id })
            else { throw IdentityReviewError.invalidDecision }
        } else {
            let spans = decision.spans
            guard decision.undoOf == nil, !spans.isEmpty, !decision.evidence.isEmpty,
                spans.allSatisfy({
                    $0.runID == recording.runID && !$0.objectID.isEmpty && $0.trackIDs?.count == 1
                        && $0.trackIDs?.first?.isEmpty == false && $0.startNs >= recording.startNs
                        && $0.startNs < $0.endNs && $0.endNs - 1 <= recording.endNs
                }),
                decision.evidence.allSatisfy({ anchor in
                    anchor.timestampNs >= recording.startNs && anchor.timestampNs <= recording.endNs
                        && anchor.frameIndex < recording.totalFrames
                        && spans.contains(where: {
                            $0.trackIDs?.first == anchor.trackID && $0.startNs <= anchor.timestampNs
                                && anchor.timestampNs < $0.endNs
                        })
                })
            else { throw IdentityReviewError.invalidDecision }

            let distinctIDs = Set(spans.compactMap { $0.trackIDs?.first })
            let objects = Set(spans.map(\.objectID))
            switch decision.kind {
            case .link:
                guard distinctIDs.count >= 2, objects.count == 1 else {
                    throw IdentityReviewError.invalidDecision
                }
            case .split:
                guard spans.count == 2, distinctIDs.count == 1, objects.count == 2,
                    spans[0].endNs == spans[1].startNs
                else { throw IdentityReviewError.invalidDecision }
            case .falseDetection:
                guard spans.count == 1 else { throw IdentityReviewError.invalidDecision }
            case .undo: throw IdentityReviewError.invalidDecision
            }
            let priorSpans = active.flatMap(\.spans)
            guard
                !spans.contains(where: { span in
                    priorSpans.contains {
                        $0.trackIDs == span.trackIDs && $0.startNs < span.endNs
                            && span.startNs < $0.endNs
                    }
                })
            else { throw IdentityReviewError.invalidDecision }
        }
        decisions.append(decision)
    }

    /// Only the preview uses this projection. Overlapping linked sources
    /// remain separate, so a reviewer can see what was actually recorded.
    func assignment(trackID: String, at time: Int64) -> Assignment {
        for decision in active.reversed() {
            if let span = decision.spans.first(where: {
                $0.trackIDs?.first == trackID && $0.startNs <= time && time < $0.endNs
            }) {
                return decision.kind == .falseDetection ? .excluded : .linked(span.objectID)
            }
        }
        return .raw
    }

    enum Assignment: Equatable {
        case raw, excluded
        case linked(String)
    }

    func observedPeak(in timeline: IdentityTimeline, objectID: String) -> Float? {
        timeline.rotations.values.compactMap { rotation -> Float? in
            let linked = rotation.sources.values.filter {
                assignment(trackID: $0.trackID, at: rotation.timestamp) == .linked(objectID)
            }
            return linked.count == 1 ? linked.first?.observedSpeed : nil
        }.max()
    }
}

struct IdentityJournalStore {
    let directory: URL

    func load(_ recording: IdentityRecording) throws -> IdentityJournal {
        let file = fileURL(recording)
        guard FileManager.default.fileExists(atPath: file.path) else {
            return IdentityJournal(recording: recording)
        }
        let journal = try JSONDecoder().decode(IdentityJournal.self, from: Data(contentsOf: file))
        guard journal.schemaVersion == 1, journal.recording == recording else {
            throw IdentityReviewError.wrongRecording
        }
        var checked = IdentityJournal(recording: recording)
        for decision in journal.decisions { try checked.append(decision) }
        return checked
    }

    func save(_ journal: IdentityJournal, replacing previous: IdentityJournal) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let lock = fileURL(journal.recording).appendingPathExtension("lock")
        let descriptor = Darwin.open(lock.path, O_CREAT | O_RDWR | O_CLOEXEC, 0o600)
        guard descriptor >= 0 else { throw CocoaError(.fileWriteNoPermission) }
        defer { Darwin.close(descriptor) }
        guard flock(descriptor, LOCK_EX | LOCK_NB) == 0, try load(journal.recording) == previous
        else { throw IdentityReviewError.changedJournal }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        try encoder.encode(journal).write(to: fileURL(journal.recording), options: .atomic)
    }

    private func fileURL(_ recording: IdentityRecording) -> URL {
        let key = Data((recording.runID + "/" + recording.vrlogSHA256).utf8)
        let name = SHA256.hash(data: key).map { String(format: "%02x", $0) }.joined()
        return directory.appendingPathComponent(name + ".json")
    }
}
