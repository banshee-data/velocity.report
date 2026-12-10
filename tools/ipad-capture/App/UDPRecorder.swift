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

/// One foreground run. All socket, file and counter access happens on one serial queue.
final class UDPRecorder {
    private struct OpenPart {
        let handle: FileHandle
        let url: URL
        let openedAt: UInt64
        let writtenBefore: Int
        let bytesBefore: Int
    }

    private static let splitIntervalNanoseconds: UInt64 = 5 * 60 * 1_000_000_000
    private static let storageStop = "Capture stopped at the storage reserve."
    private static let batchLimit = 256 * 1024
    private let queue = DispatchQueue(label: "report.velocity.udp-capture", qos: .userInitiated)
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
    private var filter: CaptureFilter
    private var mode: CapturePayloadMode = .pandar40P
    private var recordingStream: CaptureStream?
    private var buffer = [UInt8](repeating: 0, count: PCAP.maximumUDPPayload)
    private var batch = Data()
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
        batch.reserveCapacity(Self.batchLimit)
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
            guard !self.finished, self.run == nil else { return }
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
            guard !self.finished, !self.readers.isEmpty, self.run == nil else { return }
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
        try FileManager.default.createDirectory(at: documents, withIntermediateDirectories: true)
        stats.updateStorage(try capacity(documents))
        budget = stats.writableBytes ?? 0
        guard budget >= UInt64(PCAP.header.count) + minimumRecordBytes else {
            throw CaptureError("Free more device storage before starting a capture.")
        }
        let now = uptime()
        let run = CaptureRunName(startedAt: wallTime(), mode: mode)
        let directory = CaptureStorage.dayDirectory(for: run.startedAt, in: documents, timeZone: timeZone)
        try CaptureStorage.prepare(directory)
        self.run = run
        self.runStartedAt = now
        self.directory = directory
        self.splitFiles = splitFiles
        try openPart(run.part(1, in: directory), at: now)
        stats.recordingStartedAt = run.startedAt
        lastBytes = stats.bytes
        lastSample = DispatchTime.now().uptimeNanoseconds
        report(.listening(stats))
    }

    private func openPart(_ temp: URL, at now: UInt64) throws {
        let header = mode == .pandar40P ? PCAP.header : PCAP.udpHeader
        let bytesBefore = stats.bytes
        try header.write(to: temp, options: .withoutOverwriting)
        unfinishedFile = temp
        accountForWrite(PCAP.header.count)
        let handle = try FileHandle(forWritingTo: temp)
        part = OpenPart(handle: handle, url: temp, openedAt: now, writtenBefore: stats.written, bytesBefore: bytesBefore)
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
        let packetCount = stats.written - part.writtenBefore
        let sealed: SealedCapturePart?
        if packetCount > 0 {
            let saved = part.url.deletingPathExtension().appendingPathExtension("pcap")
            try FileManager.default.moveItem(at: part.url, to: saved)
            latestSaved = saved
            stats.completedParts += 1
            sealed = SealedCapturePart(url: saved, byteCount: UInt64(stats.bytes - part.bytesBefore), packetCount: packetCount)
        } else {
            try FileManager.default.removeItem(at: part.url)
            stats.bytes -= PCAP.header.count
            budget += UInt64(PCAP.header.count)
            stats.availableToRecordBytes = stats.availableToRecordBytes.map { $0 + UInt64(PCAP.header.count) }
            stats.writableBytes = budget
            sealed = nil
        }
        unfinishedFile = nil
        try CaptureStorage.syncDirectory(part.url.deletingLastPathComponent())
        if let sealed { sealedPartReport?(sealed) }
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
                let timestamp = Date()
                let stream = CaptureStream(source: UInt32(bigEndian: sender.sin_addr.s_addr), port: port)
                stats.discovery.observe(stream, at: timestamp)
                let selected = filter.matches(stream) && (recordingStream == nil || recordingStream == stream)
                if selected { stats.monitor.observe(bytes: size, at: timestamp, recording: run != nil) }
                guard let run, let directory else { continue }
                guard selected, mode == .udp || Pandar40P.isPointPacket(buffer, count: size)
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
                    guard budget >= UInt64(PCAP.header.count) + minimumRecordBytes else {
                        finish(note: Self.storageStop)
                        return
                    }
                    try openPart(run.part(stats.completedParts + 1, in: directory), at: now)
                }
                let recordLength = PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + size
                if batch.count + recordLength > Self.batchLimit { try writeBatch(&pending) }
                guard budget >= UInt64(batch.count) + UInt64(recordLength) else {
                    try writeBatch(&pending)
                    finish(note: Self.storageStop)
                    return
                }
                recordingStream = stream
                stats.received += 1
                stats.health.observe(at: timestamp)
                if mode == .pandar40P { stats.sequence.observe(Pandar40P.sequence(buffer, count: size)) }
                let epoch = timestamp.timeIntervalSince1970
                let seconds = epoch.rounded(.down)
                PCAP.append(
                    to: &batch, payload: buffer[..<size],
                    seconds: UInt32(clamping: Int64(seconds)), micros: UInt32((epoch - seconds) * 1_000_000),
                    source: stream.source, destination: destination,
                    sourcePort: UInt16(bigEndian: sender.sin_port), destinationPort: port
                )
                pending += 1
            }
            try writeBatch(&pending)
            if run != nil && budget < minimumRecordBytes {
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
        let wallTime = Date()
        stats.monitor.advance(to: wallTime)
        stats.discovery.expire(at: wallTime)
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
        if budget < minimumRecordBytes {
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
            problem = mode == .pandar40P ? "No Hesai point packets received." : "No matching UDP datagrams received."
        }
        if let directory, output == nil { try? CaptureStorage.removeEmptyDay(directory) }
        stats.packetsPerSecond = 0
        stats.timeToStop = nil
        let result = CaptureUpdate.finished(stats, output, problem ?? note)
        readers.forEach { $0.cancel() }
        readers.removeAll()
        socketClosures.notify(queue: queue) { [report] in report(result) }
    }
}
