import Darwin
import Dispatch
import Foundation

enum RecorderBufferSmoke {
    private static let recordSize = PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + Pandar40P.sequencedLength

    static func run() throws {
        for milliseconds in [50, 250, 500] {
            try exercise(stall: milliseconds, split: milliseconds == 500)
        }
        try exercise(stall: 0, overflow: true)
        try exercise(stall: 0, fail: true)
        print("Recorder drained stalled writes at 50/250/500 ms, split in flight, stopped on overflow and fenced off failed writes.")
    }

    private static func exercise(stall: Int, split: Bool = false, overflow: Bool = false, fail: Bool = false) throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let peer = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        precondition(peer >= 0)
        defer { _ = Darwin.close(peer) }
        let reserved = RecorderSmoke.bindLoopback(port: 0)!
        var destination = RecorderSmoke.loopbackEndpoint(port: reserved.port)
        _ = Darwin.close(reserved.fd)

        let ready = DispatchSemaphore(value: 0)
        let writing = DispatchSemaphore(value: 0)
        let received = DispatchSemaphore(value: 0)
        let release = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        let clock = NSLock()
        var time: UInt64 = 0
        var attempts = 0
        var sealed: [SealedCapturePart] = []
        let count = 32
        let limit = count * recordSize
        let recorder = UDPRecorder(
            uptime: { clock.withLock { time } },
            bufferCapacityBytes: limit,
            write: { file, batch in
                attempts += 1
                if attempts == 1 {
                    writing.signal()
                    // Keep the first batch in flight until the socket queue has
                    // demonstrably drained the burst, even on a slow CI runner.
                    Thread.sleep(forTimeInterval: Double(stall) / 1_000)
                    precondition(release.wait(timeout: .now() + 10) == .success)
                    if fail { throw CaptureError("Injected disk failure") }
                }
                try file.write(contentsOf: batch)
            },
            trafficReport: { monitor in
                guard let window = monitor.window(filter: .all) else { return }
                let total = window.completed.reduce(window.current?.recording ?? 0) {
                    $0 + ($1.counts?.recording ?? 0)
                }
                if total == count { received.signal() }
            },
            sealedPartReport: { sealed.append($0) }
        ) { update in
            switch update {
            case .listening: ready.signal()
            case .finished(let stats, let url, let message):
                precondition(stats.bufferedBytes == 0 && stats.peakBufferedBytes == limit)
                precondition(stats.received == count && stats.sequence.forwardGaps == 0)
                precondition(stats.timing.kernelPackets + stats.timing.fallbackPackets == count)
                if fail {
                    precondition(attempts == 1 && stats.written == 0 && stats.checkpointed == 0)
                    precondition(sealed.isEmpty && url?.pathExtension == "partial")
                    precondition(message?.contains("Injected disk failure") == true)
                } else {
                    precondition(stats.written == count && stats.checkpointed == count)
                    precondition(url?.pathExtension == "pcap" && stats.completedParts == (split ? 2 : 1))
                    if overflow {
                        precondition(message?.contains("buffer filled") == true)
                    } else {
                        precondition(message == nil)
                    }
                }
                finished.signal()
            case .preview, .statistics: break
            }
        }

        recorder.start(ip: "127.0.0.1", port: reserved.port, directory: directory)
        precondition(ready.wait(timeout: .now() + 5) == .success)
        RecorderSmoke.send(payload(0), to: &destination, on: peer)
        precondition(writing.wait(timeout: .now() + 5) == .success)
        if split { clock.withLock { time = 300_000_000_000 } }
        for index in 1..<count { RecorderSmoke.send(payload(index), to: &destination, on: peer) }
        precondition(received.wait(timeout: .now() + 5) == .success, "Disk stall blocked socket reads")
        if overflow {
            RecorderSmoke.send(payload(count), to: &destination, on: peer)
        } else {
            recorder.stop()
        }

        // Both an explicit stop and overflow must shut the listener before
        // waiting on the writer. Waiting for the port avoids a sleep-based race.
        let deadline = DispatchTime.now() + .seconds(5)
        while true {
            if let rebound = RecorderSmoke.bindLoopback(port: reserved.port) {
                _ = Darwin.close(rebound.fd)
                break
            }
            precondition(DispatchTime.now() < deadline, "Listener did not shut down")
            Thread.sleep(forTimeInterval: 0.005)
        }
        precondition(finished.wait(timeout: .now()) == .timedOut)
        release.signal()
        precondition(finished.wait(timeout: .now() + 5) == .success)
        guard !fail else { return }
        precondition(sealed.map(\.packetCount) == (split ? [1, count - 1] : [count]))
        var index = 0
        for part in sealed {
            let data = try Data(contentsOf: part.url)
            let summary = try PCAP.inspect(part.url)
            precondition(summary.packetCount == part.packetCount && !summary.hasIncompleteTail)
            precondition(UInt64(data.count) == part.byteCount)
            for offset in stride(from: PCAP.header.count, to: data.count, by: recordSize) {
                let end = offset + recordSize
                precondition(data[(end - Pandar40P.sequencedLength)..<end].elementsEqual(payload(index)))
                index += 1
            }
        }
        precondition(index == count)
    }

    private static func payload(_ number: Int) -> [UInt8] {
        var data = [UInt8](repeating: 0, count: Pandar40P.sequencedLength)
        for block in 0..<Pandar40P.blockCount {
            data[block * Pandar40P.blockStride] = 0xff
            data[block * Pandar40P.blockStride + 1] = 0xee
        }
        data[Pandar40P.payloadLength] = UInt8(number)
        return data
    }
}
