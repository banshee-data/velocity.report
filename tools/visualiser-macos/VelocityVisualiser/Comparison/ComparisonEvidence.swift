import CryptoKit
import Foundation
import zlib

/// Coverage and flag counts from the recorder's version 1 filter sidecar.
/// A missing row is unknown, and a reported flag is a diagnostic.
struct ComparisonEvidence: Sendable {
    private struct Header: Decodable { let version: Int }

    private struct Row: Decodable {
        struct Flag: Decodable {
            let clusterID: Int
            enum CodingKeys: String, CodingKey { case clusterID = "cluster_id" }
        }
        let t: Int64
        let sharedDetections: [Flag]?

        enum CodingKeys: String, CodingKey {
            case t
            case sharedDetections = "shared_detections"
        }
    }

    enum ReadError: LocalizedError {
        case wrongRecording
        case missingSidecar
        case invalidSidecar

        var errorDescription: String? {
            switch self {
            case .wrongRecording: return "This folder does not match the selected recording header."
            case .missingSidecar: return "No local filter sidecar is available."
            case .invalidSidecar:
                return "The filter sidecar is unreadable, unsupported or incomplete."
            }
        }
    }

    let rows: [Int64: Int]
    let flaggedTimes: Set<Int64>

    var flaggedReports: Int { flaggedTimes.reduce(0) { $0 + (rows[$1] ?? 0) } }

    static func headerIdentity(_ header: Data) -> String {
        "sha256:" + SHA256.hash(data: header).map { String(format: "%02x", $0) }.joined()
    }

    static func read(
        directory: URL, matching headerSHA: String, visit: ((Data) throws -> Void)? = nil
    ) throws -> Self {
        let hasScope = directory.startAccessingSecurityScopedResource()
        defer { if hasScope { directory.stopAccessingSecurityScopedResource() } }
        let headerURL = directory.appendingPathComponent("header.json")
        let headerFile = try FileHandle(forReadingFrom: headerURL)
        defer { try? headerFile.close() }
        guard let header = try headerFile.read(upToCount: (64 << 10) + 1), header.count <= 64 << 10,
            headerIdentity(header) == headerSHA
        else { throw ReadError.wrongRecording }

        let sidecar = directory.appendingPathComponent("filter_record.ndjson.gz")
        let values = try? sidecar.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
        guard values?.isRegularFile == true, let size = values?.fileSize else {
            throw ReadError.missingSidecar
        }
        guard size > 0, size <= 512 << 20 else { throw ReadError.invalidSidecar }
        guard
            let file = sidecar.withUnsafeFileSystemRepresentation({ path in
                path.flatMap { gzopen($0, "rb") }
            })
        else { throw ReadError.invalidSidecar }
        defer { gzclose(file) }
        guard gzdirect(file) == 0 else { throw ReadError.invalidSidecar }

        let decoder = JSONDecoder()
        var rows: [Int64: Int] = [:]
        var flags = Set<Int64>()
        var line = Data()
        var headerRead = false
        var inflated = 0
        var buffer = Data(count: 128 << 10)
        while true {
            try Task.checkCancellation()
            let count = buffer.withUnsafeMutableBytes {
                Int(gzread(file, $0.baseAddress, UInt32($0.count)))
            }
            guard count >= 0 else { throw ReadError.invalidSidecar }
            if count == 0 {
                var status: Int32 = 0
                _ = gzerror(file, &status)
                guard status == Z_OK, line.isEmpty, headerRead else {
                    throw ReadError.invalidSidecar
                }
                return Self(rows: rows, flaggedTimes: flags)
            }
            inflated += count
            guard inflated <= 1 << 30 else { throw ReadError.invalidSidecar }
            var start = 0
            while start < count {
                let end = buffer[start..<count].firstIndex(of: 10) ?? count
                guard line.count + end - start <= 4 << 20 else { throw ReadError.invalidSidecar }
                line.append(contentsOf: buffer[start..<end])
                if end < count {
                    if headerRead {
                        try visit?(line)
                        let row = try decoder.decode(Row.self, from: line)
                        let reports = row.sharedDetections?.count ?? 0
                        guard row.t > 0, rows.updateValue(reports, forKey: row.t) == nil,
                            rows.count <= 1_000_000
                        else { throw ReadError.invalidSidecar }
                        if reports > 0 { flags.insert(row.t) }
                    } else {
                        guard try decoder.decode(Header.self, from: line).version == 1 else {
                            throw ReadError.invalidSidecar
                        }
                        headerRead = true
                    }
                    line.removeAll(keepingCapacity: true)
                }
                start = end + 1
            }
        }
    }
}

struct ComparisonEvent: Identifiable, Sendable {
    let time: Int64
    let aReports: Int?
    let bReports: Int?
    var id: Int64 { time }

    var label: String {
        switch (aReports, bReports) {
        case (0?, let count?) where count > 0: return "B-only flag"
        case (let count?, 0?) where count > 0: return "A-only flag"
        case (nil, _): return "B flag · A evidence unavailable"
        case (_, nil): return "A flag · B evidence unavailable"
        default: return "Both runs flagged"
        }
    }

    static func timeline(a: ComparisonEvidence?, b: ComparisonEvidence?) -> [Self] {
        let times = (a?.flaggedTimes ?? []).union(b?.flaggedTimes ?? [])
        return times.sorted().map { time in
            Self(time: time, aReports: a?.rows[time], bReports: b?.rows[time])
        }
    }
}

/// A timestamp seek can land on the next A rotation when a diagnostic falls
/// in a gap. Advance from the selected diagnostic while the cursor is there.
struct ComparisonFlagSelection {
    let requested: Int64
    let landedFrameIndex: UInt64

    func anchor(at cursor: Int64, frameIndex: UInt64) -> Int64 {
        frameIndex == landedFrameIndex ? requested : cursor
    }

    func isInGap(at cursor: Int64, frameIndex: UInt64) -> Bool {
        frameIndex == landedFrameIndex && requested < cursor
    }
}
