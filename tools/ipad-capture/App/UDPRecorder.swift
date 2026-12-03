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
    var monitor = PacketMonitor()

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

/// One foreground run. All socket, file and counter access happens on one serial queue.
final class UDPRecorder {
    private struct OpenPart {
        let handle: FileHandle
        let url: URL
        let openedAt: UInt64
        let writtenBefore: Int
    }

    private static let splitIntervalNanoseconds: UInt64 = 5 * 60 * 1_000_000_000
    private static let storageStop = "Capture stopped at the storage reserve."
    private static let maximumRecordBytes = UInt64(PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + Pandar40P.sequencedLength)
    private let queue = DispatchQueue(label: "report.velocity.udp-capture", qos: .userInitiated)
    private let storageQueue = DispatchQueue(label: "report.velocity.capture-capacity", qos: .utility)
    private let report: (CaptureUpdate) -> Void
    private let capacity: (URL) throws -> CaptureCapacity
    private let uptime: () -> UInt64
    private var reader: DispatchSourceRead?
    private var socketFD: Int32?
    private var timer: DispatchSourceTimer?
    private var directory: URL?
    private var run: CaptureRunName?
    private var runStartedAt: UInt64 = 0
    private var splitFiles = true
    private var part: OpenPart?
    private var unfinishedFile: URL?
    private var latestSaved: URL?
    private var stats = CaptureStats()
    private var lastSample = DispatchTime.now().uptimeNanoseconds
    private var lastCount = 0
    private var lastBytes = 0
    private var budget: UInt64 = 0
    private var storageQueryPending = false
    private var allocatedBytes: UInt64 = 0
    private var sensor: UInt32?
    private var buffer = [UInt8](repeating: 0, count: 65_507) // Maximum IPv4 UDP payload.
    private var batch = Data()
    private var finished = false

    init(
        capacity: @escaping (URL) throws -> CaptureCapacity = CaptureStorage.capacity,
        monitor: PacketMonitor = PacketMonitor(),
        uptime: @escaping () -> UInt64 = { DispatchTime.now().uptimeNanoseconds },
        report: @escaping (CaptureUpdate) -> Void
    ) {
        self.report = report
        self.capacity = capacity
        self.uptime = uptime
        stats.monitor = monitor
        batch.reserveCapacity(128 * Int(Self.maximumRecordBytes))
    }

    func start(ip: String, port: UInt16, directory: URL, splitFiles: Bool = true) {
        queue.async {
            do {
                try self.openSocket(ip: ip, port: port)
                try self.prepareCapture(directory, splitFiles: splitFiles)
            } catch { self.finish(failure: error.localizedDescription) }
        }
    }

    func watch(ip: String, port: UInt16) {
        queue.async {
            do {
                try self.openSocket(ip: ip, port: port)
                self.report(.preview(self.stats))
            } catch { self.finish(failure: error.localizedDescription) }
        }
    }

    func startRecording(in directory: URL, splitFiles: Bool = true) {
        queue.async {
            guard !self.finished, self.socketFD != nil, self.run == nil else { return }
            do { try self.prepareCapture(directory, splitFiles: splitFiles) }
            catch { self.finish(failure: error.localizedDescription) }
        }
    }

    func stop(interrupted: Bool = false) {
        queue.async {
            self.finish(note: interrupted ? CaptureActivity.background.notice : nil)
        }
    }

    private func openSocket(ip: String, port: UInt16) throws {
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = port.bigEndian
        guard inet_pton(AF_INET, ip, &address.sin_addr) == 1,
            address.sin_addr.s_addr != 0
        else { throw CaptureError("Enter this device’s wired IPv4 address.") }

        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        guard fd >= 0 else { throw CaptureError.system("Open UDP socket") }
        var handedOff = false
        defer { if !handedOff { _ = Darwin.close(fd) } }
        guard fcntl(fd, F_SETFL, O_NONBLOCK) != -1 else {
            throw CaptureError.system("Set nonblocking mode")
        }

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

        let ipValue = UInt32(bigEndian: address.sin_addr.s_addr)
        let source = DispatchSource.makeReadSource(fileDescriptor: fd, queue: queue)
        source.setEventHandler { [weak self] in self?.receive(fd: fd, destination: ipValue, port: port) }
        reader = source
        socketFD = fd
        handedOff = true
        source.resume()

        stats.monitor.advance(to: Date())
        let ticker = DispatchSource.makeTimerSource(queue: queue)
        ticker.schedule(deadline: .now() + .seconds(1), repeating: .seconds(1))
        ticker.setEventHandler { [weak self] in self?.sample() }
        timer = ticker
        ticker.resume()
    }

    private func prepareCapture(_ directory: URL, splitFiles: Bool) throws {
        try CaptureStorage.prepare(directory)
        stats.updateStorage(try capacity(directory))
        budget = stats.writableBytes ?? 0
        guard budget >= UInt64(PCAP.header.count) + Self.maximumRecordBytes else {
            throw CaptureError("Free more device storage before starting a capture.")
        }
        let now = uptime()
        let run = CaptureRunName(startedAt: Date())
        self.run = run
        self.runStartedAt = now
        self.directory = directory
        self.splitFiles = splitFiles
        try openPart(run.part(1, in: directory), at: now)
        lastBytes = stats.bytes
        lastSample = DispatchTime.now().uptimeNanoseconds
        report(.listening(stats))
    }

    private func openPart(_ temp: URL, at now: UInt64) throws {
        try PCAP.header.write(to: temp, options: .withoutOverwriting)
        unfinishedFile = temp
        accountForWrite(PCAP.header.count)
        let handle = try FileHandle(forWritingTo: temp)
        part = OpenPart(handle: handle, url: temp, openedAt: now, writtenBefore: stats.written)
        try handle.seekToEnd()
        try CaptureStorage.checkpoint(handle)
        try CaptureStorage.syncDirectory(temp.deletingLastPathComponent())
    }

    private func reachedBoundary(at now: UInt64) -> Bool {
        guard splitFiles, let part else { return false }
        return now - part.openedAt >= Self.splitIntervalNanoseconds
    }

    private func closePart(preservingPartial: Bool = false) throws {
        guard let part else { return }
        self.part = nil
        do { try CaptureStorage.checkpoint(part.handle) }
        catch {
            try? part.handle.close()
            throw error
        }
        stats.checkpointed = stats.written
        try part.handle.close()
        if preservingPartial { return }
        if stats.written > part.writtenBefore {
            let saved = part.url.deletingPathExtension().appendingPathExtension("pcap")
            try FileManager.default.moveItem(at: part.url, to: saved)
            latestSaved = saved
            stats.completedParts += 1
        } else {
            try FileManager.default.removeItem(at: part.url)
            stats.bytes -= PCAP.header.count
            budget += UInt64(PCAP.header.count)
            stats.availableToRecordBytes = stats.availableToRecordBytes.map { $0 + UInt64(PCAP.header.count) }
            stats.writableBytes = budget
        }
        unfinishedFile = nil
        try CaptureStorage.syncDirectory(part.url.deletingLastPathComponent())
    }

    private func receive(fd: Int32, destination: UInt32, port: UInt16) {
        guard !finished else { return }
        var pending = 0
        do {
            for _ in 0..<128 {
                var sender = sockaddr_in()
                var length = socklen_t(MemoryLayout<sockaddr_in>.size)
                let size = withUnsafeMutablePointer(to: &sender) { senderPointer in
                    senderPointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { socketAddress in
                        buffer.withUnsafeMutableBytes {
                            recvfrom(fd, $0.baseAddress, $0.count, 0, socketAddress, &length)
                        }
                    }
                }
                if size < 0 {
                    if errno == EINTR { continue }
                    if errno != EAGAIN && errno != EWOULDBLOCK {
                        let error = CaptureError.system("Receive UDP")
                        try writeBatch(&pending)
                        throw error
                    }
                    break
                }
                var arrival = timeval()
                gettimeofday(&arrival, nil)
                let timestamp = Date(timeIntervalSince1970: Double(arrival.tv_sec) + Double(arrival.tv_usec) / 1_000_000)
                stats.monitor.observe(bytes: size, at: timestamp, recording: run != nil)
                guard let run, let directory else { continue }
                guard Pandar40P.isPointPacket(buffer, count: size),
                    sensor == nil || sensor == sender.sin_addr.s_addr
                else {
                    stats.ignored += 1
                    continue
                }
                let now = uptime()
                if reachedBoundary(at: now) {
                    try writeBatch(&pending)
                    try closePart()
                }
                if part == nil {
                    guard budget >= UInt64(PCAP.header.count) + Self.maximumRecordBytes else {
                        finish(note: Self.storageStop)
                        return
                    }
                    try openPart(run.part(stats.completedParts + 1, in: directory), at: now)
                }
                guard budget >= UInt64(batch.count) + Self.maximumRecordBytes else {
                    try writeBatch(&pending)
                    finish(note: Self.storageStop)
                    return
                }
                sensor = sender.sin_addr.s_addr
                stats.received += 1
                stats.sequence.observe(Pandar40P.sequence(buffer, count: size))
                PCAP.append(
                    to: &batch, payload: buffer[..<size],
                    seconds: UInt32(clamping: arrival.tv_sec), micros: UInt32(clamping: arrival.tv_usec),
                    source: UInt32(bigEndian: sender.sin_addr.s_addr), destination: destination,
                    sourcePort: UInt16(bigEndian: sender.sin_port), destinationPort: port
                )
                pending += 1
            }
            try writeBatch(&pending)
            if run != nil && budget < Self.maximumRecordBytes {
                finish(note: Self.storageStop)
            }
        } catch {
            finish(failure: error.localizedDescription)
        }
    }

    private func writeBatch(_ pending: inout Int) throws {
        guard let part, pending > 0 else { return }
        do { try part.handle.write(contentsOf: batch) }
        catch { throw CaptureError("Write failed: \(error.localizedDescription)") }
        accountForWrite(batch.count)
        stats.written += pending
        pending = 0
        batch.removeAll(keepingCapacity: true)
    }

    private func accountForWrite(_ bytes: Int) {
        budget -= UInt64(bytes)
        allocatedBytes += UInt64(bytes)
        stats.availableToRecordBytes = stats.availableToRecordBytes.map { $0 - min($0, UInt64(bytes)) }
        stats.bytes += bytes
        stats.writableBytes = budget
    }

    private func sample() {
        guard !finished else { return }
        stats.monitor.advance(to: Date())
        guard run != nil, let directory else {
            report(.preview(stats))
            return
        }
        do {
            if reachedBoundary(at: uptime()) { try closePart() }
            if let part, stats.written != stats.checkpointed {
                try CaptureStorage.checkpoint(part.handle)
                stats.checkpointed = stats.written
            }
        } catch {
            finish(failure: error.localizedDescription)
            return
        }
        refreshCapacity(in: directory)
        let now = DispatchTime.now().uptimeNanoseconds
        let seconds = Double(now - lastSample) / 1_000_000_000
        let bytesPerSecond = Double(max(0, stats.bytes - lastBytes)) / seconds
        stats.packetsPerSecond = Int((Double(stats.received - lastCount) / seconds).rounded())
        stats.writableBytes = budget
        stats.timeToStop = bytesPerSecond > 0 ? Double(budget) / bytesPerSecond : nil
        lastSample = now
        lastCount = stats.received
        lastBytes = stats.bytes
        if budget < Self.maximumRecordBytes {
            finish(note: Self.storageStop)
            return
        }
        report(.statistics(stats))
    }

    private func refreshCapacity(in directory: URL) {
        guard !storageQueryPending else { return }
        storageQueryPending = true
        let allocatedBeforeQuery = allocatedBytes
        // The system capacity query can block. Keep it off the socket queue.
        storageQueue.async { [weak self, capacity] in
            let result = Result { try capacity(directory) }
            self?.queue.async { [weak self] in
                guard let self, !self.finished else { return }
                self.storageQueryPending = false
                switch result {
                case .success(let reading):
                    // Charge subsequent writes even if the reading already includes some of them.
                    self.stats.updateStorage(reading, bytesWrittenSinceQuery: self.allocatedBytes - allocatedBeforeQuery)
                    self.budget = self.stats.writableBytes ?? 0
                    if self.budget < Self.maximumRecordBytes { self.finish(note: Self.storageStop) }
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
        stats.monitor.advance(to: Date())

        let stoppedAt = uptime()
        var problem = failure
        do { try closePart(preservingPartial: failure != nil) }
        catch { problem = problem ?? "Could not finalise file: \(error.localizedDescription)" }
        let output = unfinishedFile ?? latestSaved
        if let run, let directory, output != nil {
            let parts = stats.completedParts + (unfinishedFile == nil ? 0 : 1)
            do {
                try run.saveSummary(elapsed: Double(stoppedAt - runStartedAt) / 1_000_000_000, parts: parts, in: directory)
            } catch {
                problem = problem ?? "Could not save the run duration. The PCAP files are in Captures."
            }
        } else if run != nil && problem == nil {
            problem = "No Hesai point packets received."
        }
        stats.packetsPerSecond = 0
        stats.timeToStop = nil
        let result = CaptureUpdate.finished(stats, output, problem ?? note)
        if let reader, let socketFD {
            reader.setCancelHandler { [report] in
                _ = Darwin.close(socketFD)
                report(result)
            }
            reader.cancel()
            self.reader = nil
            self.socketFD = nil
        } else {
            report(result)
        }
    }
}
