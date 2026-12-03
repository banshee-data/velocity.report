import Foundation

enum Pandar40P {
    static let reportPort: UInt16 = 2369
    static let factoryPort: UInt16 = 2368
    static let payloadLength = 1262
    static let sequencedLength = 1266
    static let blockStride = 124
    static let blockCount = 10

    static func isPointPacket(_ buffer: [UInt8], count: Int) -> Bool {
        guard count == payloadLength || count == sequencedLength, buffer.count >= count else {
            return false
        }
        return (0..<blockCount).allSatisfy { block in
            let offset = block * blockStride
            return buffer[offset] == 0xff && buffer[offset + 1] == 0xee
        }
    }

    static func sequence(_ buffer: [UInt8], count: Int) -> UInt32? {
        guard count == sequencedLength, buffer.count >= count else { return nil }
        return (0..<4).reduce(UInt32(0)) { value, byte in
            value | (UInt32(buffer[payloadLength + byte]) << (8 * byte))
        }
    }
}

struct SequenceStats {
    private(set) var numbered = 0
    private(set) var forwardGaps: UInt64 = 0
    private(set) var nonForward = 0
    private var last: UInt32?

    mutating func observe(_ value: UInt32?) {
        guard let value else { return }
        numbered += 1
        if let last {
            let step = value &- last
            guard step > 0 && step < 0x8000_0000 else {
                nonForward += 1
                return
            }
            forwardGaps += UInt64(step - 1)
        }
        last = value
    }
}

enum PCAP {
    static let recordHeaderSize = 16
    static let ethernetUDPHeaderSize = 14 + 20 + 8
    // Classic microsecond PCAP, LINKTYPE_ETHERNET. UDP payloads are unchanged;
    // the Ethernet addresses and IPv4 header are reconstructed for replay.
    static let header = Data([
        0xd4, 0xc3, 0xb2, 0xa1, 2, 0, 4, 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0, 0, 1, 0, 0, 0,
    ])

    static func append(
        to batch: inout Data, payload: ArraySlice<UInt8>, seconds: UInt32, micros: UInt32,
        source: UInt32, destination: UInt32, sourcePort: UInt16, destinationPort: UInt16
    ) {
        let frameSize = UInt32(ethernetUDPHeaderSize + payload.count)
        for value in [seconds, micros, frameSize, frameSize] {
            batch.append(contentsOf: littleEndian(value))
        }
        batch.append(contentsOf: [2, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 1, 8, 0])

        let udpLength = UInt16(8 + payload.count)
        var ip: [UInt8] = [0x45, 0] + bigEndian(20 + udpLength)
        ip += [0, 0, 0, 0, 64, 17, 0, 0]
        ip += littleEndian(source.byteSwapped) + littleEndian(destination.byteSwapped)
        var sum: UInt32 = 0
        for offset in stride(from: 0, to: ip.count, by: 2) {
            sum += UInt32(ip[offset]) << 8 | UInt32(ip[offset + 1])
        }
        while sum > 0xffff { sum = (sum & 0xffff) + (sum >> 16) }
        let checksum = bigEndian(~UInt16(sum))
        ip[10] = checksum[0]
        ip[11] = checksum[1]
        batch.append(contentsOf: ip)
        batch.append(contentsOf: bigEndian(sourcePort))
        batch.append(contentsOf: bigEndian(destinationPort))
        batch.append(contentsOf: bigEndian(udpLength))
        batch.append(contentsOf: [0, 0]) // UDP checksum is optional for IPv4.
        batch.append(contentsOf: payload)
    }

    private static func littleEndian(_ value: UInt32) -> [UInt8] {
        (0..<4).map { UInt8(truncatingIfNeeded: value >> (8 * $0)) }
    }

    private static func bigEndian(_ value: UInt16) -> [UInt8] {
        [UInt8(value >> 8), UInt8(truncatingIfNeeded: value)]
    }
}

struct PCAPSummary: Sendable {
    var firstPacket: Date?
    var lastPacket: Date?
    var packetCount = 0
    var validLength = UInt64(PCAP.header.count)
    var fileLength: UInt64
    var hasIncompleteTail: Bool { validLength < fileLength }
    var timeline = PacketTimeline()
}

struct PacketTimeline: Sendable {
    struct Bin: Identifiable {
        let id: Int64
        let width: Int64
        let count: Int

        var start: Date { Date(timeIntervalSince1970: Double(id * width)) }
        var end: Date { start.addingTimeInterval(Double(width)) }
        var rate: Double { Double(count) / Double(width) }
    }

    private(set) var width: Int64 = 1
    private var counts: [Int64: Int] = [:]
    private var earliest = Int64.max
    private var latest: Int64 = 0

    mutating func add(seconds: UInt32) {
        let time = Int64(seconds)
        earliest = min(earliest, time)
        latest = max(latest, time)
        // Aligned bins combine without losing packets when a long capture needs coarser resolution.
        while latest / width - earliest / width >= 120 {
            var combined: [Int64: Int] = [:]
            for (bin, count) in counts { combined[bin / 2, default: 0] += count }
            counts = combined
            width *= 2
        }
        counts[time / width, default: 0] += 1
    }

    var bins: [Bin] {
        guard !counts.isEmpty else { return [] }
        return (earliest / width...latest / width).map { Bin(id: $0, width: width, count: counts[$0, default: 0]) }
    }
}

extension PCAP {
    static func inspect(_ url: URL) throws -> PCAPSummary {
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        return try inspect(file)
    }

    static func inspect(_ file: FileHandle, recorderFormatOnly: Bool = false) throws -> PCAPSummary {
        let size = try file.seekToEnd()
        try file.seek(toOffset: 0)
        guard let headerData = try file.read(upToCount: header.count), headerData.count == header.count else {
            throw CaptureError("The PCAP file header is incomplete.")
        }
        if recorderFormatOnly && headerData != header {
            throw CaptureError("This file does not have the recorder’s PCAP header.")
        }
        let littleEndian: Bool
        let fractionsPerSecond: UInt32
        switch Array(headerData.prefix(4)) {
        case [0xd4, 0xc3, 0xb2, 0xa1]: (littleEndian, fractionsPerSecond) = (true, 1_000_000)
        case [0xa1, 0xb2, 0xc3, 0xd4]: (littleEndian, fractionsPerSecond) = (false, 1_000_000)
        case [0x4d, 0x3c, 0xb2, 0xa1]: (littleEndian, fractionsPerSecond) = (true, 1_000_000_000)
        case [0xa1, 0xb2, 0x3c, 0x4d]: (littleEndian, fractionsPerSecond) = (false, 1_000_000_000)
        default: throw CaptureError("Unsupported format. Open a classic PCAP file.")
        }
        let version: [UInt8] = littleEndian ? [2, 0, 4, 0] : [0, 2, 0, 4]
        let snapLength = readWord(headerData, at: 16, littleEndian: littleEndian)
        guard headerData[4..<8].elementsEqual(version), snapLength > 0 else {
            throw CaptureError("The PCAP version or snapshot length is invalid.")
        }

        var result = PCAPSummary(fileLength: size)
        var chunkStart: UInt64 = 0
        var chunk = Data()
        let recordHeaderLength = UInt64(recordHeaderSize)
        while size - result.validLength >= recordHeaderLength {
            let offset = result.validLength
            if offset + recordHeaderLength > chunkStart + UInt64(chunk.count) {
                try Task.checkCancellation()
                try file.seek(toOffset: offset)
                chunk = try file.read(upToCount: 256 * 1024) ?? Data()
                chunkStart = offset
                guard chunk.count >= recordHeaderSize else { throw CaptureError("The PCAP changed while reading.") }
            }
            let index = Int(offset - chunkStart)
            let seconds = readWord(chunk, at: index, littleEndian: littleEndian)
            let fraction = readWord(chunk, at: index + 4, littleEndian: littleEndian)
            let captured = readWord(chunk, at: index + 8, littleEndian: littleEndian)
            let original = readWord(chunk, at: index + 12, littleEndian: littleEndian)
            guard fraction < fractionsPerSecond, captured <= snapLength, captured <= original else {
                throw CaptureError("Invalid packet header at byte \(offset).")
            }
            if recorderFormatOnly {
                let payloadLength = Int(captured) - ethernetUDPHeaderSize
                guard captured == original,
                    payloadLength == Pandar40P.payloadLength || payloadLength == Pandar40P.sequencedLength
                else { throw CaptureError("Unexpected recorder packet length at byte \(offset).") }
            }
            let recordLength = recordHeaderLength + UInt64(captured)
            guard recordLength <= size - offset else { break }
            let time = Date(timeIntervalSince1970: Double(seconds) + Double(fraction) / Double(fractionsPerSecond))
            if result.firstPacket == nil { result.firstPacket = time }
            result.lastPacket = time
            result.packetCount += 1
            result.timeline.add(seconds: seconds)
            result.validLength += recordLength
        }
        guard try file.seekToEnd() == size else { throw CaptureError("The PCAP changed while reading.") }
        return result
    }

    private static func readWord(_ data: Data, at index: Int, littleEndian: Bool) -> UInt32 {
        let a = UInt32(data[index])
        let b = UInt32(data[index + 1])
        let c = UInt32(data[index + 2])
        let d = UInt32(data[index + 3])
        return littleEndian ? (a | b << 8 | c << 16 | d << 24) : (a << 24 | b << 16 | c << 8 | d)
    }
}
