import CryptoKit
import Foundation

struct CaptureError: LocalizedError {
    let errorDescription: String?

    init(_ message: String) { errorDescription = message }
}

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
    private(set) var missing: UInt64 = 0
    private(set) var nonForward = 0
    private var last: UInt32?
    // Missing IDs in the 4096 positions immediately before the high-water
    // mark. The power-of-two ring also spans UInt32 sequence rollover.
    private static let window: UInt32 = 4096
    private var holes = [Bool](repeating: false, count: Int(window))

    mutating func observe(_ value: UInt32?) {
        guard let value else { return }
        numbered += 1
        if let last {
            let step = value &- last
            guard step > 0 && step < 0x8000_0000 else {
                nonForward += 1
                if step != 0, last &- value <= Self.window {
                    let slot = Int(value % Self.window)
                    if holes[slot] {
                        holes[slot] = false
                        missing -= 1
                    }
                }
                return
            }
            forwardGaps += UInt64(step - 1)
            missing += UInt64(step - 1)
            // The previous high-water ID was seen. All intervening IDs are
            // holes, and gaps older than the window remain in the estimate.
            for distance in 1...min(step, Self.window) {
                let slot = Int((value &- distance) % Self.window)
                let absent = distance < step
                if holes[slot] != absent { holes[slot] = absent }
            }
        }
        last = value
    }
}

enum PCAP {
    static let recordHeaderSize = 16
    static let ethernetUDPHeaderSize = 14 + 20 + 8
    static let maximumUDPPayload = Int(UInt16.max) - 20 - 8
    // Classic microsecond PCAP, LINKTYPE_ETHERNET. UDP payloads are unchanged;
    // the Ethernet addresses and IPv4 header are reconstructed for replay.
    static let header = Data([
        0xd4, 0xc3, 0xb2, 0xa1, 2, 0, 4, 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0, 0, 1, 0, 0, 0,
    ])
    // An Ethernet frame can exceed the IPv4 length field by its Ethernet header.
    static let udpHeader =
        Data(header.prefix(16))
        + Data(littleEndian(UInt32(ethernetUDPHeaderSize + maximumUDPPayload)))
        + Data(header.suffix(4))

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

enum CaptureFormat: String, Sendable {
    case pcap = "classic PCAP"
    case pcapng = "PCAPNG"
}

struct PCAPSummary: Sendable {
    let format: CaptureFormat
    var fileLength: UInt64
    var validLength: UInt64
    var firstPacket: Date?
    var lastPacket: Date?
    private(set) var timedPacketCount = 0
    var untimedPacketCount = 0
    var packetCount: Int { timedPacketCount + untimedPacketCount }
    var hasIncompleteTail: Bool { validLength < fileLength }
    private(set) var timeline = PacketTimeline()

    mutating func addPacket(seconds: Int64, fraction: Double) {
        let timestamp = Date(timeIntervalSince1970: Double(seconds) + fraction)
        if firstPacket == nil { firstPacket = timestamp }
        lastPacket = timestamp
        timedPacketCount += 1
        timeline.add(seconds: seconds)
    }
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
    private var latest = Int64.min
    var isEmpty: Bool { counts.isEmpty }

    mutating func add(seconds: Int64, count: Int = 1) {
        earliest = min(earliest, seconds)
        latest = max(latest, seconds)
        // Aligned bins combine without losing packets when a long capture needs coarser resolution.
        while binIndex(latest, width: width) - binIndex(earliest, width: width) >= 120 {
            var combined: [Int64: Int] = [:]
            for (bin, count) in counts { combined[binIndex(bin, width: 2), default: 0] += count }
            counts = combined
            width *= 2
        }
        counts[binIndex(seconds, width: width), default: 0] += count
    }

    var bins: [Bin] {
        guard !counts.isEmpty else { return [] }
        return (binIndex(earliest, width: width)...binIndex(latest, width: width)).map {
            Bin(id: $0, width: width, count: counts[$0, default: 0])
        }
    }

    private func binIndex(_ seconds: Int64, width: Int64) -> Int64 {
        seconds / width - (seconds % width < 0 ? 1 : 0)
    }
}

enum CaptureByteOrder {
    case little, big

    func integer<T: FixedWidthInteger>(_ type: T.Type, in bytes: Data, at index: Int) -> T {
        let number = bytes.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: index, as: type) }
        return self == .little ? T(littleEndian: number) : T(bigEndian: number)
    }
}

/// Read the small headers and options needed for inspection. Sealed-file verification also hashes packet bytes.
struct CaptureInput {
    private static let chunkSize = 256 * 1024
    let file: FileHandle
    let length: UInt64
    private(set) var bytes = Data()
    private var start: UInt64 = 0
    private var hash: SHA256?
    private var hashedLength: UInt64 = 0

    init(_ file: FileHandle, hashesBytes: Bool = false) throws {
        self.file = file
        length = try file.seekToEnd()
        if hashesBytes { hash = SHA256() }
    }

    mutating func index(at offset: UInt64, count: Int) throws -> Int {
        guard offset <= length, UInt64(count) <= length - offset else {
            throw CaptureError("Incomplete capture data at byte \(offset).")
        }
        if offset < start || offset + UInt64(count) > start + UInt64(bytes.count) {
            try Task.checkCancellation()
            // In a recorder PCAP, the next header is at most one UDP frame away.
            // Continue from the last hashed byte if that jump would skip data.
            start = hash == nil ? offset : min(offset, hashedLength)
            try file.seek(toOffset: start)
            bytes = try file.read(upToCount: Int(min(UInt64(Self.chunkSize), length - start))) ?? Data()
            guard offset + UInt64(count) <= start + UInt64(bytes.count) else {
                throw CaptureError("The capture changed while reading.")
            }
            if hash != nil, hashedLength < start + UInt64(bytes.count) {
                hash?.update(data: bytes.dropFirst(Int(hashedLength - start)))
                hashedLength = start + UInt64(bytes.count)
            }
        }
        return Int(offset - start)
    }

    mutating func finishHash() throws -> String {
        try file.seek(toOffset: hashedLength)
        while hashedLength < length {
            try Task.checkCancellation()
            let chunk = try file.read(upToCount: Int(min(UInt64(Self.chunkSize), length - hashedLength))) ?? Data()
            guard !chunk.isEmpty else { throw CaptureError("The capture changed while reading.") }
            hash?.update(data: chunk)
            hashedLength += UInt64(chunk.count)
        }
        guard let digest = hash?.finalize() else { throw CaptureError("The capture hash was unavailable.") }
        return digest.map { String(format: "%02x", $0) }.joined()
    }
}

extension PCAP {
    static func inspectExternal(_ url: URL) throws -> PCAPSummary {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        // Use the coordinated URL once and keep only the summary after access ends.
        var coordinationError: NSError?
        var result: Result<PCAPSummary, Error>?
        NSFileCoordinator().coordinate(readingItemAt: url, options: .withoutChanges, error: &coordinationError) { readable in
            result = Result { try PCAP.inspect(readable) }
        }
        if let coordinationError { throw coordinationError }
        guard let result else { throw CaptureError("The file provider could not open this capture.") }
        return try result.get()
    }

    static func inspect(_ url: URL, recorderFormatOnly: Bool = false) throws -> PCAPSummary {
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        return try inspect(file, recorderFormatOnly: recorderFormatOnly)
    }

    static func inspect(_ file: FileHandle, recorderFormatOnly: Bool = false) throws -> PCAPSummary {
        var input = try CaptureInput(file)
        let result = try inspect(&input, recorderFormatOnly: recorderFormatOnly)
        guard try file.seekToEnd() == input.length else { throw CaptureError("The capture changed while reading.") }
        return result
    }

    static func verify(_ file: FileHandle, byteCount: UInt64, packetCount: Int) throws -> String {
        try Task.checkCancellation()
        var input = try CaptureInput(file, hashesBytes: true)
        guard input.length == byteCount else { throw CaptureError("The capture size differs from the recorded size.") }
        let result = try inspect(&input, recorderFormatOnly: true)
        guard !result.hasIncompleteTail else { throw CaptureError("The capture ends with an incomplete packet.") }
        guard packetCount > 0, result.packetCount == packetCount else {
            throw CaptureError("The capture packet count differs from the recorded count.")
        }
        let hash = try input.finishHash()
        guard try file.seekToEnd() == input.length else { throw CaptureError("The capture changed while reading.") }
        return hash
    }

    private static func inspect(_ input: inout CaptureInput, recorderFormatOnly: Bool) throws -> PCAPSummary {
        let index = try input.index(at: 0, count: 4)
        let magic = CaptureByteOrder.little.integer(UInt32.self, in: input.bytes, at: index)
        if magic == PCAPNG.sectionHeader, !recorderFormatOnly {
            return try PCAPNG.inspect(&input)
        }
        return try inspectClassic(&input, magic: magic, recorderFormatOnly: recorderFormatOnly)
    }

    private static func inspectClassic(_ input: inout CaptureInput, magic: UInt32, recorderFormatOnly: Bool) throws -> PCAPSummary {
        guard input.length >= UInt64(header.count) else {
            throw CaptureError("The PCAP file header is incomplete.")
        }
        let headerIndex = try input.index(at: 0, count: header.count)
        let bytes = input.bytes
        let fileHeader = bytes[headerIndex..<(headerIndex + header.count)]
        let requiresPandarLengths = recorderFormatOnly && fileHeader.elementsEqual(header)
        if recorderFormatOnly && !requiresPandarLengths && !fileHeader.elementsEqual(udpHeader) {
            throw CaptureError("This file does not have the recorder’s PCAP header.")
        }
        let order: CaptureByteOrder
        let fractionsPerSecond: UInt32
        switch magic {
        case 0xa1b2_c3d4: (order, fractionsPerSecond) = (.little, 1_000_000)
        case 0xd4c3_b2a1: (order, fractionsPerSecond) = (.big, 1_000_000)
        case 0xa1b2_3c4d: (order, fractionsPerSecond) = (.little, 1_000_000_000)
        case 0x4d3c_b2a1: (order, fractionsPerSecond) = (.big, 1_000_000_000)
        default: throw CaptureError("Unsupported format. Open a PCAP or PCAPNG file.")
        }
        let snapLength = order.integer(UInt32.self, in: bytes, at: headerIndex + 16)
        guard order.integer(UInt16.self, in: bytes, at: headerIndex + 4) == 2,
            order.integer(UInt16.self, in: bytes, at: headerIndex + 6) == 4,
            snapLength > 0
        else {
            throw CaptureError("The PCAP version or snapshot length is invalid.")
        }

        var result = PCAPSummary(format: .pcap, fileLength: input.length, validLength: UInt64(header.count))
        let recordHeaderLength = UInt64(recordHeaderSize)
        while input.length - result.validLength >= recordHeaderLength {
            let offset = result.validLength
            let index = try input.index(at: offset, count: recordHeaderSize)
            let seconds = order.integer(UInt32.self, in: input.bytes, at: index)
            let fraction = order.integer(UInt32.self, in: input.bytes, at: index + 4)
            let captured = order.integer(UInt32.self, in: input.bytes, at: index + 8)
            let original = order.integer(UInt32.self, in: input.bytes, at: index + 12)
            guard fraction < fractionsPerSecond, captured <= snapLength, captured <= original else {
                throw CaptureError("Invalid packet header at byte \(offset).")
            }
            if recorderFormatOnly {
                let payloadLength = Int(captured) - ethernetUDPHeaderSize
                let expectedLength = requiresPandarLengths
                    ? payloadLength == Pandar40P.payloadLength || payloadLength == Pandar40P.sequencedLength
                    : (0...maximumUDPPayload).contains(payloadLength)
                guard captured == original, expectedLength else {
                    throw CaptureError("Unexpected recorder packet length at byte \(offset).")
                }
            }
            let recordLength = recordHeaderLength + UInt64(captured)
            guard recordLength <= input.length - offset else { break }
            result.addPacket(seconds: Int64(seconds), fraction: Double(fraction) / Double(fractionsPerSecond))
            result.validLength += recordLength
        }
        return result
    }
}
