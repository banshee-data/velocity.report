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

        var sequence = SequenceStats()
        let observations: [UInt32?] = [UInt32.max - 1, UInt32.max, 1, 0, 1, nil, 2]
        for value in observations {
            sequence.observe(value)
        }
        precondition(sequence.numbered == 6 && sequence.forwardGaps == 1 && sequence.nonForward == 2)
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
                precondition(stats.monitor.bins(interval: .five, filter: .all).allSatisfy { $0.recordingRate == 0 })
                listening.signal()
            case .statistics(let stats):
                if stats.received == payloads.count && stats.ignored == 1, let time = stats.timeToStop {
                    precondition(stats.checkpointed == payloads.count && time > 0)
                    let bins = stats.monitor.bins(interval: .five, filter: .bytes(Pandar40P.sequencedLength))
                    precondition(bins.reduce(0) { $0 + $1.counts.recording } == payloads.count)
                    precondition(stats.availableToRecordBytes! - stats.writableBytes! == CaptureStorage.reserveBytes)
                    observed.signal()
                }
            case .finished(let stats, let output, let error):
                precondition(error == nil, error ?? "")
                precondition(stats.written == payloads.count && stats.sequence.forwardGaps == 1)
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
        try validateSplit(in: directory, payloads: payloads, destination: &destination, peer: peer, splitFiles: true)
        try validateSplit(in: directory, payloads: payloads, destination: &destination, peer: peer, splitFiles: false)
        try validateFiles(in: directory, payload: payloads[0])
        try PCAPNGSmoke.validate(in: directory)
        try validateAfterTermination(in: directory, payload: payloads[0], destination: &destination, peer: peer)
        print("UDP preview, five-minute splitting, capture grouping, Pandar loopback, checkpoints, storage estimates and cutoff, background save, PCAP/PCAPNG validation, timeline and process-death recovery passed.")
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

        var timeline = PacketTimeline()
        precondition(timeline.isEmpty)
        timeline.add(seconds: 100, count: 0)
        timeline.add(seconds: 101)
        timeline.add(seconds: 103, count: 0)
        precondition(timeline.bins.map(\.count) == [0, 1, 0, 0])
        timeline.add(seconds: 1000, count: 0)
        precondition(timeline.width > 1 && timeline.bins.reduce(0) { $0 + $1.count } == 1)

        var monitor = PacketMonitor()
        monitor.advance(to: Date(timeIntervalSince1970: 100.25))
        monitor.observe(bytes: 1262, at: Date(timeIntervalSince1970: 104.9), recording: false)
        monitor.observe(bytes: 1262, at: Date(timeIntervalSince1970: 105), recording: true)
        monitor.observe(bytes: 4096, at: Date(timeIntervalSince1970: 105.1), recording: true)
        monitor.advance(to: Date(timeIntervalSince1970: 109))
        let five = monitor.bins(interval: .five, filter: .bytes(1262))
        precondition(five.suffix(2).map(\.id) == [100, 105])
        precondition(five.suffix(2).map(\.counts.preview) == [1, 0])
        precondition(five.suffix(2).map(\.counts.recording) == [0, 1])
        precondition(five.last?.recordingRate == 0.25)
        let ten = monitor.bins(interval: .ten, filter: .all)
        precondition(ten.last?.id == 100 && ten.last?.counts.preview == 1 && ten.last?.counts.recording == 2)
        precondition(monitor.filters.contains(.bytes(4096)))
        for size in 0..<20 { monitor.observe(bytes: size, at: Date(timeIntervalSince1970: 109), recording: false) }
        precondition(monitor.sizes.count == 16)
        precondition(monitor.bins(interval: .ten, filter: .other).last?.counts.preview == 7)
        monitor.advance(to: Date(timeIntervalSince1970: 240))
        precondition(monitor.bins(interval: .ten, filter: .all).allSatisfy { $0.previewRate == 0 && $0.recordingRate == 0 })
        precondition(!monitor.hasRecentPackets)

        let raw: UInt64 = 28_000_000_000
        let preferred = CaptureCapacity.resolve(importantUsageBytes: 512_000_000_000, fileSystemBytes: raw)
        precondition(preferred?.recordingBytes == 512_000_000_000 && preferred?.fileSystemBytes == raw)
        precondition(CaptureCapacity.resolve(importantUsageBytes: nil, fileSystemBytes: raw)?.recordingBytes == raw)
        precondition(CaptureCapacity.resolve(importantUsageBytes: -1, fileSystemBytes: raw)?.recordingBytes == raw)
        precondition(CaptureCapacity.resolve(importantUsageBytes: 0, fileSystemBytes: raw)?.recordingBytes == 0)
        precondition(CaptureCapacity.resolve(importantUsageBytes: 1_000, fileSystemBytes: nil)?.recordingBytes == 1_000)
        precondition(CaptureCapacity.resolve(importantUsageBytes: nil, fileSystemBytes: nil) == nil)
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
                let bins = stats.monitor.bins(interval: .five, filter: .all)
                if bins.reduce(0, { $0 + $1.counts.preview }) == 2 {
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
                let bins = stats.monitor.bins(interval: .ten, filter: .all)
                precondition(bins.reduce(0, { $0 + $1.counts.preview }) == 2)
                precondition(bins.reduce(0, { $0 + $1.counts.recording }) == 1)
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

    private static func validateSplit(
        in root: URL, payloads: [[UInt8]], destination: inout sockaddr_in, peer: Int32, splitFiles: Bool
    ) throws {
        let directory = root.appendingPathComponent(splitFiles ? "split" : "continuous")
        let clock = CaptureTestClock()
        let ready = DispatchSemaphore(value: 0)
        let first = DispatchSemaphore(value: 0)
        let remainder = DispatchSemaphore(value: 0)
        let closed = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        let recorder = UDPRecorder(uptime: { clock.now() }) { update in
            switch update {
            case .preview: preconditionFailure("Direct capture should not enter preview")
            case .listening: ready.signal()
            case .statistics(let stats):
                if stats.written == 1 { first.signal() }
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
        clock.advance(by: 1)
        for packet in payloads.dropFirst() { send(packet, to: &destination, on: peer) }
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
        let files = try visibleFiles(in: directory)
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
            let partial = run.part(3, in: directory)
            try Data(contentsOf: group.files[0]).write(to: partial)
            let recovered = try CaptureStorage.recover(partial).0
            precondition(CapturePartName(url: recovered)?.run.id == run.id)
            precondition(CapturePartName(url: recovered)?.number == 3)
        }
    }

    private static func visibleFiles(in directory: URL) throws -> [URL] {
        try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)
    }

    private static func send(_ packet: [UInt8], to destination: inout sockaddr_in, on peer: Int32) {
        let sent = withUnsafePointer(to: &destination) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { address in
                packet.withUnsafeBytes {
                    sendto(peer, $0.baseAddress, $0.count, 0, address, socklen_t(MemoryLayout<sockaddr_in>.size))
                }
            }
        }
        precondition(sent == packet.count)
    }

    private static func validateFiles(in directory: URL, payload: [UInt8]) throws {
        var first = PCAP.header
        for _ in 0..<400 {
            PCAP.append(to: &first, payload: payload[...], seconds: 100, micros: 125_000,
                        source: 0, destination: 0, sourcePort: 2368, destinationPort: 2368)
        }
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
        let files = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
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
