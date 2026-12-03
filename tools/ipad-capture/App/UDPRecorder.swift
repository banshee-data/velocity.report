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
    var freeBytes: UInt64?
    var writableBytes: UInt64?
    var timeToStop: TimeInterval?
    var sequence = SequenceStats()
    var monitor = PacketMonitor()
}

enum CaptureUpdate {
    case preview(CaptureStats)
    case listening(CaptureStats)
    case statistics(CaptureStats)
    case finished(CaptureStats, URL?, String?)
}

/// One foreground run. All socket, file and counter access happens on one serial queue.
final class UDPRecorder {
    private static let maximumRecordBytes = UInt64(PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + Pandar40P.sequencedLength)
    private let queue = DispatchQueue(label: "report.velocity.udp-capture", qos: .userInitiated)
    private let report: (CaptureUpdate) -> Void
    private let capacity: (URL) throws -> UInt64
    private var reader: DispatchSourceRead?
    private var socketFD: Int32?
    private var timer: DispatchSourceTimer?
    private var file: FileHandle?
    private var directory: URL?
    private var partial: URL?
    private var final: URL?
    private var stats = CaptureStats()
    private var lastSample = DispatchTime.now().uptimeNanoseconds
    private var lastCount = 0
    private var lastBytes = 0
    private var budget: UInt64 = 0
    private var sensor: UInt32?
    private var buffer = [UInt8](repeating: 0, count: 65_507) // Maximum IPv4 UDP payload.
    private var batch = Data()
    private var finished = false

    init(
        capacity: @escaping (URL) throws -> UInt64 = CaptureStorage.capacity,
        monitor: PacketMonitor = PacketMonitor(), report: @escaping (CaptureUpdate) -> Void
    ) {
        self.report = report
        self.capacity = capacity
        stats.monitor = monitor
        batch.reserveCapacity(128 * Int(Self.maximumRecordBytes))
    }

    func start(ip: String, port: UInt16, directory: URL) {
        queue.async {
            do {
                try self.openSocket(ip: ip, port: port)
                try self.prepareCapture(directory)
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

    func startRecording(in directory: URL) {
        queue.async {
            guard !self.finished, self.socketFD != nil, self.file == nil else { return }
            do { try self.prepareCapture(directory) }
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

    private func prepareCapture(_ directory: URL) throws {
        try CaptureStorage.prepare(directory)
        let available = try capacity(directory)
        budget = CaptureStorage.usableBytes(available)
        let headerSize = UInt64(PCAP.header.count)
        guard budget >= headerSize + Self.maximumRecordBytes else {
            throw CaptureError("Free more device storage before starting a capture.")
        }
        let stamp = ISO8601DateFormatter().string(from: Date()).replacingOccurrences(of: ":", with: "")
        let name = "hesai-\(stamp)-\(UUID().uuidString.prefix(8))"
        let destination = directory.appendingPathComponent("\(name).pcap")
        let temp = directory.appendingPathComponent("\(name).partial")
        try PCAP.header.write(to: temp, options: .withoutOverwriting)
        stats.bytes = PCAP.header.count
        lastBytes = stats.bytes
        budget -= headerSize
        stats.freeBytes = available - headerSize
        stats.writableBytes = budget
        partial = temp
        final = destination
        let handle = try FileHandle(forWritingTo: temp)
        file = handle
        try handle.seekToEnd()
        try CaptureStorage.checkpoint(handle)
        try CaptureStorage.syncDirectory(directory)
        self.directory = directory
        lastSample = DispatchTime.now().uptimeNanoseconds
        report(.listening(stats))
    }

    private func receive(fd: Int32, destination: UInt32, port: UInt16) {
        guard !finished else { return }
        let packetLimit = file == nil ? 128 : Int(min(128, budget / Self.maximumRecordBytes))
        guard packetLimit > 0 else {
            finish(note: "Capture stopped at the storage reserve.")
            return
        }
        batch.removeAll(keepingCapacity: true)
        var pending = 0
        for _ in 0..<packetLimit {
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
                    finish(failure: CaptureError.system("Receive UDP").localizedDescription)
                    return
                }
                break
            }
            var arrival = timeval()
            gettimeofday(&arrival, nil)
            let timestamp = Date(timeIntervalSince1970: Double(arrival.tv_sec) + Double(arrival.tv_usec) / 1_000_000)
            stats.monitor.observe(bytes: size, at: timestamp, recording: file != nil)
            guard file != nil else { continue }
            guard Pandar40P.isPointPacket(buffer, count: size),
                sensor == nil || sensor == sender.sin_addr.s_addr
            else {
                stats.ignored += 1
                continue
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
        guard let file, pending > 0 else { return }
        do {
            try file.write(contentsOf: batch)
            budget -= UInt64(batch.count)
            stats.freeBytes = stats.freeBytes.map { $0 - min($0, UInt64(batch.count)) }
            stats.bytes += batch.count
            stats.written += pending
            if budget < Self.maximumRecordBytes {
                stats.writableBytes = budget
                finish(note: "Capture stopped at the storage reserve.")
            }
        } catch {
            finish(failure: "Write failed: \(error.localizedDescription)")
        }
    }

    private func sample() {
        guard !finished else { return }
        stats.monitor.advance(to: Date())
        guard let file, let directory else {
            report(.preview(stats))
            return
        }
        do {
            if stats.written != stats.checkpointed {
                try CaptureStorage.checkpoint(file)
                stats.checkpointed = stats.written
            }
            let available = try capacity(directory)
            stats.freeBytes = available
            budget = CaptureStorage.usableBytes(available)
        } catch {
            finish(failure: error.localizedDescription)
            return
        }
        let now = DispatchTime.now().uptimeNanoseconds
        let seconds = Double(now - lastSample) / 1_000_000_000
        let bytesPerSecond = Double(stats.bytes - lastBytes) / seconds
        stats.packetsPerSecond = Int((Double(stats.received - lastCount) / seconds).rounded())
        stats.writableBytes = budget
        stats.timeToStop = bytesPerSecond > 0 ? Double(budget) / bytesPerSecond : nil
        lastSample = now
        lastCount = stats.received
        lastBytes = stats.bytes
        if budget < Self.maximumRecordBytes {
            finish(note: "Capture stopped at the storage reserve.")
            return
        }
        report(.statistics(stats))
    }

    private func finish(note: String? = nil, failure: String? = nil) {
        guard !finished else { return }
        finished = true
        timer?.cancel()
        timer = nil
        stats.monitor.advance(to: Date())

        var error = failure
        if let file {
            do {
                try CaptureStorage.checkpoint(file)
                stats.checkpointed = stats.written
            }
            catch let flushError { error = error ?? "Flush failed: \(flushError.localizedDescription)" }
            do { try file.close() }
            catch let closeError { error = error ?? "Close failed: \(closeError.localizedDescription)" }
        }
        file = nil

        var output = partial
        if error == nil, let partial, let final {
            do {
                if stats.written == 0 {
                    try FileManager.default.removeItem(at: partial)
                    output = nil
                    error = "No Hesai point packets received."
                } else {
                    try FileManager.default.moveItem(at: partial, to: final)
                    output = final
                }
                try CaptureStorage.syncDirectory(final.deletingLastPathComponent())
            } catch let moveError {
                error = "Could not finalise file: \(moveError.localizedDescription)"
            }
        }
        stats.packetsPerSecond = 0
        stats.timeToStop = nil
        let result = CaptureUpdate.finished(stats, output, error ?? note)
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
