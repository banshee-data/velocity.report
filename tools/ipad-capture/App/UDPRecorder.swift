import Darwin
import Dispatch
import Foundation

struct CaptureStats {
    var received = 0
    var written = 0
    var ignored = 0
    var bytes = 0
    var packetsPerSecond = 0
    var checkpointed = 0
    var completedParts = 0
    var availableToRecordBytes: UInt64?
    var fileSystemFreeBytes: UInt64?
    var writableBytes: UInt64?
    var timeToStop: TimeInterval?
    var sequence = SequenceStats()
    var timing = ReceiptTiming()
    var bufferedBytes = 0
    var peakBufferedBytes = 0
    var bufferCapacityBytes = 4 * 1024 * 1024
    var monitor = PacketMonitor()
    var discovery = CaptureDiscovery()
    var boundPorts: [UInt16] = []
    var unavailablePorts: [UInt16] = []
    var recordingStartedAt: Date?
    var health = CaptureHealth()

    mutating func updateStorage(_ capacity: CaptureCapacity?, bytesWrittenSinceQuery: UInt64 = 0) {
        availableToRecordBytes = capacity.map { $0.recordingBytes - min($0.recordingBytes, bytesWrittenSinceQuery) }
        fileSystemFreeBytes = capacity?.fileSystemBytes
        writableBytes = availableToRecordBytes.map(CaptureStorage.usableBytes)
    }
}

enum CaptureUpdate {
    case preview(CaptureStats)
    case listening(CaptureStats)
    case statistics(CaptureStats)
    case finished(CaptureStats, URL?, String?)
}

/// The socket queue owns admission, counters and timing. Only the file queue
/// touches CaptureWriter's file handles. Neither queue waits for the other.
final class UDPRecorder {
    // Bound both the PCAP bytes and the per-batch dispatch overhead for tiny UDP payloads.
    private static let maximumBatches = 4096
    private static let splitIntervalNanoseconds: UInt64 = 5 * 60 * 1_000_000_000
    private static let storageStop = "Capture stopped at the storage reserve."
    private static let batchLimit = 256 * 1024
    private let queue = DispatchQueue(label: "report.velocity.udp-capture", qos: .userInitiated)
    private let files = DispatchQueue(label: "report.velocity.capture-files", qos: .userInitiated)
    private let write: (FileHandle, Data) throws -> Void
    private let storageQueue = DispatchQueue(label: "report.velocity.capture-capacity", qos: .utility)
    private let socketClosures = DispatchGroup()
    private let trafficReport: ((PacketMonitor) -> Void)?
    private let sealedPartReport: ((SealedCapturePart) -> Void)?
    private let report: (CaptureUpdate) -> Void
    private let capacity: (URL) throws -> CaptureCapacity
    private let uptime: () -> UInt64
    private let wallTime: () -> Date
    private let timeZone: TimeZone
    private var readers: [DispatchSourceRead] = []
    private var singleListeningPort: UInt16?
    private var timer: DispatchSourceTimer?
    private var trafficTimer: DispatchSourceTimer?
    private var writer: CaptureWriter?
    private var runStartedAt: UInt64 = 0
    private var splitFiles = true
    private var openedAt: UInt64?
    private var outstandingBatches = 0
    private var checkpointPending = false
    private var stats = CaptureStats()
    private var lastSample = DispatchTime.now().uptimeNanoseconds
    private var lastCount = 0
    private var lastBytes = 0
    private var budget: UInt64 = 0
    private var pendingCapacityCharge: UInt64?
    private var allocatedBytes: UInt64 = 0
    private var filter: CaptureFilter
    private var mode: CapturePayloadMode = .pandar40P
    private var recordingStream: CaptureStream?
    private var buffer = [UInt8](repeating: 0, count: PCAP.maximumUDPPayload)
    private var finished = false

    private var minimumRecordBytes: UInt64 {
        let payloadSize = mode == .pandar40P ? Pandar40P.sequencedLength : 0
        return UInt64(PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + payloadSize)
    }

    init(
        capacity: @escaping (URL) throws -> CaptureCapacity = CaptureStorage.capacity,
        monitor: PacketMonitor = PacketMonitor(),
        discovery: CaptureDiscovery = CaptureDiscovery(),
        uptime: @escaping () -> UInt64 = { DispatchTime.now().uptimeNanoseconds },
        wallTime: @escaping () -> Date = Date.init,
        timeZone: TimeZone = .autoupdatingCurrent,
        bufferCapacityBytes: Int = 4 * 1024 * 1024,
        write: @escaping (FileHandle, Data) throws -> Void = { try $0.write(contentsOf: $1) },
        initialFilter: CaptureFilter = CaptureFilter(),
        trafficReport: ((PacketMonitor) -> Void)? = nil,
        sealedPartReport: ((SealedCapturePart) -> Void)? = nil,
        report: @escaping (CaptureUpdate) -> Void
    ) {
        self.report = report
        self.capacity = capacity
        self.uptime = uptime
        self.wallTime = wallTime
        self.timeZone = timeZone
        filter = initialFilter
        self.trafficReport = trafficReport
        self.sealedPartReport = sealedPartReport
        stats.monitor = monitor
        stats.discovery = discovery
        stats.bufferCapacityBytes = bufferCapacityBytes
        self.write = write
    }

    deinit {
        timer?.cancel()
        trafficTimer?.cancel()
        readers.forEach { $0.cancel() }
    }

    func start(ip: String, port: UInt16, directory: URL, splitFiles: Bool = true) {
        queue.async {
            do {
                guard let ports = CapturePortRange(first: Int(port)) else {
                    throw CaptureError("Enter a UDP port from 1 to 65535.")
                }
                try self.openSockets(ip: ip, ports: ports)
                try self.prepareCapture(directory, splitFiles: splitFiles, filter: CaptureFilter(), mode: .pandar40P)
            } catch { self.finish(failure: error.localizedDescription) }
        }
    }

    func watch(ip: String, port: UInt16) {
        guard let ports = CapturePortRange(first: Int(port)) else {
            queue.async { self.finish(failure: "Enter a UDP port from 1 to 65535.") }
            return
        }
        watch(ip: ip, ports: ports)
    }

    func watch(ip: String, ports: CapturePortRange) {
        queue.async {
            do {
                try self.openSockets(ip: ip, ports: ports)
                self.report(.preview(self.stats))
            } catch { self.finish(failure: error.localizedDescription) }
        }
    }

    func setPreviewFilter(_ filter: CaptureFilter) {
        queue.async {
            guard !self.finished, self.writer == nil else { return }
            self.applyFilter(filter)
            if !self.readers.isEmpty { self.report(.preview(self.stats)) }
        }
    }

    private func applyFilter(_ selection: CaptureFilter) {
        let next = CaptureFilter(port: selection.port ?? singleListeningPort, source: selection.source)
        guard filter != next else { return }
        filter = next
        stats.monitor = PacketMonitor()
        if !readers.isEmpty { stats.monitor.resume(at: Date()) }
    }

    func startRecording(
        in directory: URL, splitFiles: Bool = true, filter: CaptureFilter = CaptureFilter(),
        mode: CapturePayloadMode = .pandar40P
    ) {
        queue.async {
            guard !self.finished, !self.readers.isEmpty, self.writer == nil else { return }
            do { try self.prepareCapture(directory, splitFiles: splitFiles, filter: filter, mode: mode) }
            catch { self.finish(failure: error.localizedDescription) }
        }
    }

    func stop(interrupted: Bool = false) {
        queue.async {
            self.finish(note: interrupted ? CaptureActivity.background.notice : nil)
        }
    }

    private func openSockets(ip: String, ports: CapturePortRange) throws {
        guard !finished, readers.isEmpty else { throw CaptureError("The UDP listener is already in use.") }
        guard let destination = CaptureAddress.numericIPv4(ip), destination != 0 else {
            throw CaptureError("Enter this device’s IPv4 address.")
        }
        var firstError: Error?
        // Ordinary unicast sockets see datagrams delivered to this local address and bound port only.
        for port in ports.ports {
            do {
                try openSocket(ip: ip, destination: destination, port: port)
                stats.boundPorts.append(port)
            } catch {
                if firstError == nil { firstError = error }
                stats.unavailablePorts.append(port)
            }
        }
        guard !readers.isEmpty else { throw firstError ?? CaptureError("No UDP ports could be opened.") }
        singleListeningPort = ports.ports.count == 1 ? ports.ports.lowerBound : nil
        // An unfiltered single-port preview already represents that port.
        if filter.port == nil { filter.port = singleListeningPort }
        let now = Date()
        stats.monitor.resume(at: now)
        stats.discovery.expire(at: now)
        let ticker = DispatchSource.makeTimerSource(queue: queue)
        ticker.schedule(deadline: .now() + .seconds(1), repeating: .seconds(1))
        ticker.setEventHandler { [weak self] in self?.sample() }
        timer = ticker
        ticker.resume()
        startTrafficUpdates()
    }

    private func startTrafficUpdates() {
        guard let trafficReport else { return }
        let interval = DispatchTimeInterval.milliseconds(100)
        let ticker = DispatchSource.makeTimerSource(queue: queue)
        ticker.schedule(deadline: .now() + interval, repeating: interval, leeway: .milliseconds(10))
        ticker.setEventHandler { [weak self] in
            guard let self, !self.finished else { return }
            self.stats.monitor.advance(to: Date())
            trafficReport(self.stats.monitor)
        }
        trafficTimer = ticker
        ticker.resume()
    }

    private func openSocket(ip: String, destination: UInt32, port: UInt16) throws {
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = port.bigEndian
        address.sin_addr.s_addr = destination.bigEndian

        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        guard fd >= 0 else { throw CaptureError.system("Open UDP socket") }
        var handedOff = false
        defer { if !handedOff { _ = Darwin.close(fd) } }
        guard fcntl(fd, F_SETFL, O_NONBLOCK) != -1 else {
            throw CaptureError.system("Set nonblocking mode")
        }

        PacketReceipt.enableTimestamps(fd: fd)
        // Darwin may cap SO_RCVBUF. Try progressively smaller grants; disk stalls
        // can still overflow the kernel buffer, so the mirrored comparison is required.
        for capacity: Int32 in [1024 * 1024, 512 * 1024, 256 * 1024] {
            var bytes = capacity
            if setsockopt(fd, SOL_SOCKET, SO_RCVBUF, &bytes, socklen_t(MemoryLayout<Int32>.size)) == 0 {
                break
            }
        }
        let bound = withUnsafePointer(to: &address) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        guard bound == 0 else { throw CaptureError.system("Bind \(ip):\(port)") }

        let source = DispatchSource.makeReadSource(fileDescriptor: fd, queue: queue)
        socketClosures.enter()
        source.setCancelHandler { [socketClosures] in
            _ = Darwin.close(fd)
            socketClosures.leave()
        }
        source.setEventHandler { [weak self] in self?.receive(fd: fd, destination: destination, port: port) }
        readers.append(source)
        handedOff = true
        source.resume()
    }

    private func prepareCapture(_ documents: URL, splitFiles: Bool, filter: CaptureFilter, mode: CapturePayloadMode) throws {
        guard let port = filter.port ?? singleListeningPort, stats.boundPorts.contains(port) else {
            throw CaptureError("Choose an available destination UDP port before recording.")
        }
        self.mode = mode
        applyFilter(CaptureFilter(port: port, source: filter.source))
        let run = CaptureRunName(startedAt: wallTime(), mode: mode)
        let directory = CaptureStorage.dayDirectory(for: run.startedAt, in: documents, timeZone: timeZone)
        let writer = CaptureWriter(
            run: run, directory: directory, mode: mode, sealedPartReport: sealedPartReport, write: write
        )
        self.writer = writer
        self.splitFiles = splitFiles
        let required = UInt64(PCAP.header.count) + minimumRecordBytes
        // Remain in preview until the initial header has been made durable.
        files.async {
            var reading: CaptureCapacity?
            let progress = writer.perform { file in
                try FileManager.default.createDirectory(at: documents, withIntermediateDirectories: true)
                let space = try self.capacity(documents)
                reading = space
                guard CaptureStorage.usableBytes(space.recordingBytes) >= required else {
                    throw CaptureError("Free more device storage before starting a capture.")
                }
                try CaptureStorage.prepare(directory)
                try file.openPart()
            }
            self.queue.async { [reading] in
                guard !self.finished else { return }
                self.stats.updateStorage(reading)
                self.apply(progress)
                guard !self.finished else { return }
                self.budget = self.stats.writableBytes ?? 0
                self.reserve(PCAP.header.count)
                self.runStartedAt = self.uptime()
                self.openedAt = self.runStartedAt
                self.stats.recordingStartedAt = self.wallTime()
                self.lastBytes = self.stats.bytes
                self.lastSample = DispatchTime.now().uptimeNanoseconds
                self.report(.listening(self.stats))
            }
        }
    }

    private func reachedBoundary(at now: UInt64) -> Bool {
        guard splitFiles, let openedAt else { return false }
        return now - openedAt >= Self.splitIntervalNanoseconds
    }

    private func receive(fd: Int32, destination: UInt32, port: UInt16) {
        guard !finished else { return }
        var batch = Data()
        var pending = 0
        for _ in 0..<128 {
            let receipt = PacketReceipt.receive(fd: fd, buffer: &buffer)
            let size = receipt.size
            if size < 0 {
                if receipt.error == EINTR { continue }
                if receipt.error != EAGAIN && receipt.error != EWOULDBLOCK {
                    let error = CaptureError("Receive UDP: \(String(cString: strerror(receipt.error)))")
                    submit(batch, count: pending)
                    finish(failure: error.localizedDescription)
                    return
                }
                break
            }
            let timestamp = receipt.dequeued
            let stream = CaptureStream(source: UInt32(bigEndian: receipt.sender.sin_addr.s_addr), port: port)
            stats.discovery.observe(stream, at: timestamp)
            let selected = filter.matches(stream) && (recordingStream == nil || recordingStream == stream)
            let recording = stats.recordingStartedAt != nil
            if selected { stats.monitor.observe(bytes: size, at: timestamp, recording: recording) }
            guard recording, let writer else { continue }
            guard selected, mode == .udp || Pandar40P.isPointPacket(buffer, count: size)
            else {
                stats.ignored += 1
                continue
            }
            let now = uptime()
            let recordLength = PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + size
            let split = reachedBoundary(at: now)
            if split || batch.count + recordLength > Self.batchLimit {
                submit(batch, count: pending)
                batch = Data()
                pending = 0
            }
            if split { seal(writer) }

            // Reserve the header and whole record before admission. Backlog
            // includes the batch being assembled and the write in progress.
            let needed = recordLength + (openedAt == nil ? PCAP.header.count : 0)
            guard budget >= UInt64(needed) else {
                submit(batch, count: pending)
                finish(note: Self.storageStop)
                return
            }
            guard stats.bufferedBytes + recordLength <= stats.bufferCapacityBytes,
                outstandingBatches < Self.maximumBatches
            else {
                submit(batch, count: pending)
                finish(note: "Capture stopped because the write buffer filled.")
                return
            }
            if openedAt == nil { openedAt = now }
            reserve(needed)
            stats.bufferedBytes += recordLength
            stats.peakBufferedBytes = max(stats.peakBufferedBytes, stats.bufferedBytes)
            recordingStream = stream
            stats.received += 1
            stats.timing.observe(receipt)
            stats.health.observe(at: timestamp)
            if mode == .pandar40P { stats.sequence.observe(Pandar40P.sequence(buffer, count: size)) }
            PCAP.append(
                to: &batch, payload: buffer[..<size],
                seconds: receipt.seconds, micros: receipt.micros,
                source: stream.source, destination: destination,
                sourcePort: UInt16(bigEndian: receipt.sender.sin_port), destinationPort: port
            )
            pending += 1
        }
        submit(batch, count: pending)
        if stats.recordingStartedAt != nil && budget < minimumRecordBytes { finish(note: Self.storageStop) }
    }

    private func submit(_ batch: Data, count: Int) {
        guard let writer, count > 0 else { return }
        outstandingBatches += 1
        let bytes = batch.count
        files.async {
            let progress = writer.perform { try $0.append(batch, count: count) }
            self.queue.async {
                self.outstandingBatches -= 1
                self.stats.bufferedBytes -= bytes
                self.apply(progress)
            }
        }
    }

    private func seal(_ writer: CaptureWriter) {
        openedAt = nil
        files.async {
            let progress = writer.perform { try $0.closePart() }
            self.queue.async { self.apply(progress) }
        }
    }

    private func apply(_ progress: CaptureWriter.Progress) {
        // The first part can expire empty. Closing it returns its header.
        if progress.bytes < stats.bytes, stats.recordingStartedAt != nil {
            let refund = UInt64(stats.bytes - progress.bytes)
            allocatedBytes -= refund
            budget += refund
            stats.availableToRecordBytes = stats.availableToRecordBytes.map { $0 + refund }
            stats.writableBytes = budget
        }
        stats.bytes = progress.bytes
        stats.written = progress.written
        stats.checkpointed = progress.checkpointed
        stats.completedParts = progress.completedParts
        if let problem = progress.failure { finish(failure: problem) }
    }

    private func reserve(_ bytes: Int) {
        budget -= UInt64(bytes)
        allocatedBytes += UInt64(bytes)
        pendingCapacityCharge? += UInt64(bytes)
        stats.availableToRecordBytes = stats.availableToRecordBytes.map { $0 - min($0, UInt64(bytes)) }
        stats.writableBytes = budget
    }

    private func sample() {
        guard !finished else { return }
        let wallTime = Date()
        stats.monitor.advance(to: wallTime)
        stats.discovery.expire(at: wallTime)
        guard let writer, stats.recordingStartedAt != nil else {
            if writer == nil { report(.preview(stats)) }
            return
        }
        if reachedBoundary(at: uptime()) { seal(writer) }
        refreshCapacity(in: writer.directory)
        let now = DispatchTime.now().uptimeNanoseconds
        let seconds = Double(now - lastSample) / 1_000_000_000
        let bytesPerSecond = Double(max(0, stats.bytes - lastBytes)) / seconds
        stats.packetsPerSecond = Int((Double(stats.received - lastCount) / seconds).rounded())
        stats.writableBytes = budget
        stats.timeToStop = bytesPerSecond > 0 ? Double(budget) / bytesPerSecond : nil
        lastSample = now
        lastCount = stats.received
        lastBytes = stats.bytes
        if budget < minimumRecordBytes {
            finish(note: Self.storageStop)
            return
        }
        // A stalled writer must not accumulate an unbounded timer backlog.
        if checkpointPending {
            report(.statistics(stats))
            return
        }
        checkpointPending = true
        files.async {
            let progress = writer.perform { try $0.checkpoint() }
            self.queue.async {
                self.checkpointPending = false
                self.apply(progress)
                if !self.finished { self.report(.statistics(self.stats)) }
            }
        }
    }

    private func refreshCapacity(in directory: URL) {
        guard pendingCapacityCharge == nil else { return }
        // Debit outstanding reservations and anything admitted during the
        // query. A concurrent header refund must not cancel a later charge.
        pendingCapacityCharge = allocatedBytes - UInt64(stats.bytes)
        // The system capacity query can block. Keep it off the socket queue.
        storageQueue.async { [weak self, capacity] in
            let result = Result { try capacity(directory) }
            self?.queue.async { [weak self] in
                guard let self, !self.finished, let reserved = self.pendingCapacityCharge else { return }
                self.pendingCapacityCharge = nil
                switch result {
                case .success(let reading):
                    self.stats.updateStorage(reading, bytesWrittenSinceQuery: reserved)
                    self.budget = self.stats.writableBytes ?? 0
                    if self.budget < self.minimumRecordBytes { self.finish(note: Self.storageStop) }
                case .failure(let error):
                    self.finish(failure: error.localizedDescription)
                }
            }
        }
    }

    private func finish(note: String? = nil, failure: String? = nil) {
        guard !finished else { return }
        finished = true
        timer?.cancel()
        timer = nil
        trafficTimer?.cancel()
        trafficTimer = nil
        stats.monitor.pause(at: Date())
        readers.forEach { $0.cancel() }
        readers.removeAll()
        guard let writer else {
            publishFinish(output: nil, message: failure ?? note)
            return
        }
        // Commit the duration at stop, before draining the FIFO. The final
        // callback follows all progress updates, even after a write failure.
        let elapsed = stats.recordingStartedAt == nil ? 0 : Double(uptime() - runStartedAt) / 1_000_000_000
        files.async {
            let (progress, output) = writer.finish(elapsed: elapsed, failure: failure)
            self.queue.async {
                self.apply(progress)
                self.publishFinish(output: output, message: progress.failure ?? note)
            }
        }
    }

    private func publishFinish(output: URL?, message: String?) {
        stats.packetsPerSecond = 0
        stats.timeToStop = nil
        let result = CaptureUpdate.finished(stats, output, message)
        socketClosures.notify(queue: queue) { [report] in report(result) }
    }
}

/// Mutable only on the FIFO file queue. Its progress goes back to the socket
/// queue by value. A failed write permanently fences off all subsequent batches.
private final class CaptureWriter {
    struct Progress {
        var written = 0
        var bytes = 0
        var checkpointed = 0
        var completedParts = 0
        var failure: String?
    }

    private struct OpenPart {
        let handle: FileHandle
        let url: URL
        let writtenBefore: Int
        let bytesBefore: Int
    }

    let run: CaptureRunName
    let directory: URL
    private let mode: CapturePayloadMode
    private let sealedPartReport: ((SealedCapturePart) -> Void)?
    private let write: (FileHandle, Data) throws -> Void
    private var part: OpenPart?
    private var unfinishedFile: URL?
    private var latestSaved: URL?
    private(set) var progress = Progress()

    init(
        run: CaptureRunName, directory: URL, mode: CapturePayloadMode,
        sealedPartReport: ((SealedCapturePart) -> Void)?,
        write: @escaping (FileHandle, Data) throws -> Void
    ) {
        self.run = run
        self.directory = directory
        self.mode = mode
        self.sealedPartReport = sealedPartReport
        self.write = write
    }

    func perform(_ operation: (CaptureWriter) throws -> Void) -> Progress {
        if progress.failure == nil {
            do { try operation(self) }
            catch { progress.failure = error.localizedDescription }
        }
        return progress
    }

    func openPart() throws {
        let temp = run.part(progress.completedParts + 1, in: directory)
        let header = mode == .pandar40P ? PCAP.header : PCAP.udpHeader
        let bytesBefore = progress.bytes
        try header.write(to: temp, options: .withoutOverwriting)
        unfinishedFile = temp
        progress.bytes += header.count
        let handle = try FileHandle(forWritingTo: temp)
        part = OpenPart(handle: handle, url: temp, writtenBefore: progress.written, bytesBefore: bytesBefore)
        try handle.seekToEnd()
        try CaptureStorage.checkpoint(handle)
        try CaptureStorage.syncDirectory(directory)
    }

    func append(_ batch: Data, count: Int) throws {
        if part == nil { try openPart() }
        guard let part else { throw CaptureError("No open capture file.") }
        do { try write(part.handle, batch) }
        catch { throw CaptureError("Write failed: \(error.localizedDescription)") }
        progress.bytes += batch.count
        progress.written += count
    }

    func checkpoint() throws {
        if let part, progress.written != progress.checkpointed {
            try CaptureStorage.checkpoint(part.handle)
            progress.checkpointed = progress.written
        }
    }

    func closePart(preservingPartial: Bool = false) throws {
        guard let part else { return }
        self.part = nil
        do { try CaptureStorage.checkpoint(part.handle) }
        catch {
            try? part.handle.close()
            throw error
        }
        progress.checkpointed = progress.written
        try part.handle.close()
        if preservingPartial { return }
        let packetCount = progress.written - part.writtenBefore
        let sealed: SealedCapturePart?
        if packetCount > 0 {
            let saved = part.url.deletingPathExtension().appendingPathExtension("pcap")
            try FileManager.default.moveItem(at: part.url, to: saved)
            latestSaved = saved
            progress.completedParts += 1
            sealed = SealedCapturePart(url: saved, byteCount: UInt64(progress.bytes - part.bytesBefore), packetCount: packetCount)
        } else {
            try FileManager.default.removeItem(at: part.url)
            progress.bytes -= PCAP.header.count
            sealed = nil
        }
        unfinishedFile = nil
        try CaptureStorage.syncDirectory(directory)
        if let sealed { sealedPartReport?(sealed) }
    }

    func finish(elapsed: TimeInterval, failure: String?) -> (Progress, URL?) {
        progress.failure = progress.failure ?? failure
        do { try closePart(preservingPartial: progress.failure != nil) }
        catch { progress.failure = progress.failure ?? "Could not finalise file: \(error.localizedDescription)" }
        let output = unfinishedFile ?? latestSaved
        if output != nil {
            let parts = progress.completedParts + (unfinishedFile == nil ? 0 : 1)
            do { try run.saveSummary(elapsed: elapsed, parts: parts, in: directory) }
            catch { progress.failure = progress.failure ?? "Could not save the run duration. The PCAP files are in Captures." }
        } else {
            if progress.failure == nil {
                progress.failure = mode == .pandar40P ? "No Hesai point packets received." : "No matching UDP datagrams received."
            }
            try? CaptureStorage.removeEmptyDay(directory)
        }
        return (progress, output)
    }
}
