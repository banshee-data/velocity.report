import Foundation
import SwiftProtobuf

struct ComparisonRotation: Hashable, Sendable {
    let frameID: UInt64
    let timestampNanos: Int64
}

struct ComparisonSourceFrame: Equatable, Sendable {
    let rotation: ComparisonRotation
    let recordingHeaderSHA: String
    let sensorID: String
    let coordinateFrame: ComparisonCoordinateFrame?
    let packetKeys: [UInt64]

    init(recorded frame: Velocity_Visualiser_V1_FrameBundle, headerSHA: String) {
        rotation = ComparisonRotation(frameID: frame.frameID, timestampNanos: frame.timestampNs)
        recordingHeaderSHA = headerSHA
        sensorID = frame.sensorID
        coordinateFrame =
            frame.hasCoordinateFrame ? ComparisonCoordinateFrame(frame.coordinateFrame) : nil
        packetKeys = frame.pointCloud.packetKeys
    }

    init?(_ frame: FrameBundle) {
        guard frame.frameType != .background, let playback = frame.playbackInfo,
            playback.sourceMode == .vrlog, !playback.recording,
            !playback.recordingHeaderSHA256.isEmpty
        else { return nil }
        rotation = ComparisonRotation(frameID: frame.frameID, timestampNanos: frame.timestampNanos)
        recordingHeaderSHA = playback.recordingHeaderSHA256
        sensorID = frame.sensorID
        coordinateFrame = frame.coordinateFrame.map(ComparisonCoordinateFrame.init)
        packetKeys = frame.pointCloud?.packetKeys ?? []
    }
}

struct ComparisonCoordinateFrame: Equatable, Sendable {
    var id: String
    var reference: String
    var latitude: Double
    var longitude: Double
    var altitude: Double
    var rotation: Float

    init(_ frame: CoordinateFrameInfo) {
        id = frame.frameID
        reference = frame.referenceFrame
        latitude = frame.originLat
        longitude = frame.originLon
        altitude = frame.originAlt
        rotation = frame.rotationDeg
    }

    init(_ frame: Velocity_Visualiser_V1_CoordinateFrameInfo) {
        id = frame.frameID
        reference = frame.referenceFrame
        latitude = frame.originLat
        longitude = frame.originLon
        altitude = frame.originAlt
        rotation = frame.rotationDeg
    }

    var isIdentified: Bool { !id.isEmpty && !reference.isEmpty }
}

struct ComparisonRecordingInfo: Sendable {
    let name: String
    let captureName: String?
    let buildVersion: String?
    let buildSHA: String?
    let configHash: String?
    let rotationCount: UInt64?
    let startNanos: Int64
    let endNanos: Int64
}

enum ComparisonSample: Sendable {
    static let exactRotationLabel = "Exact rotation · packet keys agree"

    case matched(ComparisonGeometry)
    case noRotation
    case differentCoordinates
    case differentPackets
    case missingPackets
    case duplicateRotation

    var label: String {
        switch self {
        case .matched: return Self.exactRotationLabel
        case .noRotation: return "B has no frame at this rotation"
        case .differentCoordinates: return "Sensor or coordinate frame differs"
        case .differentPackets: return "Recorded capture packets differ"
        case .missingPackets: return "Recorded packet identity is unavailable"
        case .duplicateRotation: return "B has more than one matching rotation"
        }
    }
}

// The read-only B source uses the FrameBundle VRLOG index. Opening or seeking it
// never calls the playback server. File reads and geometry preparation are
// isolated here so they do not run on the main actor.
actor ComparisonRecording {
    private struct Header: Decodable {
        let version: String
        let totalFrames: UInt64
        let rotationFrames: UInt64?
        let startNs: Int64
        let endNs: Int64
        let pcapPath: String?
        let buildVersion: String?
        let buildGitSha: String?
        let paramsHash: String?
    }

    private struct Entry: Sendable {
        let chunk: UInt32
        let offset: UInt32
    }

    enum ReadError: LocalizedError {
        case invalidIndex
        case unsupportedFormat
        case invalidFrame
        case invalidFile

        var errorDescription: String? {
            switch self {
            case .invalidIndex: return "The VRLOG seek index is empty, incomplete or invalid."
            case .unsupportedFormat: return "Select a FrameBundle VRLOG recording (format 0.5)."
            case .invalidFrame: return "The indexed VRLOG frame is incomplete or invalid."
            case .invalidFile:
                return "A required recording file is missing, too large or unreadable."
            }
        }
    }

    nonisolated let info: ComparisonRecordingInfo
    nonisolated let headerSHA: String
    nonisolated let sceneFingerprint: String
    nonisolated let directory: URL
    private let hasSecurityScope: Bool
    private let index: [ComparisonRotation: [Entry]]
    private var openChunk: (id: UInt32, size: UInt64, handle: FileHandle)?

    init(directory: URL) throws {
        let hasScope = directory.startAccessingSecurityScopedResource()
        var opened = false
        defer { if hasScope && !opened { directory.stopAccessingSecurityScopedResource() } }
        let headerURL = directory.appendingPathComponent("header.json")
        _ = try Self.regularFileSize(headerURL, maxBytes: 64 << 10)
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        let headerBytes = try Data(contentsOf: headerURL)
        let header = try decoder.decode(Header.self, from: headerBytes)
        headerSHA = ComparisonEvidence.headerIdentity(headerBytes)
        guard header.version == "0.5" else { throw ReadError.unsupportedFormat }
        let indexURL = directory.appendingPathComponent("index.bin")
        let bytes = try Self.regularFileSize(indexURL, maxBytes: 64 << 20)
        let stride = 24
        guard bytes > 0, bytes % stride == 0, UInt64(bytes / stride) == header.totalFrames else {
            throw ReadError.invalidIndex
        }
        let data = try Data(contentsOf: indexURL, options: .mappedIfSafe)
        guard data.count == bytes else { throw ReadError.invalidIndex }
        sceneFingerprint = String(
            ComparisonEvidence.headerIdentity(headerBytes + data).dropFirst(7))
        var index: [ComparisonRotation: [Entry]] = [:]
        index.reserveCapacity(bytes / stride)
        try data.withUnsafeBytes { buffer in
            for offset in Swift.stride(from: 0, to: bytes, by: stride) {
                if offset % (stride * 4096) == 0 { try Task.checkCancellation() }
                let frameID = UInt64(
                    littleEndian: buffer.loadUnaligned(fromByteOffset: offset, as: UInt64.self))
                let time = Int64(
                    littleEndian: buffer.loadUnaligned(fromByteOffset: offset + 8, as: Int64.self))
                let chunk = UInt32(
                    littleEndian: buffer.loadUnaligned(fromByteOffset: offset + 16, as: UInt32.self)
                )
                let local = UInt32(
                    littleEndian: buffer.loadUnaligned(fromByteOffset: offset + 20, as: UInt32.self)
                )
                let rotation = ComparisonRotation(frameID: frameID, timestampNanos: time)
                index[rotation, default: []].append(Entry(chunk: chunk, offset: local))
            }
        }
        self.directory = directory
        hasSecurityScope = hasScope
        self.index = index
        info = ComparisonRecordingInfo(
            name: directory.lastPathComponent, captureName: header.pcapPath,
            buildVersion: header.buildVersion, buildSHA: header.buildGitSha,
            configHash: header.paramsHash, rotationCount: header.rotationFrames,
            startNanos: header.startNs, endNanos: header.endNs)
        opened = true
    }

    deinit {
        try? openChunk?.handle.close()
        if hasSecurityScope { directory.stopAccessingSecurityScopedResource() }
    }

    private enum FrameMatch: Sendable {
        case frame(Velocity_Visualiser_V1_FrameBundle)
        case unavailable(ComparisonSample)
    }

    private func indexedFrame(_ rotation: ComparisonRotation) throws -> FrameMatch {
        guard let entries = index[rotation] else { return .unavailable(.noRotation) }
        // A background snapshot can share an index instant. Never pick an
        // arbitrary foreground frame when a recording has duplicate rotations.
        guard entries.count <= 8 else { return .unavailable(.duplicateRotation) }
        var recorded: Velocity_Visualiser_V1_FrameBundle?
        for entry in entries {
            try Task.checkCancellation()
            let frame = try readFrame(entry)
            guard frame.frameType != .background else { continue }
            guard recorded == nil else { return .unavailable(.duplicateRotation) }
            recorded = frame
        }
        guard let frame = recorded else { return .unavailable(.noRotation) }
        guard frame.timestampNs == rotation.timestampNanos, frame.frameID == rotation.frameID else {
            throw ReadError.invalidFrame
        }
        return .frame(frame)
    }

    private func alignedFrame(to baseline: ComparisonSourceFrame) throws -> FrameMatch {
        let indexed = try indexedFrame(baseline.rotation)
        guard case .frame(let frame) = indexed else { return indexed }
        let candidate = ComparisonSourceFrame(recorded: frame, headerSHA: headerSHA)
        guard !baseline.sensorID.isEmpty, candidate.sensorID == baseline.sensorID,
            let coordinates = baseline.coordinateFrame, coordinates.isIdentified,
            candidate.coordinateFrame == coordinates
        else { return .unavailable(.differentCoordinates) }
        guard !candidate.packetKeys.isEmpty, !baseline.packetKeys.isEmpty else {
            return .unavailable(.missingPackets)
        }
        guard candidate.packetKeys == baseline.packetKeys else {
            return .unavailable(.differentPackets)
        }
        return indexed
    }

    func source(at rotation: ComparisonRotation) throws -> ComparisonSourceFrame? {
        guard case .frame(let frame) = try indexedFrame(rotation) else { return nil }
        return ComparisonSourceFrame(recorded: frame, headerSHA: headerSHA)
    }

    func sample(
        for baseline: ComparisonSourceFrame, dashSupport: Bool = false
    ) throws -> ComparisonSample {
        switch try alignedFrame(to: baseline) {
        case .frame(let frame):
            return .matched(ComparisonGeometry(frame: frame, dashSupport: dashSupport))
        case .unavailable(let sample): return sample
        }
    }

    /// Load only a small centred window for one explicitly accepted pair. Each
    /// B row independently verifies the same capture inputs and exact rotation.
    func deltaInputs(
        around active: ComparisonSourceFrame, pair: ComparisonDeltaPair,
        comparedTo candidate: ComparisonRecording
    ) async throws -> [ComparisonDeltaInput] {
        guard try source(at: active.rotation) == active else {
            throw ComparisonEvidence.ReadError.wrongRecording
        }
        let centre = active.rotation.frameID
        let grouped = Dictionary(
            grouping: index.keys.filter {
                absDistance($0.frameID, centre) <= ComparisonDeltaWindow.radius
            }, by: \.frameID)
        var inputs: [ComparisonDeltaInput] = []
        for id in grouped.keys.sorted() {
            try Task.checkCancellation()
            guard let keys = grouped[id], keys.count == 1, let rotation = keys.first,
                case .frame(let frame) = try indexedFrame(rotation)
            else { continue }
            let identity = ComparisonSourceFrame(recorded: frame, headerSHA: headerSHA)
            guard identity.sensorID == active.sensorID,
                identity.coordinateFrame == active.coordinateFrame
            else {
                inputs.append(
                    .init(
                        rotation: rotation,
                        alignmentIssue: "A coordinate frame changed in this window"))
                continue
            }
            guard frame.hasTracks else {
                inputs.append(.init(rotation: rotation, alignmentIssue: "A has no track payload"))
                continue
            }
            let a = ComparisonAnchorSet(frame.tracks, at: rotation.timestampNanos).points[pair.a]
            switch try await candidate.alignedFrame(to: identity) {
            case .frame(let b):
                let anchor =
                    b.hasTracks
                    ? ComparisonAnchorSet(b.tracks, at: rotation.timestampNanos).points[pair.b]
                    : nil
                inputs.append(.init(rotation: rotation, a: a, b: anchor))
            case .unavailable(let reason):
                inputs.append(.init(rotation: rotation, a: a, alignmentIssue: reason.label))
            }
        }
        return inputs
    }

    private func absDistance(_ a: UInt64, _ b: UInt64) -> UInt64 { max(a, b) - min(a, b) }

    struct Presentation: Sendable {
        let status: String
        var exactRotation = false
        var overlay: ComparisonOverlay? = nil
        var trackCount: Int? = nil
        var trailCount: Int? = nil
        var change: ComparisonChange? = nil
        var anchors: ComparisonAnchorSet? = nil
    }

    func presentation(
        for target: ComparisonSourceFrame, baselineTracks: TrackSet?, mode: ComparisonMode,
        hiddenTrackIDs: Set<String> = []
    ) throws -> Presentation {
        let frame: Velocity_Visualiser_V1_FrameBundle
        switch try alignedFrame(to: target) {
        case .frame(let value): frame = value
        case .unavailable(let reason): return Presentation(status: reason.label)
        }
        guard frame.hasTracks else {
            return Presentation(
                status: "Exact rotation · B track output unavailable", exactRotation: true)
        }
        if mode == .delta {
            return Presentation(
                status: ComparisonSample.exactRotationLabel, exactRotation: true,
                anchors: ComparisonAnchorSet(frame.tracks, at: target.rotation.timestampNanos))
        }
        let geometry = ComparisonGeometry(frame: frame, dashSupport: mode == .overlap)
        var presentation = Presentation(
            status: ComparisonSample.exactRotationLabel, exactRotation: true,
            trackCount: geometry.trackCount, trailCount: geometry.trailCount)
        switch mode {
        case .delta: break
        case .overlap: presentation.overlay = geometry.overlap()
        case .diff:
            if let baselineTracks,
                let (overlay, change) = geometry.diff(
                    from: ComparisonGeometry(
                        tracks: baselineTracks, time: target.rotation.timestampNanos,
                        hiddenTrackIDs: hiddenTrackIDs))
            {
                presentation.overlay = overlay
                presentation.change = change
            } else {
                return Presentation(
                    status: "Exact rotation · A track output unavailable", exactRotation: true)
            }
        }
        return presentation
    }

    private func readFrame(_ entry: Entry) throws -> Velocity_Visualiser_V1_FrameBundle {
        if openChunk?.id != entry.chunk {
            try openChunk?.handle.close()
            openChunk = nil
            let file = directory.appendingPathComponent("frames").appendingPathComponent(
                String(format: "chunk_%04u.pb", entry.chunk))
            let size = try Self.regularFileSize(file, maxBytes: 8 << 30)
            openChunk = (entry.chunk, UInt64(size), try FileHandle(forReadingFrom: file))
        }
        guard let chunk = openChunk, UInt64(entry.offset) + 4 <= chunk.size else {
            throw ReadError.invalidFrame
        }
        try chunk.handle.seek(toOffset: UInt64(entry.offset))
        guard let prefix = try chunk.handle.read(upToCount: 4), prefix.count == 4 else {
            throw ReadError.invalidFrame
        }
        let length = Int(
            prefix.withUnsafeBytes { UInt32(littleEndian: $0.loadUnaligned(as: UInt32.self)) })
        guard length > 0, length <= 64 << 20,
            UInt64(entry.offset) + 4 + UInt64(length) <= chunk.size,
            let bytes = try chunk.handle.read(upToCount: length), bytes.count == length
        else { throw ReadError.invalidFrame }
        return try Velocity_Visualiser_V1_FrameBundle(serializedBytes: bytes)
    }

    private static func regularFileSize(_ url: URL, maxBytes: Int) throws -> Int {
        let values = try url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
        guard values.isRegularFile == true, let size = values.fileSize, size <= maxBytes else {
            throw ReadError.invalidFile
        }
        return size
    }
}

extension ComparisonRecording {
    /// Do not infer a B match across scene IDs, coasts or different packets.
    private func counterpart(
        _ source: ComparisonSourceFrame, observation: SplitObservation
    ) throws -> (String?, String?) {
        switch try alignedFrame(to: source) {
        case .unavailable(let issue): return (nil, issue.label)
        case .frame(let frame):
            let matches = frame.tracks.tracks.filter {
                $0.state != .deleted && $0.misses == 0 && !$0.trackID.isEmpty
                    && hypot(Double($0.x) - observation.x, Double($0.y) - observation.y) <= 1
            }
            if matches.count == 1 { return (matches[0].trackID, nil) }
            return (nil, matches.isEmpty ? "No observed B within 1 m" : "Multiple B matches")
        }
    }

    func splitDetail(
        _ item: SplitCase, comparedTo b: ComparisonRecording?,
        witnesses: [Int64: [SplitWitness]] = [:]
    ) async throws -> SplitDetail {
        let samples =
            item.before.tail.map { ($0, item.before.id) }
            + item.after.head.map { ($0, item.after.id) }
        let times = Set(samples.map { $0.0.time })
        let rotations = Dictionary(
            grouping: index.keys.filter { times.contains($0.timestampNanos) }, by: \.timestampNanos)
        var rows: [SplitDetail.Sample] = []
        for (point, id) in samples {
            try Task.checkCancellation()
            guard let keys = rotations[point.time], keys.count <= 8 else {
                throw SplitIssue.mismatchedState
            }
            // Older recordings can index a background snapshot under another
            // frame ID at the same time. Require exactly one foreground rotation.
            var observed: Velocity_Visualiser_V1_FrameBundle?
            for key in keys {
                switch try indexedFrame(key) {
                case .unavailable(.noRotation): continue
                case .unavailable: throw SplitIssue.mismatchedState
                case .frame(let frame):
                    guard observed == nil else { throw SplitIssue.mismatchedState }
                    observed = frame
                }
            }
            guard let frame = observed else { throw SplitIssue.mismatchedState }
            let key = ComparisonRotation(frameID: frame.frameID, timestampNanos: point.time)
            let matches = frame.tracks.tracks.filter { $0.trackID == id && $0.state != .deleted }
            guard matches.count == 1, let track = matches.first, track.misses == 0,
                hypot(Double(track.x) - point.x, Double(track.y) - point.y) < 0.01
            else { throw SplitIssue.mismatchedState }
            let clusters = frame.clusters.clusters.filter { $0.clusterID == point.cluster }
            var count: Int32?
            if clusters.count == 1, let cluster = clusters.first, let x = point.meanX,
                let y = point.meanY, cluster.pointsCount > 0,
                hypot(Double(cluster.centroidX) - x, Double(cluster.centroidY) - y) <= 0.01
            {
                count = cluster.pointsCount
            }
            let verified = SplitWitness.count(
                witnesses[point.time] ?? [], at: point, rotation: key.frameID)
            let conflict = count != nil && verified != nil && count != verified
            var support: SplitWitness.Span?
            if !conflict, verified != nil, samples.count == 10 {
                let match = witnesses[point.time]?.first {
                    $0.timeNs == point.time && $0.rotation == key.frameID
                        && $0.clusterId == point.cluster
                }
                support = match?.span(from: samples[0].0, to: samples[9].0)
            }
            let identity = ComparisonSourceFrame(recorded: frame, headerSHA: headerSHA)
            var other: (String?, String?)?
            if let b {
                do { other = try await b.counterpart(identity, observation: point) } catch {
                    try Task.checkCancellation()
                    other = (nil, error.localizedDescription)
                }
            }
            rows.append(
                .init(
                    source: id, rotation: key.frameID, time: point.time, cluster: point.cluster,
                    returns: conflict ? nil : (verified ?? count),
                    reconstructed: !conflict && verified != nil, nis: point.nis,
                    length: track.bboxLength, width: track.bboxWidth, height: track.bboxHeight,
                    x: point.x, y: point.y, vx: point.vx, vy: point.vy, bID: other?.0,
                    issue: other?.1, support: support))
        }
        return SplitDetail(samples: rows, boundary: item.before.tail.count, compared: b != nil)
    }
}

struct SplitDetail: Encodable, Sendable {
    struct Sample: Encodable, Sendable {
        let source: String
        let rotation: UInt64
        let time: Int64
        let cluster: Int64?
        let returns: Int32?
        let reconstructed: Bool
        let nis: Double?
        let length, width, height: Float
        let x, y, vx, vy: Double
        let bID, issue: String?
        var support: SplitWitness.Span? = nil
    }
    let samples: [Sample]
    let boundary: Int
    let compared: Bool

    // Ratios need complete, observed samples. Never count a missing cluster as zero.
    var returnLoss: Double? {
        let values = samples.prefix(boundary).compactMap(\.returns)
        guard boundary == 4, values.count == 4, let peak = values.max(), peak > 0 else {
            return nil
        }
        return 1 - Double(values[3]) / Double(peak)
    }
    var recovery: Double? {
        let values = samples.dropFirst(boundary).compactMap(\.returns)
        guard samples.count - boundary == 6, values.count == 6, let peak = values.max(),
            values[0] > 0
        else { return nil }
        return Double(peak) / Double(values[0])
    }

    var showsReturnDrop: Bool {
        guard let returnLoss, let recovery else { return false }
        return returnLoss >= 0.70 && recovery >= 3
    }

    var outcome: String {
        guard compared else { return "Open B to check the tracker update" }
        let left = samples.prefix(boundary)
        let right = samples.dropFirst(boundary)
        guard left.count >= 2, right.count >= 2, samples.allSatisfy({ $0.bID != nil }),
            Set(left.map(\.bID)).count == 1, Set(right.map(\.bID)).count == 1
        else { return "B unresolved · check sample matches" }
        return left.last?.bID == right.first?.bID
            ? "B · one nearby ID across sampled sides" : "B · two nearby IDs remain"
    }

    func decision(in scan: SplitScan) -> String {
        guard let from = samples.prefix(boundary).last?.bID,
            let to = samples.dropFirst(boundary).first?.bID, compared,
            samples.prefix(boundary).count >= 2, samples.dropFirst(boundary).count >= 2,
            samples.prefix(boundary).allSatisfy({ $0.bID == from }),
            samples.dropFirst(boundary).allSatisfy({ $0.bID == to })
        else { return "unresolved" }
        if from == to { return "single sampled ID" }
        return scan.cases.first(where: { $0.before.id == from && $0.after.id == to })?.reason
            ?? "pair outside B scan"
    }

    func summary(
        _ item: SplitCase, fingerprint: String, candidate: String?, other: SplitScan? = nil
    ) throws -> String {
        struct Export: Encodable {
            let recording, decision, comparison: String
            let candidate, candidateDecision, from, to, movement: String?
            let projection: String?
            let shadow: SplitAudit.Shadow?
            let competitor: SplitAudit.Competitor?
            let directionCosines: [Double?]
            let returnLossFraction, recoveryFactor, centreDistanceMetres,
                searchRadiusMetres: Double?
            let explanation: String
            let beforeObservations, afterObservations: Int
            let coastSeconds: Double
            let gapSeconds, separationMetres, predictionResidualMetres: Double
            let evidence: SplitDetail
        }
        let report = Export(
            recording: fingerprint, decision: item.reason, comparison: outcome,
            candidate: candidate, candidateDecision: other.map { decision(in: $0) },
            from: item.decision?.from, to: item.decision?.to, movement: item.movement,
            projection: item.projection, shadow: item.decision?.shadow,
            competitor: item.decision?.competitor, directionCosines: item.cosines,
            returnLossFraction: returnLoss, recoveryFactor: recovery,
            centreDistanceMetres: item.centreDistance,
            searchRadiusMetres: item.junction.map { 2 * $0.radius }, explanation: item.explanation,
            beforeObservations: item.before.observations,
            afterObservations: item.after.observations,
            coastSeconds: Double(item.before.end - item.last.time) / 1e9, gapSeconds: item.gap,
            separationMetres: item.separation, predictionResidualMetres: item.residual,
            evidence: self)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        return String(decoding: try encoder.encode(report), as: UTF8.self)
    }
}

extension ComparisonRecording {
    struct TurnControl: Decodable {
        struct Point: Decodable {
            enum CodingKeys: String, CodingKey {
                case time = "T"
                case x = "X"
                case y = "Y"
            }
            let time, x, y: Double
            var micros: Int64? { Int64(exactly: (time * 1e6).rounded()) }
        }
        enum CodingKeys: String, CodingKey {
            case id = "ID"
            case arm = "Arm"
            case from = "From"
            case to = "To"
        }
        let id, arm: String
        let from, to: Point
    }

    // Bind the two measured endpoints directly to foreground rotations.
    // A masked positive example must have the same unique observed native
    // identity at both ends, regardless of the compact scene key.
    func checkControls(_ url: URL, baseline: SplitAudit) throws -> [String] {
        let attributes = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
        guard attributes.isRegularFile == true, let size = attributes.fileSize, size <= 4 << 20
        else { throw SplitIssue.wrongAudit }
        let cuts = try JSONDecoder().decode([String: TurnControl].self, from: Data(contentsOf: url))
        guard cuts.count <= 4096, baseline.header.sourceVrlogSha256 == sceneFingerprint else {
            throw SplitIssue.wrongAudit
        }
        let frames = Dictionary(
            grouping: index.keys.filter { $0.timestampNanos >= info.startNanos },
            by: { ($0.timestampNanos - info.startNanos) / 1000 })
        func identity(_ p: TurnControl.Point) throws -> String? {
            guard let us = p.micros, let keys = frames[us], keys.count <= 8 else { return nil }
            var observed: String?
            for key in keys {
                switch try indexedFrame(key) {
                case .unavailable(.noRotation): continue
                case .unavailable: return nil
                case .frame(let frame):
                    let matches = frame.tracks.tracks.filter {
                        $0.misses == 0 && $0.state != .deleted
                            && hypot(Double($0.x) - p.x, Double($0.y) - p.y) <= 0.01
                    }
                    guard observed == nil, matches.count == 1, let id = matches.first?.trackID,
                        !id.isEmpty
                    else { return nil }
                    observed = id
                }
            }
            return observed
        }
        var missing = [String]()
        for (key, c) in cuts {
            try Task.checkCancellation()
            guard key == c.arm + "-" + c.id, c.from.time < c.to.time,
                baseline.raw.contains(where: {
                    $0.ids == [c.id] && $0.startS <= c.from.time && $0.endS >= c.to.time
                }), let a = try identity(c.from), let b = try identity(c.to), a == b
            else {
                missing.append(key)
                continue
            }
        }
        return missing.sorted()
    }
}
