import Darwin
import Foundation

enum CaptureStorage {
    static let reserveBytes: UInt64 = 128 * 1024 * 1024

    static func prepare(_ directory: URL) throws {
        if !FileManager.default.fileExists(atPath: directory.path) {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try syncDirectory(directory.deletingLastPathComponent())
        }
        #if os(iOS)
            var directory = directory
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try directory.setResourceValues(values)
        #endif
    }

    static func capacity(at directory: URL) throws -> UInt64 {
        var space = statfs()
        guard statfs(directory.path, &space) == 0 else { throw CaptureError.system("Check available storage") }
        return UInt64(space.f_bsize) * UInt64(space.f_bavail)
    }

    static func usableBytes(_ capacity: UInt64) -> UInt64 {
        capacity - min(capacity, reserveBytes)
    }

    static func checkpoint(_ file: FileHandle) throws {
        while fcntl(file.fileDescriptor, F_FULLFSYNC) == -1 {
            switch errno {
            case EINTR:
                continue
            case EINVAL, ENOTSUP, ENOTTY:
                try file.synchronize()
                return
            default:
                throw CaptureError.system("Checkpoint capture")
            }
        }
    }

    static func syncDirectory(_ directory: URL) throws {
        let fd = open(directory.path, O_RDONLY | O_DIRECTORY)
        guard fd >= 0 else { throw CaptureError.system("Open capture directory") }
        defer { _ = Darwin.close(fd) }
        while fsync(fd) == -1 {
            if errno != EINTR { throw CaptureError.system("Sync capture directory") }
        }
    }

    static func recover(_ partial: URL) throws -> (URL, PCAPSummary) {
        guard partial.lastPathComponent.hasPrefix("hesai-"), partial.pathExtension == "partial" else {
            throw CaptureError("Select an interrupted recording from this device’s capture library.")
        }
        let final = partial.deletingPathExtension().appendingPathExtension("recovered.pcap")
        guard !FileManager.default.fileExists(atPath: final.path) else {
            throw CaptureError("A recovered copy already exists in Captures.")
        }
        let file = try FileHandle(forUpdating: partial)
        defer { try? file.close() }
        var summary = try PCAP.inspect(file, recorderFormatOnly: true)
        guard summary.packetCount > 0 else { throw CaptureError("There are no complete packets to recover.") }
        try Task.checkCancellation()
        if summary.hasIncompleteTail { try file.truncate(atOffset: summary.validLength) }
        try checkpoint(file)
        try file.close()
        try FileManager.default.moveItem(at: partial, to: final)
        try syncDirectory(final.deletingLastPathComponent())
        summary.fileLength = summary.validLength
        return (final, summary)
    }
}

struct CaptureError: LocalizedError {
    let errorDescription: String?

    init(_ message: String) { errorDescription = message }

    static func system(_ operation: String) -> CaptureError {
        CaptureError("\(operation): \(String(cString: strerror(errno)))")
    }
}
