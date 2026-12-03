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
        let frameSize = UInt32(14 + 20 + 8 + payload.count)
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
