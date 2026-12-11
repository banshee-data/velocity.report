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
    case matched(ComparisonGeometry)
    case noRotation
    case differentCoordinates
    case differentPackets
    case missingPackets
    case duplicateRotation

    var label: String {
        switch self {
        case .matched: return "Exact rotation · packet keys agree"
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
    private let directory: URL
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

    func sample(
        for baseline: ComparisonSourceFrame, dashSupport: Bool = false
    ) throws -> ComparisonSample {
        guard let entries = index[baseline.rotation] else { return .noRotation }
        // A background snapshot can share an index instant. Never pick an
        // arbitrary foreground frame when a recording has duplicate rotations.
        guard entries.count <= 8 else { return .duplicateRotation }
        var recorded: Velocity_Visualiser_V1_FrameBundle?
        for entry in entries {
            try Task.checkCancellation()
            let frame = try readFrame(entry)
            guard frame.frameType != .background else { continue }
            guard recorded == nil else { return .duplicateRotation }
            recorded = frame
        }
        guard let frame = recorded else { return .noRotation }
        guard frame.timestampNs == baseline.rotation.timestampNanos,
            frame.frameID == baseline.rotation.frameID
        else { throw ReadError.invalidFrame }
        guard !baseline.sensorID.isEmpty, frame.sensorID == baseline.sensorID,
            frame.hasCoordinateFrame, let coordinates = baseline.coordinateFrame,
            coordinates.isIdentified,
            ComparisonCoordinateFrame(frame.coordinateFrame) == coordinates
        else { return .differentCoordinates }
        guard frame.hasPointCloud, !frame.pointCloud.packetKeys.isEmpty,
            !baseline.packetKeys.isEmpty
        else { return .missingPackets }
        guard frame.pointCloud.packetKeys == baseline.packetKeys else { return .differentPackets }
        return .matched(ComparisonGeometry(frame: frame, dashSupport: dashSupport))
    }

    struct Presentation: Sendable {
        let status: String
        var exactRotation = false
        var overlay: ComparisonOverlay? = nil
        var trackCount: Int? = nil
        var trailCount: Int? = nil
        var change: ComparisonChange? = nil
    }

    func presentation(
        for target: ComparisonSourceFrame, baselineTracks: TrackSet?, mode: ComparisonMode,
        hiddenTrackIDs: Set<String> = []
    ) throws -> Presentation {
        let sample = try sample(for: target, dashSupport: mode == .overlap)
        guard case .matched(let geometry) = sample else {
            return Presentation(status: sample.label)
        }
        guard geometry.hasTracks else {
            return Presentation(
                status: "Exact rotation · B track output unavailable", exactRotation: true)
        }
        var presentation = Presentation(
            status: sample.label, exactRotation: true, trackCount: geometry.trackCount,
            trailCount: geometry.trailCount)
        switch mode {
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
