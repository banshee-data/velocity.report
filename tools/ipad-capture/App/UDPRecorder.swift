import Darwin
import Dispatch
import Foundation

struct CaptureStats {
    var received = 0
    var written = 0
    var ignored = 0
    var bytes = 0
    var packetsPerSecond = 0
    var sequence = SequenceStats()
}

enum CaptureUpdate {
    case listening
    case statistics(CaptureStats)
    case finished(CaptureStats, URL?, String?)
}

/// One foreground run. All socket, file and counter access happens on one serial queue.
final class UDPRecorder {
    private let queue = DispatchQueue(label: "report.velocity.udp-capture", qos: .userInitiated)
    private let report: (CaptureUpdate) -> Void
    private var reader: DispatchSourceRead?
    private var socketFD: Int32?
    private var timer: DispatchSourceTimer?
    private var file: FileHandle?
    private var partial: URL?
    private var final: URL?
    private var stats = CaptureStats()
    private var lastSample = DispatchTime.now().uptimeNanoseconds
    private var lastCount = 0
    private var sensor: UInt32?
    private var buffer = [UInt8](repeating: 0, count: 2048)
    private var batch = Data()
    private var finished = false

    init(report: @escaping (CaptureUpdate) -> Void) {
        self.report = report
        batch.reserveCapacity(128 * 1340)
    }

    func start(ip: String, port: UInt16, directory: URL) {
        queue.async {
            do { try self.begin(ip: ip, port: port, directory: directory) }
            catch { self.finish(reason: error.localizedDescription) }
        }
    }

    func stop(interrupted: Bool = false) {
        queue.async {
            self.finish(reason: interrupted ? "App left the foreground." : nil)
        }
    }

    private func begin(ip: String, port: UInt16, directory: URL) throws {
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = port.bigEndian
        guard inet_pton(AF_INET, ip, &address.sin_addr) == 1,
            address.sin_addr.s_addr != 0
        else { throw CaptureError("Enter the iPad’s wired IPv4 address.") }

        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        guard fd >= 0 else { throw systemError("Open UDP socket") }
        var handedOff = false
        defer { if !handedOff { _ = Darwin.close(fd) } }
        guard fcntl(fd, F_SETFL, O_NONBLOCK) != -1 else {
            throw systemError("Set nonblocking mode")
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
        guard bound == 0 else { throw systemError("Bind \(ip):\(port)") }

        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        #if os(iOS)
            var captureDirectory = directory
            var resourceValues = URLResourceValues()
            resourceValues.isExcludedFromBackup = true
            try captureDirectory.setResourceValues(resourceValues)
        #endif
        let stamp = ISO8601DateFormatter().string(from: Date()).replacingOccurrences(of: ":", with: "")
        let name = "hesai-\(stamp)-\(UUID().uuidString.prefix(8))"
        let destination = directory.appendingPathComponent("\(name).pcap")
        let temp = directory.appendingPathComponent("\(name).partial")
        try PCAP.header.write(to: temp, options: .withoutOverwriting)
        stats.bytes = PCAP.header.count
        partial = temp
        final = destination
        let handle = try FileHandle(forWritingTo: temp)
        file = handle
        try handle.seekToEnd()

        let ipValue = UInt32(bigEndian: address.sin_addr.s_addr)
        let source = DispatchSource.makeReadSource(fileDescriptor: fd, queue: queue)
        source.setEventHandler { [weak self] in self?.receive(fd: fd, destination: ipValue, port: port) }
        reader = source
        socketFD = fd
        handedOff = true
        source.resume()

        lastSample = DispatchTime.now().uptimeNanoseconds
        let ticker = DispatchSource.makeTimerSource(queue: queue)
        ticker.schedule(deadline: .now() + .seconds(1), repeating: .seconds(1))
        ticker.setEventHandler { [weak self] in self?.publishStats() }
        timer = ticker
        ticker.resume()
        report(.listening)
    }

    private func receive(fd: Int32, destination: UInt32, port: UInt16) {
        guard let file, !finished else { return }
        batch.removeAll(keepingCapacity: true)
        var pending = 0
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
                    finish(reason: systemError("Receive UDP").localizedDescription)
                    return
                }
                break
            }
            guard Pandar40P.isPointPacket(buffer, count: size),
                sensor == nil || sensor == sender.sin_addr.s_addr
            else {
                stats.ignored += 1
                continue
            }
            var arrival = timeval()
            gettimeofday(&arrival, nil)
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
        guard pending > 0 else { return }
        do {
            try file.write(contentsOf: batch)
            stats.bytes += batch.count
            stats.written += pending
        } catch {
            finish(reason: "Write failed: \(error.localizedDescription)")
        }
    }

    private func publishStats() {
        let now = DispatchTime.now().uptimeNanoseconds
        let seconds = Double(now - lastSample) / 1_000_000_000
        stats.packetsPerSecond = Int((Double(stats.received - lastCount) / seconds).rounded())
        lastSample = now
        lastCount = stats.received
        report(.statistics(stats))
    }

    private func finish(reason: String?) {
        guard !finished else { return }
        finished = true
        timer?.cancel()
        timer = nil

        var error = reason
        if let file {
            do { try file.synchronize() }
            catch let flushError { error = error ?? "Flush failed: \(flushError.localizedDescription)" }
            do { try file.close() }
            catch let closeError { error = error ?? "Close failed: \(closeError.localizedDescription)" }
        }
        file = nil

        var output = partial
        if error == nil, stats.written == 0 { error = "No Hesai point packets received." }
        if error == nil, let partial, let final {
            do {
                try FileManager.default.moveItem(at: partial, to: final)
                output = final
            } catch let moveError {
                error = "Could not finalise file: \(moveError.localizedDescription)"
            }
        }
        let result = CaptureUpdate.finished(stats, output, error)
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

    private func systemError(_ operation: String) -> CaptureError {
        CaptureError("\(operation): \(String(cString: strerror(errno)))")
    }
}

private struct CaptureError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}
