import Darwin
import Foundation

struct CaptureCapacity {
    let recordingBytes: UInt64
    let fileSystemBytes: UInt64?

    static func resolve(importantUsageBytes: Int64?, fileSystemBytes: UInt64?) -> Self? {
        // A valid system estimate can be higher or lower than the raw free blocks.
        let important = importantUsageBytes.flatMap { UInt64(exactly: $0) }
        guard let recordingBytes = important ?? fileSystemBytes else { return nil }
        return Self(recordingBytes: recordingBytes, fileSystemBytes: fileSystemBytes)
    }
}

struct SealedCapturePart: Sendable, Hashable, Identifiable {
    let url: URL
    let byteCount: UInt64
    let packetCount: Int
    var id: URL { url }
}

enum CaptureStorage {
    static let reserveBytes: UInt64 = 128 * 1024 * 1024

    static func prepare(_ directory: URL) throws {
        if !FileManager.default.fileExists(atPath: directory.path) {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try syncDirectory(directory.deletingLastPathComponent())
        }
        let location = try directory.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
        guard location.isDirectory == true, location.isSymbolicLink != true else {
            throw CaptureError("The capture location is not a local directory.")
        }
        #if os(iOS)
            var directory = directory
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try directory.setResourceValues(values)
        #endif
    }

    static func dayName(for date: Date, timeZone: TimeZone = .current) -> String {
        date.formatted(Date.ISO8601FormatStyle(timeZone: timeZone).year().month().day().dateSeparator(.dash))
    }

    static func dayDirectory(for start: Date, in documents: URL, timeZone: TimeZone = .current) -> URL {
        documents.appendingPathComponent(dayName(for: start, timeZone: timeZone), isDirectory: true).standardizedFileURL
    }

    private static let legacyFolderName = "Captures"
    private static let dayPattern = #"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"#

    static func migrateLegacy(in documents: URL, timeZone: TimeZone = .current) throws {
        let folders = try libraryFolders(in: documents)
        guard let legacy = folders.first(where: { $0.lastPathComponent == legacyFolderName }) else { return }
        let captures = CaptureLibraryEntry.group(try captureFiles(in: legacy))
        var existingRunFolders: [String: URL] = [:]
        if captures.contains(where: { $0.files.first.flatMap(CapturePartName.init(url:)) != nil }) {
            for folder in folders where folder != legacy {
                for file in try captureFiles(in: folder) {
                    if let run = CapturePartName(url: file)?.run { existingRunFolders[run.id] = folder }
                }
            }
        }
        var firstFailure: Error?
        for capture in captures {
            let run = capture.files.first.flatMap(CapturePartName.init(url:))?.run
            // An interrupted migration can leave earlier parts in a dated folder.
            let destination = run.flatMap { existingRunFolders[$0.id] }
                ?? dayDirectory(for: capture.sortDate, in: documents, timeZone: timeZone)
            do {
                try moveLegacy(capture.files, run: run, from: legacy, to: destination)
            } catch {
                firstFailure = firstFailure ?? error
            }
        }
        if let firstFailure { throw firstFailure }
        try removeEmptyDay(legacy)
    }

    private static func moveLegacy(_ files: [URL], run: CaptureRunName?, from legacy: URL, to destination: URL) throws {
        try prepare(destination)
        let manager = FileManager.default
        let destinations = files.map { destination.appendingPathComponent($0.lastPathComponent) }
        if let conflict = destinations.first(where: { manager.fileExists(atPath: $0.path) }) {
            throw CaptureError("A capture named \(conflict.lastPathComponent) already exists in \(destination.lastPathComponent). The older recording is still in Captures.")
        }
        let summaryCopied = try run?.copySummary(from: legacy, to: destination) ?? false
        for (file, target) in zip(files, destinations) {
            try manager.moveItem(at: file, to: target)
            try syncDirectory(destination)
            try syncDirectory(legacy)
        }
        if summaryCopied {
            try run?.removeSummary(in: legacy)
            try syncDirectory(legacy)
        }
    }

    static func days(in documents: URL, timeZone: TimeZone = .current) throws -> [CaptureLibraryDay] {
        var byDay: [String: [CaptureLibraryEntry]] = [:]
        for folder in try libraryFolders(in: documents) {
            let name = folder.lastPathComponent
            let isDay = name != legacyFolderName
            for capture in CaptureLibraryEntry.group(try captureFiles(in: folder)) {
                let day = isDay ? name : dayName(for: capture.sortDate, timeZone: timeZone)
                byDay[day, default: []].append(capture)
            }
        }
        return byDay.map { name, captures in
            CaptureLibraryDay(id: name, captures: captures.sorted { ($0.sortDate, $0.id) > ($1.sortDate, $1.id) })
        }.sorted { $0.id > $1.id }
    }

    static func deleteDay(_ day: CaptureLibraryDay, in documents: URL, timeZone: TimeZone = .current) throws {
        guard let current = try days(in: documents, timeZone: timeZone).first(where: { $0.id == day.id }),
            Set(current.files) == Set(day.files)
        else { throw CaptureError("The files for this day changed. Review the day before deleting.") }
        let folder = documents.appendingPathComponent(day.id, isDirectory: true).standardizedFileURL
        guard current.files.allSatisfy({ $0.deletingLastPathComponent().path == folder.path }) else {
            throw CaptureError("This day includes older files outside the dated folder. Verify both folders, then delete files individually.")
        }
        try delete(current.files, in: documents)
    }

    static func delete(_ captures: [URL], in documents: URL) throws {
        let captures = captures.map(\.standardizedFileURL)
        let available = Set(try days(in: documents).flatMap(\.files))
        guard captures.allSatisfy(available.contains) else {
            throw CaptureError("A selected capture is no longer in p-Capture.")
        }
        let byFolder = Dictionary(grouping: captures) { $0.deletingLastPathComponent() }
        for (folder, files) in byFolder {
            for file in files { try FileManager.default.removeItem(at: file) }
            let touchedRuns = Set(files.compactMap { CapturePartName(url: $0)?.run.id })
            let remainingRuns = Set(try captureFiles(in: folder).compactMap { CapturePartName(url: $0)?.run.id })
            for id in touchedRuns.subtracting(remainingRuns) {
                try CaptureRunName(id: id)?.removeSummary(in: folder)
            }
            try syncDirectory(folder)
            if folder.lastPathComponent != legacyFolderName {
                try removeEmptyDay(folder)
            }
        }
    }

    static func removeEmptyDay(_ folder: URL) throws {
        // rmdir only removes an empty directory, including when Finder is editing it.
        if rmdir(folder.path) != 0 {
            if [ENOENT, ENOTEMPTY, EEXIST].contains(errno) { return }
            throw CaptureError.system("Remove empty capture folder")
        }
        try syncDirectory(folder.deletingLastPathComponent())
    }

    private static func libraryFolders(in documents: URL) throws -> [URL] {
        try FileManager.default.contentsOfDirectory(
            at: documents, includingPropertiesForKeys: [.isDirectoryKey, .isSymbolicLinkKey], options: .skipsHiddenFiles
        ).filter { folder in
            let name = folder.lastPathComponent
            guard name == legacyFolderName || name.range(of: dayPattern, options: .regularExpression) != nil,
                let values = try? folder.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
            else { return false }
            return values.isDirectory == true && values.isSymbolicLink != true
        }.sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    private static func captureFiles(in folder: URL) throws -> [URL] {
        try FileManager.default.contentsOfDirectory(
            at: folder, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey, .contentModificationDateKey],
            options: .skipsHiddenFiles
        ).filter { file in
            let ext = file.pathExtension.lowercased()
            guard ["pcap", "pcapng"].contains(ext) || (ext == "partial" && CaptureRunName.isRecorderName(file.lastPathComponent)),
                let values = try? file.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
            else { return false }
            return values.isRegularFile == true && values.isSymbolicLink != true
        }.map(\.standardizedFileURL)
    }

    static func capacity(at directory: URL) throws -> CaptureCapacity {
        // Construct a fresh URL so periodic checks do not reuse cached resource values.
        let target = URL(fileURLWithPath: directory.path, isDirectory: true)
        let values = try? target.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
        var space = statfs()
        let freeBlocks = statfs(directory.path, &space) == 0 ? UInt64(space.f_bsize) * UInt64(space.f_bavail) : nil
        let statError = freeBlocks == nil ? CaptureError.system("Check available storage") : nil
        guard let capacity = CaptureCapacity.resolve(
            importantUsageBytes: values?.volumeAvailableCapacityForImportantUsage, fileSystemBytes: freeBlocks
        ) else { throw statError ?? CaptureError("Storage capacity unavailable.") }
        return capacity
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

    static func verify(_ part: SealedCapturePart) throws -> String {
        try Task.checkCancellation()
        guard part.url.isFileURL, part.url.pathExtension == "pcap" else {
            throw CaptureError("Select a completed PCAP part to verify.")
        }
        let fd = open(part.url.path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
        guard fd >= 0 else { throw CaptureError.system("Open completed capture") }
        let file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        defer { try? file.close() }

        var before = stat()
        guard fstat(fd, &before) == 0 else { throw CaptureError.system("Read capture metadata") }
        guard before.st_mode & mode_t(S_IFMT) == mode_t(S_IFREG) else {
            throw CaptureError("The completed capture is not a regular file.")
        }
        let hash = try PCAP.verify(file, byteCount: part.byteCount, packetCount: part.packetCount)
        var after = stat()
        var currentPath = stat()
        guard fstat(fd, &after) == 0, lstat(part.url.path, &currentPath) == 0,
            sameFile(before, after), sameFile(after, currentPath)
        else { throw CaptureError("The completed capture changed during verification.") }
        return hash
    }

    private static func sameFile(_ first: stat, _ second: stat) -> Bool {
        first.st_dev == second.st_dev && first.st_ino == second.st_ino && first.st_size == second.st_size
            && first.st_mtimespec.tv_sec == second.st_mtimespec.tv_sec
            && first.st_mtimespec.tv_nsec == second.st_mtimespec.tv_nsec
            && first.st_ctimespec.tv_sec == second.st_ctimespec.tv_sec
            && first.st_ctimespec.tv_nsec == second.st_ctimespec.tv_nsec
    }

    static func recover(_ partial: URL) throws -> (URL, PCAPSummary) {
        guard CaptureRunName.isRecorderName(partial.lastPathComponent), partial.pathExtension == "partial" else {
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
        if CapturePartName(url: partial) != nil, let lastPacket = summary.lastPacket {
            try FileManager.default.setAttributes([.modificationDate: lastPacket], ofItemAtPath: partial.path)
        }
        try checkpoint(file)
        try file.close()
        try FileManager.default.moveItem(at: partial, to: final)
        try syncDirectory(final.deletingLastPathComponent())
        summary.fileLength = summary.validLength
        return (final, summary)
    }
}

struct CaptureRunName {
    private static let stamp = Date.ISO8601FormatStyle(timeSeparator: .omitted)
    private static let prefixes = ["hesai-", "udp-"]

    let id: String
    let startedAt: Date

    init(startedAt: Date, mode: CapturePayloadMode = .pandar40P) {
        self.startedAt = startedAt
        let prefix = mode == .pandar40P ? "hesai-" : "udp-"
        id = "\(prefix)\(startedAt.formatted(Self.stamp))-\(UUID().uuidString.lowercased())"
    }

    init?(id: String) {
        guard let prefix = Self.prefixes.first(where: { id.hasPrefix($0) }) else { return nil }
        let tail = id.dropFirst(prefix.count)
        let nonce = String(tail.dropFirst(19))
        // Early releases used the first eight hex digits of a UUID for single files.
        let legacyNonce = nonce.range(of: #"^[0-9a-fA-F]{8}$"#, options: .regularExpression) != nil
        guard tail.dropFirst(18).first == "-", legacyNonce || UUID(uuidString: nonce) != nil,
            let startedAt = try? Self.stamp.parse(String(tail.prefix(18)))
        else { return nil }
        self.id = id
        self.startedAt = startedAt
    }

    static func isRecorderName(_ name: String) -> Bool {
        prefixes.contains { name.hasPrefix($0) }
    }

    func part(_ number: Int, in directory: URL) -> URL {
        let index = String(format: "%06d", number)
        return directory.appendingPathComponent("\(id)-part-\(index).partial")
    }

    func saveSummary(elapsed: TimeInterval, parts: Int, in directory: URL) throws {
        try Data("\(elapsed),\(parts)".utf8).write(to: summaryURL(in: directory), options: .atomic)
        try CaptureStorage.syncDirectory(directory)
    }

    func summary(in directory: URL) -> (elapsed: TimeInterval, parts: Int)? {
        guard let file = try? FileHandle(forReadingFrom: summaryURL(in: directory)) else { return nil }
        defer { try? file.close() }
        guard let bytes = try? file.read(upToCount: 64), bytes.count < 64 else { return nil }
        let fields = String(decoding: bytes, as: UTF8.self).split(separator: ",")
        guard fields.count == 2, let seconds = Double(fields[0]), seconds.isFinite, seconds >= 0,
            let parts = Int(fields[1]), parts > 0
        else { return nil }
        return (seconds, parts)
    }

    func copySummary(from source: URL, to destination: URL) throws -> Bool {
        guard let original = summary(in: source) else { return false }
        if FileManager.default.fileExists(atPath: summaryURL(in: destination).path) {
            guard let existing = summary(in: destination),
                existing.elapsed == original.elapsed, existing.parts == original.parts
            else { throw CaptureError("A different run summary already exists for \(id). The older parts are still in Captures.") }
        } else {
            try saveSummary(elapsed: original.elapsed, parts: original.parts, in: destination)
        }
        return true
    }

    func removeSummary(in directory: URL) throws {
        let url = summaryURL(in: directory)
        if FileManager.default.fileExists(atPath: url.path) {
            try FileManager.default.removeItem(at: url)
        }
    }

    private func summaryURL(in directory: URL) -> URL {
        directory.appendingPathComponent(".\(id).capture-summary")
    }
}

struct CapturePartName {
    let run: CaptureRunName
    let number: Int

    init?(url: URL) {
        guard ["pcap", "partial"].contains(url.pathExtension) else { return nil }
        var stem = url.deletingPathExtension()
        if stem.pathExtension == "recovered" { stem = stem.deletingPathExtension() }
        let components = stem.lastPathComponent.components(separatedBy: "-part-")
        guard components.count == 2, let run = CaptureRunName(id: components[0]),
            let number = Int(components[1]), number > 0
        else { return nil }
        self.run = run
        self.number = number
    }
}

struct CaptureLibraryDay: Identifiable {
    let id: String
    let captures: [CaptureLibraryEntry]
    var files: [URL] { captures.flatMap(\.files) }
}

struct CaptureLibraryEntry: Identifiable {
    let id: String
    let runStart: Date?
    let files: [URL]
    let duration: TimeInterval?
    let estimatedDuration: Bool
    let missingParts: Bool
    let sortDate: Date

    var isInterrupted: Bool { files.contains { $0.pathExtension == "partial" } }
    var showsParts: Bool { files.count > 1 || missingParts }

    static func group(_ files: [URL]) -> [Self] {
        let names = files.compactMap { url in CapturePartName(url: url).map { (url, $0) } }
        let byRun = Dictionary(grouping: names) { $0.1.run.id }
        let groupedFiles = Set(names.map(\.0))
        var groups = byRun.values.compactMap { files -> Self? in
            let parts = files.sorted { ($0.1.number, $0.0.lastPathComponent) < ($1.1.number, $1.0.lastPathComponent) }
            guard let (firstURL, first) = parts.first,
                let lastPart = parts.last?.1.number
            else { return nil }
            let run = first.run
            let urls = parts.map(\.0)
            let summary = run.summary(in: firstURL.deletingLastPathComponent())
            let duration = summary?.elapsed ?? urls.compactMap(modifiedAt).max().map { max(0, $0.timeIntervalSince(run.startedAt)) }
            let partNumbers = Set(parts.map { $0.1.number })
            return Self(
                id: firstURL.deletingLastPathComponent().appendingPathComponent(run.id).path,
                runStart: run.startedAt, files: urls, duration: duration, estimatedDuration: summary == nil,
                missingParts: partNumbers.count != max(lastPart, summary?.parts ?? 0),
                sortDate: run.startedAt
            )
        }
        for url in files where !groupedFiles.contains(url) {
            var stem = url.deletingPathExtension()
            if stem.pathExtension == "recovered" { stem = stem.deletingPathExtension() }
            let recordedStart = CaptureRunName(id: stem.lastPathComponent)?.startedAt
            groups.append(Self(
                id: url.path, runStart: nil, files: [url], duration: nil, estimatedDuration: false,
                missingParts: false, sortDate: recordedStart ?? modifiedAt(url) ?? .distantPast
            ))
        }
        return groups.sorted { ($0.sortDate, $0.id) > ($1.sortDate, $1.id) }
    }

    private static func modifiedAt(_ url: URL) -> Date? {
        try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
    }
}

extension CaptureError {
    static func system(_ operation: String) -> CaptureError {
        CaptureError("\(operation): \(String(cString: strerror(errno)))")
    }
}
