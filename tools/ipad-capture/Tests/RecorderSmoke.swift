import CryptoKit
import Darwin
import Dispatch
import Foundation

@main
enum RecorderSmoke {
    static func main() throws {
        if CommandLine.arguments.count == 2 {
            let directory = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
            let recorder = UDPRecorder { update in
                if case .statistics(let stats) = update, stats.checkpointed > 0 {
                    try! Data().write(to: directory.appendingPathComponent("checkpoint"), options: .atomic)
                }
            }
            recorder.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: directory)
            withExtendedLifetime(recorder) { dispatchMain() }
        }

        try packetReceiptSmoke()
        try RecorderBufferSmoke.run()

        var sequence = SequenceStats()
        let observations: [UInt32?] = [UInt32.max - 1, UInt32.max, 1, 0, 1, nil, 2]
        for value in observations {
            sequence.observe(value)
        }
        precondition(sequence.numbered == 6 && sequence.forwardGaps == 1 && sequence.nonForward == 2)
        precondition(sequence.missing == 0)
        validateFieldControls()

        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let peer = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        precondition(peer >= 0)
        defer { _ = Darwin.close(peer) }
        var destination = sockaddr_in()
        destination.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        destination.sin_family = sa_family_t(AF_INET)
        destination.sin_port = Pandar40P.factoryPort.bigEndian
        precondition(inet_pton(AF_INET, "127.0.0.1", &destination.sin_addr) == 1)

        var payloads: [[UInt8]] = []
        for number: UInt8 in [10, 11, 13] {
            var payload = [UInt8](repeating: 0, count: Pandar40P.sequencedLength)
            for block in 0..<Pandar40P.blockCount {
                payload[block * Pandar40P.blockStride] = 0xff
                payload[block * Pandar40P.blockStride + 1] = 0xee
            }
            payload[Pandar40P.payloadLength] = number
            payloads.append(payload)
        }
        let listening = DispatchSemaphore(value: 0)
        let observed = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        let recorder = UDPRecorder { update in
            switch update {
            case .preview: preconditionFailure("Direct capture should not enter preview")
            case .listening(let stats):
                precondition(stats.availableToRecordBytes != nil && stats.bytes == PCAP.header.count)
                precondition(observedCounts(stats.monitor).allSatisfy { $0.recording == 0 })
                listening.signal()
            case .statistics(let stats):
                if stats.received == payloads.count && stats.ignored == 1, let time = stats.timeToStop {
                    precondition(stats.checkpointed == payloads.count && time > 0)
                    let counts = observedCounts(stats.monitor, filter: .bytes(Pandar40P.sequencedLength))
                    precondition(counts.reduce(0) { $0 + $1.recording } == payloads.count)
                    precondition(stats.availableToRecordBytes! - stats.writableBytes! == CaptureStorage.reserveBytes)
                    observed.signal()
                }
            case .finished(let stats, let output, let error):
                precondition(error == nil, error ?? "")
                precondition(stats.written == payloads.count && stats.sequence.forwardGaps == 1)
                precondition(stats.sequence.missing == 1 && stats.bufferedBytes == 0)
                precondition(stats.timing.kernelPackets == payloads.count && stats.timing.fallbackPackets == 0)
                precondition(stats.timing.maxReceiveGap != nil && stats.timing.jitter != nil)
                let data = try! Data(contentsOf: output!)
                let summary = try! PCAP.inspect(output!)
                precondition(summary.packetCount == payloads.count && !summary.hasIncompleteTail)
                precondition(summary.firstPacket! <= summary.lastPacket!)
                precondition(output?.pathExtension == "pcap")
                precondition(data.prefix(24).elementsEqual(PCAP.header))
                let record = 16 + 42 + Pandar40P.sequencedLength
                precondition(data.count == 24 + record * payloads.count && data.count == stats.bytes)
                for (index, expected) in payloads.enumerated() {
                    let start = 24 + index * record
                    precondition(Array(data[(start + 8)..<(start + 12)]) == [0x1c, 0x05, 0, 0])
                    let ip = Array(data[(start + 30)..<(start + 50)])
                    let sum = stride(from: 0, to: ip.count, by: 2).reduce(0) {
                        $0 + Int(ip[$1]) * 256 + Int(ip[$1 + 1])
                    }
                    precondition(sum % 65535 == 0 && Array(ip[12..<20]) == [127, 0, 0, 1, 127, 0, 0, 1])
                    precondition(Array(data[(start + 52)..<(start + 54)]) == [0x09, 0x40])
                    precondition(data[(start + 58)..<(start + record)].elementsEqual(expected))
                }
                finished.signal()
            }
        }
        recorder.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: directory)
        precondition(listening.wait(timeout: .now() + 5) == .success)
        for packet in payloads + [[0]] { send(packet, to: &destination, on: peer) }
        precondition(observed.wait(timeout: .now() + 5) == .success)
        recorder.stop()
        precondition(finished.wait(timeout: .now() + 5) == .success)
        let files = try visibleFiles(in: directory)
        precondition(files.count == 1)

        let secondReady = DispatchSemaphore(value: 0)
        let secondObserved = DispatchSemaphore(value: 0)
        let secondFinished = DispatchSemaphore(value: 0)
        let interrupted = UDPRecorder { update in
            switch update {
            case .preview: preconditionFailure("Direct capture should not enter preview")
            case .listening: secondReady.signal()
            case .statistics(let stats): if stats.written > 0 { secondObserved.signal() }
            case .finished(let stats, let output, let message):
                precondition(stats.checkpointed == 1 && output?.pathExtension == "pcap" && message?.contains("background") == true)
                secondFinished.signal()
            }
        }
        interrupted.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: directory)
        precondition(secondReady.wait(timeout: .now() + 5) == .success)
        send(payloads[0], to: &destination, on: peer)
        precondition(secondObserved.wait(timeout: .now() + 5) == .success)
        interrupted.stop(interrupted: true)
        precondition(secondFinished.wait(timeout: .now() + 5) == .success)

        let lowReady = DispatchSemaphore(value: 0)
        let lowFinished = DispatchSemaphore(value: 0)
        let recordSize = UInt64(PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + Pandar40P.sequencedLength)
        let lowCapacity = CaptureStorage.reserveBytes + UInt64(PCAP.header.count) + 2 * recordSize
        let rawBelowReserve: UInt64 = 16 * 1024 * 1024
        let low = UDPRecorder(capacity: { _ in CaptureCapacity(recordingBytes: lowCapacity, fileSystemBytes: rawBelowReserve) }) { update in
            switch update {
            case .preview: preconditionFailure("Direct capture should not enter preview")
            case .listening: lowReady.signal()
            case .statistics: break
            case .finished(let stats, let output, let message):
                precondition(stats.checkpointed == 2 && stats.writableBytes == 0 && stats.timeToStop == nil)
                precondition(stats.availableToRecordBytes == CaptureStorage.reserveBytes)
                precondition(stats.fileSystemFreeBytes == rawBelowReserve)
                precondition(message?.contains("storage reserve") == true)
                precondition((try! PCAP.inspect(output!)).packetCount == 2)
                lowFinished.signal()
            }
        }
        low.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: directory)
        precondition(lowReady.wait(timeout: .now() + 5) == .success)
        for packet in payloads { send(packet, to: &destination, on: peer) }
        precondition(lowFinished.wait(timeout: .now() + 5) == .success)

        let fullFinished = DispatchSemaphore(value: 0)
        let full = UDPRecorder(capacity: { _ in
            CaptureCapacity.resolve(importantUsageBytes: Int64(CaptureStorage.reserveBytes), fileSystemBytes: 512_000_000_000)!
        }) { update in
            guard case .finished(_, let output, let message) = update else { preconditionFailure("Unexpected capture start") }
            precondition(output == nil && message?.contains("Free more") == true)
            fullFinished.signal()
        }
        full.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: directory)
        precondition(fullFinished.wait(timeout: .now() + 5) == .success)

        validateCapacityRecheck(in: directory, payload: payloads[0], destination: &destination, peer: peer)
        try validatePreview(in: directory, payloads: payloads, destination: &destination, peer: peer)
        try validateUDPDiscovery(in: directory)
        try validateSplit(in: directory, payloads: payloads, destination: &destination, peer: peer, splitFiles: true)
        try validateSplit(in: directory, payloads: payloads, destination: &destination, peer: peer, splitFiles: false)
        try validateCaptureLibrary(in: directory)
        try validateLegacyMigration(in: directory)
        try validateFiles(in: directory, payload: payloads[0])
        try PCAPNGSmoke.validate(in: directory)
        try validateAfterTermination(in: directory, payload: payloads[0], destination: &destination, peer: peer)
        print("UDP preview/discovery, filtered captures, five-minute splitting, date folders, legacy migration and deletion, compact rates and chart scale, Pandar loopback, checkpoints, storage estimates and cutoff, background save, PCAP/PCAPNG validation, timeline and process-death recovery passed.")
    }

    private static func validateFieldControls() {
        let wifi = CaptureInterface(name: "en0", address: "192.168.0.2")
        let wired = CaptureInterface(name: "en5", address: "192.168.1.10")
        let secondary = CaptureInterface(name: "en5", address: "169.254.1.8")
        precondition(CaptureAddress.resolve(CaptureAddress.automatic, manual: "", interfaces: [wifi, wired], wired: [wired.name]) == wired.address)
        precondition(CaptureAddress.resolve(CaptureAddress.automatic, manual: wired.address, interfaces: [wifi], wired: []) == nil)
        precondition(CaptureAddress.resolve(CaptureAddress.automatic, manual: "", interfaces: [wifi, wired, secondary], wired: [wired.name]) == nil)
        precondition(CaptureAddress.resolve(wired.id, manual: "", interfaces: [wifi, wired], wired: []) == wired.address)
        precondition(CaptureAddress.resolve(wired.id, manual: "", interfaces: [wifi], wired: []) == nil)
        precondition(CaptureAddress.resolve(CaptureAddress.manual, manual: " \(wired.address)\n", interfaces: [], wired: []) == wired.address)
        precondition(CaptureActivity.recording.afterRelaunch == .interrupted)
        precondition(CaptureActivity.background.afterRelaunch.notice?.contains("background") == true)
        validateDiscoveryControls()
        validateCaptureHealth()

        var timeline = PacketTimeline()
        precondition(timeline.isEmpty)
        timeline.add(seconds: 100, count: 0)
        timeline.add(seconds: 101)
        timeline.add(seconds: 103, count: 0)
        precondition(timeline.bins.map(\.count) == [0, 1, 0, 0])
        timeline.add(seconds: 1000, count: 0)
        precondition(timeline.width > 1 && timeline.bins.reduce(0) { $0 + $1.count } == 1)

        validateLivePacketWindow()
        validateRatePresentation()

        let raw: UInt64 = 28_000_000_000
        let preferred = CaptureCapacity.resolve(importantUsageBytes: 512_000_000_000, fileSystemBytes: raw)
        precondition(preferred?.recordingBytes == 512_000_000_000 && preferred?.fileSystemBytes == raw)
        precondition(CaptureCapacity.resolve(importantUsageBytes: nil, fileSystemBytes: raw)?.recordingBytes == raw)
        precondition(CaptureCapacity.resolve(importantUsageBytes: -1, fileSystemBytes: raw)?.recordingBytes == raw)
        precondition(CaptureCapacity.resolve(importantUsageBytes: 0, fileSystemBytes: raw)?.recordingBytes == 0)
        precondition(CaptureCapacity.resolve(importantUsageBytes: 1_000, fileSystemBytes: nil)?.recordingBytes == 1_000)
        precondition(CaptureCapacity.resolve(importantUsageBytes: nil, fileSystemBytes: nil) == nil)
    }

    private static func validateDiscoveryControls() {
        precondition(CapturePortRange(first: 0) == nil)
        precondition(CapturePortRange(first: 65536) == nil)
        precondition(CapturePortRange(first: 2369, last: 2368) == nil)
        precondition(CapturePortRange(first: 2368, last: 2400) == nil)
        precondition(CapturePortRange(first: 2368, last: 2399)?.ports.count == 32)
        precondition(CapturePortRange(first: 65535)?.ports == 65535...65535)
        let source = CaptureAddress.numericIPv4("127.0.0.1")!
        precondition(source == 0x7f00_0001 && CaptureAddress.numericIPv4("127.0.0.999") == nil)
        let first = CaptureStream(source: source, port: 2368)
        let otherPort = CaptureStream(source: source, port: 2369)
        let otherSource = CaptureStream(source: source + 1, port: 2368)
        let selected = CaptureFilter(port: first.port, source: source)
        precondition(first.address == "127.0.0.1" && selected.matches(first))
        precondition(!selected.matches(otherPort) && !selected.matches(otherSource))
        precondition(CaptureFilter(port: first.port).matches(otherSource))

        var discovery = CaptureDiscovery()
        let now = Date(timeIntervalSince1970: 1_000)
        let stale = CaptureStream(source: source + 2, port: 2368)
        discovery.observe(first, at: now.addingTimeInterval(-5))
        discovery.observe(otherPort, at: now.addingTimeInterval(-6))
        discovery.observe(otherSource, at: now.addingTimeInterval(-300))
        discovery.observe(stale, at: now.addingTimeInterval(-301))
        precondition(discovery.streams(since: now.addingTimeInterval(-5)) == [first])
        precondition(Set(discovery.streams(since: now.addingTimeInterval(-300))) == [first, otherPort, otherSource])
        discovery.expire(at: now)
        precondition(Set(discovery.streams(since: .distantPast)) == [first, otherPort, otherSource])
        discovery.observe(otherPort, at: now)
        precondition(Set(discovery.streams(since: now.addingTimeInterval(-5))) == [first, otherPort])

        var crowded = CaptureDiscovery()
        let limit = CaptureDiscovery.streamLimit
        for index in 0...limit {
            crowded.observe(
                CaptureStream(source: source, port: UInt16(4_000 + index)),
                at: now.addingTimeInterval(Double(index))
            )
        }
        let visible = crowded.streams(since: .distantPast)
        precondition(visible.count == limit)
        precondition(visible.contains(CaptureStream(source: source, port: UInt16(4_000 + limit))))
        precondition(!visible.contains(CaptureStream(source: source, port: 4_000)))
    }

    private static func validateLivePacketWindow() {
        func time(_ offset: TimeInterval) -> Date { Date(timeIntervalSince1970: 10_000 + offset) }
        var monitor = PacketMonitor()
        precondition(monitor.window(filter: .all) == nil)
        monitor.resume(at: time(0.02))
        monitor.observe(bytes: 1262, at: time(0.04), recording: false)
        monitor.advance(to: time(0.1))
        let first = monitor.window(filter: .all)!
        precondition(first.completed.count == 50 && first.end.timeIntervalSince(first.start) == 5)
        precondition(first.completed.last?.start == time(0))
        precondition(first.completed.last?.counts?.previewRate == 10)
        precondition(first.completed.dropLast().allSatisfy { $0.counts == nil })
        // The incomplete slot is separate, and a partially observed prior slot is not weighted.
        precondition(first.current?.total == 0 && first.liveRate == 0)

        monitor.observe(bytes: 1262, at: time(0.11), recording: false)
        monitor.observe(bytes: 4096, at: time(0.12), recording: true)
        monitor.advance(to: time(0.15))
        let incomplete = monitor.window(filter: .all)!
        precondition(incomplete.current?.total == 2 && incomplete.liveRate == 20)
        precondition(incomplete.completed.last?.counts?.total == 1)
        monitor.advance(to: time(0.2))
        let second = monitor.window(filter: .all)!
        precondition(second.completed.last?.counts?.previewRate == 10 && second.completed.last?.counts?.recordingRate == 10)
        precondition(second.current?.total == 0 && second.liveRate == 20)
        let filtered = monitor.window(filter: .bytes(4096))!
        precondition(filtered.completed.last?.counts?.previewRate == 0 && filtered.liveRate == 10)
        monitor.advance(to: time(0.25))
        precondition(abs(monitor.window(filter: .all)!.liveRate! - 10) < 0.0001)

        monitor.pause(at: time(0.26))
        monitor.advance(to: time(0.55))
        let paused = monitor.window(filter: .all)!
        precondition(paused.liveRate == nil && !monitor.hasRecentPackets)
        precondition(paused.completed.suffix(3).map { $0.counts?.total } == [0, nil, nil])
        monitor.resume(at: time(0.57))
        monitor.advance(to: time(0.65))
        let resumed = monitor.window(filter: .all)!
        precondition(resumed.completed.suffix(3).map { $0.counts?.total } == [nil, nil, 0])
        precondition(resumed.liveRate == 0 && !monitor.hasRecentPackets)

        for size in 0..<20 { monitor.observe(bytes: size, at: time(0.66), recording: false) }
        precondition(monitor.filters.contains(.bytes(4096)) && monitor.sizes.count == 16)
        precondition(monitor.window(filter: .other)?.current?.preview == 7)
        monitor.advance(to: time(7))
        precondition(monitor.window(filter: .all)!.completed.allSatisfy { $0.counts?.total == 0 })
        precondition(!monitor.hasRecentPackets)
        monitor.advance(to: time(0))
        precondition(monitor.window(filter: .all)!.completed.allSatisfy { $0.counts == nil })
    }

    private static func observedCounts(_ monitor: PacketMonitor, filter: PacketSizeFilter = .all) -> [PacketMonitor.Counts] {
        guard let window = monitor.window(filter: filter) else { return [] }
        return window.completed.compactMap(\.counts) + [window.current].compactMap { $0 }
    }

    private static func validateRatePresentation() {
        let date = Date(timeIntervalSince1970: 1_000)
        var scale = PacketRateScale()
        scale.update(peak: 2_010, at: date)
        let peak = scale.ceiling
        precondition(peak > 2_010 && peak < 2_200)
        scale.update(peak: 1_000, at: date.addingTimeInterval(0.1))
        precondition(scale.ceiling < peak && scale.ceiling > 2_150)
        scale.update(peak: 1_000, at: date.addingTimeInterval(8))
        precondition(abs(scale.ceiling - (peak + 1_080) / 2) < 0.001)
        scale.update(peak: 14_000, at: date.addingTimeInterval(8.1))
        precondition(scale.ceiling > 14_000 && scale.ceiling < 15_200)

        let english = Locale(identifier: "en_US")
        for (rate, expected) in [(0.0, "0"), (314, "314"), (999, "999"), (999.5, "1k"),
            (1_400, "1.4k"), (14_000, "14k"), (14_230, "14.2k"), (999_500, "1M")] {
            precondition(PacketRateScale.compactRate(rate, locale: english) == expected)
        }
    }

    private static func validateCaptureHealth() {
        var health = CaptureHealth()
        let first = Date(timeIntervalSince1970: 1_000)
        let second = first.addingTimeInterval(4)
        let quiet = second.addingTimeInterval(5)
        precondition(health.lastPacketAt == nil && health.healthySince == nil && !health.isReceiving(at: first))
        precondition(health.healthyDuration(at: first) == nil)
        health.observe(at: first)
        health.observe(at: second)
        precondition(health.lastPacketAt == second && health.healthySince == first)
        precondition(health.healthyDuration(at: second) == 4)
        precondition(health.isReceiving(at: quiet.addingTimeInterval(-0.25)))
        precondition(!health.isReceiving(at: quiet) && health.healthyDuration(at: quiet) == nil)
        health.observe(at: quiet)
        precondition(health.healthySince == quiet && health.healthyDuration(at: quiet) == 0)
        health.observe(at: first)
        precondition(health.healthySince == first && health.healthyDuration(at: first) == 0)
    }

    private static func validateCapacityRecheck(
        in root: URL, payload: [UInt8], destination: inout sockaddr_in, peer: Int32
    ) {
        let queryLock = NSLock()
        var initialQuery = true
        let queryStarted = DispatchSemaphore(value: 0)
        let completeQuery = DispatchSemaphore(value: 0)
        let packetWritten = DispatchSemaphore(value: 0)
        let stopped = DispatchSemaphore(value: 0)
        let recordSize = UInt64(PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + payload.count)
        let recorder = UDPRecorder(capacity: { _ in
            let isInitial = queryLock.withLock {
                defer { initialQuery = false }
                return initialQuery
            }
            if isInitial {
                return CaptureCapacity(recordingBytes: 512_000_000_000, fileSystemBytes: 28_000_000_000)
            }
            queryStarted.signal()
            precondition(completeQuery.wait(timeout: .now() + 10) == .success)
            return CaptureCapacity(recordingBytes: CaptureStorage.reserveBytes + recordSize, fileSystemBytes: nil)
        }) { update in
            switch update {
            case .statistics(let stats):
                if stats.written == 1 { packetWritten.signal() }
            case .finished(let stats, let output, let message):
                precondition(stats.checkpointed == 1 && stats.writableBytes == 0 && stats.timeToStop == nil)
                precondition(message == "Capture stopped at the storage reserve.")
                precondition((try! PCAP.inspect(output!)).packetCount == 1)
                stopped.signal()
            case .preview, .listening: break
            }
        }
        recorder.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: root.appendingPathComponent("capacity-check"))
        precondition(queryStarted.wait(timeout: .now() + 5) == .success)
        send(payload, to: &destination, on: peer)
        precondition(packetWritten.wait(timeout: .now() + 5) == .success)
        completeQuery.signal()
        precondition(stopped.wait(timeout: .now() + 5) == .success)
    }

    private static func validatePreview(in root: URL, payloads: [[UInt8]], destination: inout sockaddr_in, peer: Int32) throws {
        let directory = root.appendingPathComponent("preview-transition")
        let ready = DispatchSemaphore(value: 0)
        let previewed = DispatchSemaphore(value: 0)
        let recording = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        let recorder = UDPRecorder { update in
            switch update {
            case .preview(let stats):
                ready.signal()
                let counts = observedCounts(stats.monitor)
                if counts.reduce(0, { $0 + $1.preview }) == 2 {
                    precondition(stats.monitor.filters.contains(.bytes(4096)))
                    precondition(stats.written == 0 && stats.bytes == 0)
                    previewed.signal()
                }
            case .listening(let stats):
                precondition(stats.received == 0 && stats.written == 0)
                recording.signal()
            case .statistics(let stats):
                if stats.written == 1 { recording.signal() }
            case .finished(let stats, let url, let message):
                precondition(message == nil && stats.written == 1)
                let counts = observedCounts(stats.monitor)
                precondition(counts.reduce(0, { $0 + $1.preview }) == 2)
                precondition(counts.reduce(0, { $0 + $1.recording }) == 1)
                let data = try! Data(contentsOf: url!)
                precondition(data.suffix(Pandar40P.sequencedLength).elementsEqual(payloads[1]))
                precondition((try! PCAP.inspect(url!)).packetCount == 1)
                finished.signal()
            }
        }
        recorder.watch(ip: "127.0.0.1", port: Pandar40P.factoryPort)
        precondition(ready.wait(timeout: .now() + 5) == .success)
        var otherEndpoint = destination
        otherEndpoint.sin_port = 0
        var length = socklen_t(MemoryLayout<sockaddr_in>.size)
        let otherSocket = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        precondition(otherSocket >= 0)
        defer { _ = Darwin.close(otherSocket) }
        withUnsafeMutablePointer(to: &otherEndpoint) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                precondition(bind(otherSocket, $0, length) == 0)
                precondition(getsockname(otherSocket, $0, &length) == 0)
            }
        }
        send(payloads[2], to: &otherEndpoint, on: peer)
        send(payloads[0], to: &destination, on: peer)
        send([UInt8](repeating: 0, count: 4096), to: &destination, on: peer)
        precondition(previewed.wait(timeout: .now() + 5) == .success)
        precondition(!FileManager.default.fileExists(atPath: directory.path))
        recorder.startRecording(in: directory)
        precondition(recording.wait(timeout: .now() + 5) == .success)
        send(payloads[1], to: &destination, on: peer)
        precondition(recording.wait(timeout: .now() + 5) == .success)
        recorder.stop()
        precondition(finished.wait(timeout: .now() + 5) == .success)
        let files = try visibleFiles(in: directory)
        precondition(files.count == 1)
    }

    private static func validateUDPDiscovery(in root: URL) throws {
        let directory = root.appendingPathComponent("udp-discovery")
        let reservation = reserveLoopbackRange()
        defer { _ = Darwin.close(reservation.occupied) }
        let firstPort = reservation.first
        let secondPort = firstPort + 1
        let occupiedPort = firstPort + 2
        let ports = CapturePortRange(first: Int(firstPort), last: Int(occupiedPort))!
        let localhost = CaptureAddress.numericIPv4("127.0.0.1")!
        let selected = CaptureStream(source: localhost, port: secondPort)
        let allStreams: Set = [CaptureStream(source: localhost, port: firstPort), selected]
        let wrongSource = CaptureFilter(port: secondPort, source: localhost + 1)
        let rightFilter = CaptureFilter(port: secondPort, source: localhost)
        let peer = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        precondition(peer >= 0)
        defer { _ = Darwin.close(peer) }
        var sendBuffer: Int32 = 256 * 1024
        precondition(setsockopt(peer, SOL_SOCKET, SO_SNDBUF, &sendBuffer, socklen_t(MemoryLayout<Int32>.size)) == 0)
        var first = loopbackEndpoint(port: firstPort)
        var second = loopbackEndpoint(port: secondPort)
        let payloads: [[UInt8]] = [[], (0..<PCAP.maximumUDPPayload).map { UInt8(truncatingIfNeeded: $0) }]
        let ready = DispatchSemaphore(value: 0)
        let observed = DispatchSemaphore(value: 0)
        let recording = DispatchSemaphore(value: 0)
        let written = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        let recorder = UDPRecorder { update in
            switch update {
            case .preview(let stats):
                if stats.boundPorts != [firstPort, secondPort] { return }
                precondition(stats.unavailablePorts == [occupiedPort])
                precondition(stats.recordingStartedAt == nil && stats.health.lastPacketAt == nil)
                ready.signal()
                if Set(stats.discovery.streams(since: Date(timeIntervalSinceNow: -300))) == allStreams {
                    precondition(observedCounts(stats.monitor).allSatisfy { $0.preview == 0 })
                    observed.signal()
                }
            case .listening(let stats):
                precondition(stats.recordingStartedAt != nil && stats.health.lastPacketAt == nil)
                recording.signal()
            case .statistics(let stats):
                if stats.written >= payloads.count { written.signal() }
            case .finished(let stats, let output, let message):
                precondition(message == nil, message ?? "")
                precondition(stats.written == payloads.count && stats.sequence.numbered == 0)
                precondition(stats.health.lastPacketAt != nil && stats.health.healthySince != nil)
                try! validateGenericPCAP(output!, stream: selected, payloads: payloads)
                finished.signal()
            }
        }
        recorder.setPreviewFilter(wrongSource)
        recorder.watch(ip: "127.0.0.1", ports: ports)
        precondition(ready.wait(timeout: .now() + 5) == .success, "Range did not bind both free loopback ports")
        send([0x11], to: &first, on: peer)
        send([0x22], to: &second, on: peer)
        precondition(observed.wait(timeout: .now() + 5) == .success, "Filtered preview hid traffic from discovery")
        precondition(!FileManager.default.fileExists(atPath: directory.path))
        recorder.startRecording(in: directory, filter: rightFilter, mode: .udp)
        precondition(recording.wait(timeout: .now() + 5) == .success)
        send([0x33], to: &first, on: peer)
        for payload in payloads { send(payload, to: &second, on: peer) }
        precondition(written.wait(timeout: .now() + 5) == .success, "Recorder did not write both UDP datagrams")
        recorder.stop()
        precondition(finished.wait(timeout: .now() + 5) == .success)

        // Finishing a range releases every listener before reporting completion.
        for port in [firstPort, secondPort] {
            let rebound = bindLoopback(port: port)
            precondition(rebound != nil)
            _ = Darwin.close(rebound!.fd)
        }
        try validateUDPSourceRejection(in: root, to: &second, on: peer, filter: wrongSource)
    }

    private static func validateUDPSourceRejection(
        in root: URL, to endpoint: inout sockaddr_in, on peer: Int32, filter: CaptureFilter
    ) throws {
        let directory = root.appendingPathComponent("udp-source-filter")
        let available = DispatchSemaphore(value: 0)
        let recording = DispatchSemaphore(value: 0)
        let ignored = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        let recorder = UDPRecorder { update in
            switch update {
            case .preview: available.signal()
            case .listening: recording.signal()
            case .statistics(let stats):
                if stats.ignored > 0 { ignored.signal() }
            case .finished(let stats, let output, _):
                precondition(output == nil && stats.written == 0)
                finished.signal()
            }
        }
        recorder.watch(ip: "127.0.0.1", port: UInt16(bigEndian: endpoint.sin_port))
        precondition(available.wait(timeout: .now() + 5) == .success)
        recorder.startRecording(in: directory, filter: filter, mode: .udp)
        precondition(recording.wait(timeout: .now() + 5) == .success)
        send([0x44], to: &endpoint, on: peer)
        precondition(ignored.wait(timeout: .now() + 5) == .success, "Recorder accepted an unselected source")
        recorder.stop()
        precondition(finished.wait(timeout: .now() + 5) == .success)
        let files = try visibleFiles(in: directory)
        precondition(files.isEmpty)
    }

    private static func validateGenericPCAP(_ url: URL, stream: CaptureStream, payloads: [[UInt8]]) throws {
        let summary = try PCAP.inspect(url, recorderFormatOnly: true)
        precondition(summary.packetCount == payloads.count && !summary.hasIncompleteTail)
        let bytes = try Data(contentsOf: url)
        precondition(bytes.prefix(PCAP.udpHeader.count).elementsEqual(PCAP.udpHeader))
        var offset = PCAP.udpHeader.count
        for payload in payloads {
            let record = offset + PCAP.recordHeaderSize
            let udp = record + 14 + 20
            let destination = UInt16(bytes[udp + 2]) << 8 | UInt16(bytes[udp + 3])
            let udpLength = Int(bytes[udp + 4]) << 8 | Int(bytes[udp + 5])
            precondition(destination == stream.port && udpLength == payload.count + 8)
            precondition(bytes[(record + 26)..<(record + 30)].elementsEqual([127, 0, 0, 1]))
            let payloadOffset = record + PCAP.ethernetUDPHeaderSize
            offset = payloadOffset + payload.count
            precondition(bytes[payloadOffset..<offset].elementsEqual(payload))
        }
        precondition(offset == bytes.count)

        var nextRecord = Data()
        PCAP.append(to: &nextRecord, payload: [0x55][...], seconds: 1, micros: 0,
                    source: stream.source, destination: stream.source, sourcePort: 39_000, destinationPort: stream.port)
        let partial = url.deletingPathExtension().appendingPathExtension("partial")
        try (bytes + nextRecord.dropLast()).write(to: partial)
        let (recovered, recoveredSummary) = try CaptureStorage.recover(partial)
        let recoveredBytes = try Data(contentsOf: recovered)
        precondition(recoveredSummary.packetCount == payloads.count && !recoveredSummary.hasIncompleteTail)
        precondition(recoveredBytes == bytes)
    }

    private static func reserveLoopbackRange() -> (first: UInt16, occupied: Int32) {
        for _ in 0..<32 {
            guard let first = bindLoopback(port: 0) else { continue }
            defer { _ = Darwin.close(first.fd) }
            guard first.port <= UInt16.max - 2,
                  let second = bindLoopback(port: first.port + 1) else { continue }
            defer { _ = Darwin.close(second.fd) }
            if let occupied = bindLoopback(port: first.port + 2) {
                return (first.port, occupied.fd)
            }
        }
        preconditionFailure("Could not reserve adjacent loopback ports")
    }

    static func bindLoopback(port: UInt16) -> (fd: Int32, port: UInt16)? {
        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        guard fd >= 0 else { return nil }
        var endpoint = loopbackEndpoint(port: port)
        var length = socklen_t(MemoryLayout<sockaddr_in>.size)
        let bound = withUnsafeMutablePointer(to: &endpoint) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                bind(fd, $0, length) == 0 && getsockname(fd, $0, &length) == 0
            }
        }
        guard bound else {
            _ = Darwin.close(fd)
            return nil
        }
        return (fd, UInt16(bigEndian: endpoint.sin_port))
    }

    static func loopbackEndpoint(port: UInt16) -> sockaddr_in {
        var endpoint = sockaddr_in()
        endpoint.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        endpoint.sin_family = sa_family_t(AF_INET)
        endpoint.sin_port = port.bigEndian
        precondition(inet_pton(AF_INET, "127.0.0.1", &endpoint.sin_addr) == 1)
        return endpoint
    }

    private static func validateSplit(
        in root: URL, payloads: [[UInt8]], destination: inout sockaddr_in, peer: Int32, splitFiles: Bool
    ) throws {
        let directory = root.appendingPathComponent(splitFiles ? "split" : "continuous")
        let clock = CaptureTestClock()
        let ready = DispatchSemaphore(value: 0)
        let first = DispatchSemaphore(value: 0)
        let second = DispatchSemaphore(value: 0)
        let remainder = DispatchSemaphore(value: 0)
        let closed = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        let sealLock = NSLock()
        var sealedParts: [SealedCapturePart] = []
        let start = try Date.ISO8601FormatStyle().parse("2026-12-10T07:59:00Z")
        let pacific = TimeZone(identifier: "America/Los_Angeles")!
        let recorder = UDPRecorder(
            uptime: { clock.now() },
            wallTime: { start.addingTimeInterval(Double(clock.now()) / 1_000_000_000) },
            timeZone: pacific,
            sealedPartReport: { part in sealLock.withLock { sealedParts.append(part) } }
        ) { update in
            switch update {
            case .preview: preconditionFailure("Direct capture should not enter preview")
            case .listening: ready.signal()
            case .statistics(let stats):
                if stats.written == 1 { first.signal() }
                if stats.written == 2 { second.signal() }
                if stats.written == 3 { remainder.signal() }
                if stats.completedParts == 2 { closed.signal() }
            case .finished(let stats, let output, let message):
                precondition(message == nil && output != nil)
                precondition(stats.written == 3 && stats.checkpointed == 3)
                precondition(stats.sequence.numbered == 3 && stats.sequence.forwardGaps == 1)
                precondition(stats.completedParts == (splitFiles ? 2 : 1))
                finished.signal()
            }
        }
        recorder.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: directory, splitFiles: splitFiles)
        precondition(ready.wait(timeout: .now() + 5) == .success)
        clock.advance(by: 299)
        send(payloads[0], to: &destination, on: peer)
        precondition(first.wait(timeout: .now() + 5) == .success)
        let firstFiles = try visibleFiles(in: directory)
        precondition(firstFiles.count == 1 && firstFiles[0].pathExtension == "partial")
        precondition(sealLock.withLock { sealedParts.isEmpty })
        clock.advance(by: 1)
        send(payloads[1], to: &destination, on: peer)
        precondition(second.wait(timeout: .now() + 5) == .success)
        if splitFiles {
            let sealed = sealLock.withLock { sealedParts }
            precondition(sealed.count == 1 && sealed[0].packetCount == 1)
            let rolling = try visibleFiles(in: directory)
            precondition(rolling.contains { $0.pathExtension == "partial" })
            try validateSealedPart(sealed[0], in: root)
        } else {
            precondition(sealLock.withLock { sealedParts.isEmpty })
        }
        send(payloads[2], to: &destination, on: peer)
        precondition(remainder.wait(timeout: .now() + 5) == .success)
        let ongoing = try visibleFiles(in: directory)
        precondition(ongoing.count == (splitFiles ? 2 : 1))
        precondition(ongoing.filter { $0.pathExtension == "pcap" }.count == (splitFiles ? 1 : 0))
        clock.advance(by: 300)
        if splitFiles {
            precondition(closed.wait(timeout: .now() + 5) == .success)
            let silent = try visibleFiles(in: directory)
            precondition(silent.count == 2 && silent.allSatisfy { $0.pathExtension == "pcap" })
        }
        clock.advance(by: 90)
        recorder.stop()
        precondition(finished.wait(timeout: .now() + 5) == .success)
        let sealed = sealLock.withLock { sealedParts }
        precondition(sealed.map(\.packetCount) == (splitFiles ? [1, 2] : [3]))
        let files = try visibleFiles(in: directory)
        let day = directory.appendingPathComponent("2026-12-09", isDirectory: true).standardizedFileURL
        let datedFolders = try FileManager.default.contentsOfDirectory(atPath: directory.path)
        precondition(datedFolders == ["2026-12-09"])
        precondition(files.allSatisfy { $0.deletingLastPathComponent().path == day.path })
        let groups = CaptureLibraryEntry.group(Array(files.reversed()))
        precondition(groups.count == 1)
        let group = groups[0]
        precondition(group.duration == 690 && !group.estimatedDuration && !group.missingParts)
        precondition(group.showsParts == splitFiles && !group.isInterrupted)
        let parts = group.files.compactMap(CapturePartName.init(url:))
        precondition(parts.map(\.number) == (splitFiles ? [1, 2] : [1]))
        let sizes = try group.files.map { try PCAP.inspect($0).packetCount }
        precondition(sizes == (splitFiles ? [1, 2] : [3]))
        let records = try group.files.flatMap { file in
            let data = try Data(contentsOf: file)
            let recordSize = PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + Pandar40P.sequencedLength
            return stride(from: PCAP.header.count, to: data.count, by: recordSize).map { offset in
                Array(data[(offset + PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize)..<(offset + recordSize)])
            }
        }
        precondition(records == payloads)
        if splitFiles {
            precondition(CaptureLibraryEntry.group(Array(group.files.dropLast()))[0].missingParts)
            let run = parts[0].run
            let partial = run.part(3, in: day)
            try Data(contentsOf: group.files[0]).write(to: partial)
            let recovered = try CaptureStorage.recover(partial).0
            precondition(CapturePartName(url: recovered)?.run.id == run.id)
            precondition(CapturePartName(url: recovered)?.number == 3)
        }
    }

    private static func validateSealedPart(_ part: SealedCapturePart, in root: URL) throws {
        precondition(part.url.pathExtension == "pcap" && CapturePartName(url: part.url)?.number == 1)
        let bytes = try Data(contentsOf: part.url)
        precondition(part.byteCount == UInt64(bytes.count))
        let digest = try CaptureStorage.verify(part)
        precondition(digest == sha256(bytes))

        func reject(_ candidate: SealedCapturePart, _ problem: String) throws {
            do {
                _ = try CaptureStorage.verify(candidate)
                preconditionFailure("Verified a part with \(problem)")
            } catch is CaptureError {}
        }

        try reject(
            SealedCapturePart(url: part.url, byteCount: part.byteCount + 1, packetCount: part.packetCount),
            "the wrong byte count")
        try reject(
            SealedCapturePart(url: part.url, byteCount: part.byteCount, packetCount: part.packetCount + 1),
            "the wrong packet count")

        let fixtures = root.appendingPathComponent("sealed-verification")
        try FileManager.default.createDirectory(at: fixtures, withIntermediateDirectories: true)
        let torn = fixtures.appendingPathComponent("torn.pcap")
        let withTornTail = bytes + bytes.dropFirst(PCAP.header.count).dropLast()
        try withTornTail.write(to: torn)
        try reject(
            SealedCapturePart(url: torn, byteCount: UInt64(withTornTail.count), packetCount: part.packetCount),
            "an incomplete final packet")
        let corrupt = fixtures.appendingPathComponent("corrupt.pcap")
        var wrongHeader = bytes
        wrongHeader[wrongHeader.startIndex] ^= 0xff
        try wrongHeader.write(to: corrupt)
        try reject(
            SealedCapturePart(url: corrupt, byteCount: part.byteCount, packetCount: part.packetCount),
            "a damaged PCAP header")
    }

    private static func sha256(_ bytes: Data) -> String {
        SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
    }

    private static func visibleFiles(in directory: URL) throws -> [URL] {
        try CaptureStorage.days(in: directory).flatMap(\.files)
    }

    private static func validateCaptureLibrary(in root: URL) throws {
        let documents = root.appendingPathComponent("shared-documents", isDirectory: true).standardizedFileURL
        let timeZone = TimeZone(identifier: "America/Los_Angeles")!
        let before = try Date.ISO8601FormatStyle().parse("2026-12-10T07:59:59Z")
        let after = before.addingTimeInterval(1)
        let firstDay = CaptureStorage.dayDirectory(for: before, in: documents, timeZone: timeZone)
        let nextDay = CaptureStorage.dayDirectory(for: after, in: documents, timeZone: timeZone)
        let legacy = documents.appendingPathComponent("Captures", isDirectory: true)
        let appFolders = [firstDay, nextDay, legacy]
        for folder in appFolders { try CaptureStorage.prepare(folder) }
        precondition(firstDay.lastPathComponent == "2026-12-09" && nextDay.lastPathComponent == "2026-12-10")

        let run = CaptureRunName(startedAt: before)
        let first = run.part(1, in: firstDay).deletingPathExtension().appendingPathExtension("pcap")
        let second = run.part(2, in: firstDay)
        let later = CaptureRunName(startedAt: after).part(1, in: nextDay)
        let old = CaptureRunName(startedAt: before).part(1, in: legacy)
        let unrelated = legacy.appendingPathComponent("notes.txt")
        let exportedCopy = documents.appendingPathComponent(first.lastPathComponent)
        for file in [first, second, later, old, unrelated, exportedCopy] { try PCAP.header.write(to: file) }
        try run.saveSummary(elapsed: 60, parts: 2, in: firstDay)

        var days = try CaptureStorage.days(in: documents, timeZone: timeZone)
        precondition(days.map(\.id) == ["2026-12-10", "2026-12-09"])
        precondition(Set(days[1].files) == [first, second, old])
        precondition(days[1].captures.contains { $0.duration == 60 && !$0.missingParts })

        try CaptureStorage.delete([first], in: documents)
        days = try CaptureStorage.days(in: documents, timeZone: timeZone)
        precondition(Set(days[1].files) == [second, old])
        precondition(days[1].captures.contains { $0.duration == 60 && $0.missingParts })
        precondition(days[0].files == [later])

        do {
            try CaptureStorage.deleteDay(days[1], in: documents, timeZone: timeZone)
            preconditionFailure("Bulk deletion accepted a day split between dated and legacy folders")
        } catch is CaptureError {}
        precondition(FileManager.default.fileExists(atPath: second.path))
        precondition(FileManager.default.fileExists(atPath: old.path))

        let beforeFilesChanged = days[1]
        try CaptureStorage.delete([old], in: documents)
        days = try CaptureStorage.days(in: documents, timeZone: timeZone)
        do {
            try CaptureStorage.deleteDay(beforeFilesChanged, in: documents, timeZone: timeZone)
            preconditionFailure("Bulk deletion accepted an out-of-date confirmation")
        } catch is CaptureError {}
        precondition(FileManager.default.fileExists(atPath: second.path))
        try CaptureStorage.deleteDay(days[1], in: documents, timeZone: timeZone)
        days = try CaptureStorage.days(in: documents, timeZone: timeZone)
        precondition(days.map(\.id) == ["2026-12-10"] && days[0].files == [later])
        precondition(!FileManager.default.fileExists(atPath: firstDay.path))
        precondition(FileManager.default.fileExists(atPath: unrelated.path))
        precondition(FileManager.default.fileExists(atPath: exportedCopy.path))

        // Finder exposes the dated directories independently at the shared root.
        let localCopy = root.appendingPathComponent("copied-day", isDirectory: true)
        try FileManager.default.copyItem(at: nextDay, to: localCopy)
        let copies = try FileManager.default.contentsOfDirectory(atPath: localCopy.path)
        precondition(copies == [later.lastPathComponent])
        try FileManager.default.removeItem(at: nextDay)
        days = try CaptureStorage.days(in: documents, timeZone: timeZone)
        precondition(days.isEmpty && FileManager.default.fileExists(atPath: localCopy.path))
    }

    private static func validateLegacyMigration(in root: URL) throws {
        let documents = root.appendingPathComponent("upgrade-documents", isDirectory: true).standardizedFileURL
        let legacy = documents.appendingPathComponent("Captures", isDirectory: true)
        let pacific = TimeZone(identifier: "America/Los_Angeles")!
        let start = try Date.ISO8601FormatStyle().parse("2026-12-10T07:59:50Z")
        let day = CaptureStorage.dayDirectory(for: start, in: documents, timeZone: pacific)
        try CaptureStorage.prepare(legacy)
        try CaptureStorage.prepare(day)

        let early = "hesai-2026-12-10T075950Z-A1B2C3D4"
        let oldFiles = ["\(early).pcap", "\(early).partial", "\(early).recovered.pcap"]
        for name in oldFiles {
            let file = legacy.appendingPathComponent(name)
            try PCAP.header.write(to: file)
            try FileManager.default.setAttributes([.modificationDate: start.addingTimeInterval(600)], ofItemAtPath: file.path)
        }
        let run = CaptureRunName(startedAt: start, mode: .udp)
        let first = run.part(1, in: day).deletingPathExtension().appendingPathExtension("pcap")
        let second = run.part(2, in: legacy)
        try PCAP.udpHeader.write(to: first)
        try PCAP.udpHeader.write(to: second)
        try run.saveSummary(elapsed: 650, parts: 2, in: legacy)
        // Simulate a restart after the summary and first part have already moved.
        try run.saveSummary(elapsed: 650, parts: 2, in: day)

        let conflict = day.appendingPathComponent(oldFiles[0])
        let conflictData = Data("different contents".utf8)
        try conflictData.write(to: conflict)
        do {
            try CaptureStorage.migrateLegacy(in: documents, timeZone: pacific)
            preconditionFailure("Migration failed to report a filename conflict")
        } catch is CaptureError {}
        let unchanged = try Data(contentsOf: conflict)
        precondition(unchanged == conflictData)
        precondition(FileManager.default.fileExists(atPath: legacy.appendingPathComponent(oldFiles[0]).path))
        for name in oldFiles.dropFirst() {
            precondition(FileManager.default.fileExists(atPath: day.appendingPathComponent(name).path))
        }
        let migrated = try CaptureStorage.days(in: documents, timeZone: pacific)
        let split = migrated.flatMap(\.captures).first { $0.duration == 650 }
        precondition(split?.files.map(\.lastPathComponent) == [first.lastPathComponent, second.lastPathComponent])
        precondition(split?.estimatedDuration == false && split?.missingParts == false)
        precondition(run.summary(in: legacy) == nil)

        try FileManager.default.removeItem(at: conflict)
        try CaptureStorage.migrateLegacy(in: documents, timeZone: pacific)
        try CaptureStorage.migrateLegacy(in: documents, timeZone: pacific)
        precondition(!FileManager.default.fileExists(atPath: legacy.path))
        let days = try CaptureStorage.days(in: documents, timeZone: pacific)
        precondition(days.map(\.id) == ["2026-12-09"])
        precondition(days[0].files.count == 5)
        for name in oldFiles {
            let contents = try Data(contentsOf: day.appendingPathComponent(name))
            precondition(contents == PCAP.header)
        }
    }

    static func send(_ packet: [UInt8], to destination: inout sockaddr_in, on peer: Int32) {
        let sent = withUnsafePointer(to: &destination) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { address in
                packet.withUnsafeBytes {
                    sendto(peer, $0.baseAddress, $0.count, 0, address, socklen_t(MemoryLayout<sockaddr_in>.size))
                }
            }
        }
        precondition(sent == packet.count, "sendto failed for \(packet.count)-byte datagram: \(String(cString: strerror(errno)))")
    }

    private static func validateFiles(in directory: URL, payload: [UInt8]) throws {
        var first = PCAP.header
        for _ in 0..<400 {
            PCAP.append(to: &first, payload: payload[...], seconds: 100, micros: 125_000,
                        source: 0, destination: 0, sourcePort: 2368, destinationPort: 2368)
        }
        // This prefix crosses two 256 KiB reads. Only the last payload crosses the second
        // boundary, so verification must hash its tail after reading the final packet header.
        let recordSize = PCAP.recordHeaderSize + PCAP.ethernetUDPHeaderSize + payload.count
        let largeCount = 396
        let large = first.prefix(PCAP.header.count + largeCount * recordSize)
        precondition(large.count > 512 * 1024 && large.count - recordSize < 512 * 1024)
        let sealed = directory.appendingPathComponent("sealed-large.pcap")
        try large.write(to: sealed)
        let seal = SealedCapturePart(url: sealed, byteCount: UInt64(large.count), packetCount: largeCount)
        let digest = try CaptureStorage.verify(seal)
        precondition(digest == sha256(large))
        var finalRecord = Data()
        PCAP.append(to: &finalRecord, payload: payload[...], seconds: 1_200, micros: 500_000,
                    source: 0, destination: 0, sourcePort: 2368, destinationPort: 2368)
        let complete = first + finalRecord
        let file = directory.appendingPathComponent("complete.pcap")
        try complete.write(to: file)
        let result = try PCAP.inspectExternal(file)
        precondition(result.format == .pcap && result.packetCount == 401 && !result.hasIncompleteTail)
        precondition(result.firstPacket == Date(timeIntervalSince1970: 100.125))
        precondition(result.lastPacket == Date(timeIntervalSince1970: 1_200.5))
        let bins = result.timeline.bins
        precondition(bins.count <= 120 && result.timeline.width > 1)
        precondition(bins.first?.count == 400 && bins.last?.count == 1 && bins.dropFirst().dropLast().allSatisfy { $0.rate == 0 })

        // A power interruption can land in either a packet header or its payload.
        for rememberedBytes in [7, 20, finalRecord.count] {
            let partial = directory.appendingPathComponent("hesai-torn-\(rememberedBytes).partial")
            try (first + finalRecord.prefix(rememberedBytes)).write(to: partial)
            let interrupted = try PCAP.inspect(partial)
            let isTorn = rememberedBytes < finalRecord.count
            precondition(interrupted.hasIncompleteTail == isTorn)
            let (recovered, summary) = try CaptureStorage.recover(partial)
            let data = try Data(contentsOf: recovered)
            precondition(!FileManager.default.fileExists(atPath: partial.path))
            precondition(data == (isTorn ? first : complete) && !summary.hasIncompleteTail)
            precondition((try! PCAP.inspect(recovered)).packetCount == (isTorn ? 400 : 401))
        }

        // Big-endian nanosecond PCAP from Files with a one-byte captured packet.
        let foreign = Data([
            0xa1, 0xb2, 0x3c, 0x4d, 0, 2, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0,
            0, 0, 0xff, 0xff, 0, 0, 0, 1,
            0, 0, 0, 10, 0x1d, 0xcd, 0x65, 0, 0, 0, 0, 1, 0, 0, 0, 8, 0xff,
        ])
        try foreign.write(to: file)
        let imported = try PCAP.inspect(file)
        precondition(imported.packetCount == 1 && imported.firstPacket == Date(timeIntervalSince1970: 10.5))
        var invalid = foreign
        invalid[24 + 11] = 9 // Captured length exceeds the original length.
        try invalid.write(to: file)
        do {
            _ = try PCAP.inspect(file)
            preconditionFailure("Invalid packet length accepted")
        } catch let error as CaptureError { precondition(error.localizedDescription.contains("Invalid packet header")) }
    }

    private static func validateAfterTermination(in directory: URL, payload: [UInt8], destination: inout sockaddr_in, peer: Int32) throws {
        let directory = directory.appendingPathComponent("process-death", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
        let checkpoint = directory.appendingPathComponent("checkpoint")
        let process = Process()
        process.executableURL = URL(fileURLWithPath: CommandLine.arguments[0])
        process.arguments = [directory.path]
        try process.run()
        defer {
            if process.isRunning {
                _ = kill(process.processIdentifier, SIGKILL)
                process.waitUntilExit()
            }
        }
        let deadline = DispatchTime.now() + .seconds(8)
        while !FileManager.default.fileExists(atPath: checkpoint.path) {
            guard process.isRunning, DispatchTime.now() < deadline else { throw CaptureError("Recorder child did not checkpoint a packet.") }
            send(payload, to: &destination, on: peer)
            Thread.sleep(forTimeInterval: 0.05)
        }
        precondition(kill(process.processIdentifier, SIGKILL) == 0)
        process.waitUntilExit()
        precondition(process.terminationReason == .uncaughtSignal && process.terminationStatus == SIGKILL)
        let files = try visibleFiles(in: directory)
        let partial = files.first { $0.pathExtension == "partial" }!
        let interrupted = CaptureLibraryEntry.group([partial])[0]
        precondition(interrupted.estimatedDuration && interrupted.isInterrupted && interrupted.duration != nil)
        let (recoveredURL, recovered) = try CaptureStorage.recover(partial)
        precondition(recovered.packetCount > 0 && !recovered.hasIncompleteTail)
        let restored = CaptureLibraryEntry.group([recoveredURL])[0]
        precondition(restored.id == interrupted.id && restored.estimatedDuration && !restored.isInterrupted)
    }
}

private final class CaptureTestClock {
    private let lock = NSLock()
    private var ticks: UInt64 = 0

    func now() -> UInt64 { lock.withLock { ticks } }

    func advance(by seconds: UInt64) {
        lock.withLock { ticks += seconds * 1_000_000_000 }
    }
}
