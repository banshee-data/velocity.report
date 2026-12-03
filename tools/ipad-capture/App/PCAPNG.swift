import Foundation

enum PCAPNG {
    static let sectionHeader: UInt32 = 0x0a0d_0d0a

    private enum Block: UInt32 {
        case interfaceDescription = 1
        case packet = 2
        case simplePacket = 3
        case enhancedPacket = 6
        case sectionHeader = 0x0a0d_0d0a

        var minimumLength: UInt64 {
            switch self {
            case .interfaceDescription: return 20
            case .packet, .enhancedPacket: return 32
            case .simplePacket: return 16
            case .sectionHeader: return 28
            }
        }
    }

    private struct Interface {
        let snapLength: UInt32
        var ticksPerSecond: Double = 1_000_000
        var offsetSeconds: Int64 = 0

        func timestamp(
            _ ticks: UInt64, at offset: UInt64
        ) throws -> (seconds: Int64, fraction: Double) {
            // Divide integer ticks before converting to Double so bins near second boundaries stay exact.
            let whole: UInt64
            let fraction: Double
            if let scale = UInt64(exactly: ticksPerSecond) {
                whole = ticks / scale
                fraction = Double(ticks % scale) / ticksPerSecond
            } else {
                whole = 0
                fraction = Double(ticks) / ticksPerSecond
            }

            let adjusted: Int64?
            if offsetSeconds < 0 && whole >= offsetSeconds.magnitude {
                adjusted = Int64(exactly: whole - offsetSeconds.magnitude)
            } else if let seconds = Int64(exactly: whole) {
                let addition = seconds.addingReportingOverflow(offsetSeconds)
                adjusted = addition.overflow ? nil : addition.partialValue
            } else {
                adjusted = nil
            }
            // The UTC detail rows and chart use calendar dates from year 1 through 9999.
            guard let adjusted, (-62_135_596_800...253_402_300_799).contains(adjusted) else {
                throw CaptureError(
                    "PCAPNG packet timestamp is outside the supported calendar range at byte \(offset)."
                )
            }
            return (adjusted, fraction)
        }
    }

    static func inspect(_ input: inout CaptureInput) throws -> PCAPSummary {
        var summary = PCAPSummary(format: .pcapng, fileLength: input.length, validLength: 0)
        var order = CaptureByteOrder.little
        var interfaces: [Interface] = []

        while input.length - summary.validLength >= 12 {
            let offset = summary.validLength
            let index = try input.index(at: offset, count: 12)
            let bytes = input.bytes
            let tag = order.integer(UInt32.self, in: bytes, at: index)
            let block = Block(rawValue: tag)
            // The section tag reads the same in either byte order. Each section establishes its own.
            if block == .sectionHeader {
                switch CaptureByteOrder.little.integer(UInt32.self, in: bytes, at: index + 8) {
                case 0x1a2b_3c4d: order = .little
                case 0x4d3c_2b1a: order = .big
                default: throw CaptureError("Invalid PCAPNG byte order at byte \(offset).")
                }
            }

            let length = UInt64(order.integer(UInt32.self, in: bytes, at: index + 4))
            guard length >= (block?.minimumLength ?? 12), length % 4 == 0 else {
                throw CaptureError("Invalid PCAPNG block length at byte \(offset).")
            }
            guard length <= input.length - offset else { break }
            let bodyEnd = offset + length - 4

            switch block {
            case .sectionHeader:
                let version = try input.index(at: offset + 12, count: 4)
                let major = order.integer(UInt16.self, in: input.bytes, at: version)
                let minor = order.integer(UInt16.self, in: input.bytes, at: version + 2)
                guard major == 1, minor == 0 || minor == 2 else {
                    throw CaptureError(
                        "Unsupported PCAPNG version \(major).\(minor) at byte \(offset).")
                }
                interfaces.removeAll(keepingCapacity: true)
                try readOptions(&input, from: offset + 24, to: bodyEnd, order: order)
            case .interfaceDescription:
                let index = try input.index(at: offset + 12, count: 4)
                var interface = Interface(
                    snapLength: order.integer(UInt32.self, in: input.bytes, at: index))
                try readOptions(&input, from: offset + 16, to: bodyEnd, order: order) {
                    code, length, offset, input in
                    switch code {
                    case 9:  // if_tsresol
                        guard length == 1 else {
                            throw CaptureError(
                                "Invalid PCAPNG timestamp resolution at byte \(offset).")
                        }
                        let index = try input.index(at: offset, count: 1)
                        let resolution = input.bytes[index]
                        interface.ticksPerSecond = pow(
                            resolution & 0x80 == 0 ? 10 : 2, Double(resolution & 0x7f))
                    case 14:  // if_tsoffset
                        guard length == 8 else {
                            throw CaptureError("Invalid PCAPNG timestamp offset at byte \(offset).")
                        }
                        let index = try input.index(at: offset, count: 8)
                        interface.offsetSeconds = order.integer(
                            Int64.self, in: input.bytes, at: index)
                    default: break
                    }
                }
                interfaces.append(interface)
            case .packet, .enhancedPacket:
                let index = try input.index(at: offset + 8, count: 20)
                let bytes = input.bytes
                let interfaceID =
                    block == .packet
                    ? Int(order.integer(UInt16.self, in: bytes, at: index))
                    : Int(order.integer(UInt32.self, in: bytes, at: index))
                guard interfaces.indices.contains(interfaceID) else {
                    throw CaptureError("Unknown PCAPNG packet interface at byte \(offset).")
                }
                let interface = interfaces[interfaceID]
                let high = order.integer(UInt32.self, in: bytes, at: index + 4)
                let low = order.integer(UInt32.self, in: bytes, at: index + 8)
                let captured = order.integer(UInt32.self, in: bytes, at: index + 12)
                let options = offset + 28 + padded(UInt64(captured))
                // PCAPNG allows original lengths from older captures that report a shorter wire length.
                guard options <= bodyEnd,
                    interface.snapLength == 0 || captured <= interface.snapLength
                else { throw CaptureError("Invalid PCAPNG packet length at byte \(offset).") }
                try readOptions(&input, from: options, to: bodyEnd, order: order)
                let time = try interface.timestamp(UInt64(high) << 32 | UInt64(low), at: offset)
                summary.addPacket(seconds: time.seconds, fraction: time.fraction)
            case .simplePacket:
                guard let interface = interfaces.first else {
                    throw CaptureError("Unknown PCAPNG packet interface at byte \(offset).")
                }
                let index = try input.index(at: offset + 8, count: 4)
                let original = order.integer(UInt32.self, in: input.bytes, at: index)
                let captured =
                    interface.snapLength == 0 ? original : min(original, interface.snapLength)
                guard offset + 12 + padded(UInt64(captured)) == bodyEnd else {
                    throw CaptureError("Invalid PCAPNG simple packet length at byte \(offset).")
                }
                summary.untimedPacketCount += 1
            case nil: break  // Metadata and unknown blocks have no packet count or timestamp to contribute.
            }

            let trailer = try input.index(at: bodyEnd, count: 4)
            guard UInt64(order.integer(UInt32.self, in: input.bytes, at: trailer)) == length else {
                throw CaptureError("PCAPNG block lengths disagree at byte \(offset).")
            }
            summary.validLength += length
        }
        guard summary.validLength != 0 else {
            throw CaptureError("The PCAPNG section header is incomplete.")
        }
        return summary
    }

    private static func padded(_ count: UInt64) -> UInt64 { (count + 3) & ~UInt64(3) }

    private static func readOptions(
        _ input: inout CaptureInput, from start: UInt64, to end: UInt64, order: CaptureByteOrder,
        option: ((UInt16, Int, UInt64, inout CaptureInput) throws -> Void)? = nil
    ) throws {
        var offset = start
        while offset < end {
            let index = try input.index(at: offset, count: 4)
            let code = order.integer(UInt16.self, in: input.bytes, at: index)
            let length = Int(order.integer(UInt16.self, in: input.bytes, at: index + 2))
            let value = offset + 4
            let next = value + padded(UInt64(length))
            guard next <= end, code != 0 || length == 0 else {
                throw CaptureError("Invalid PCAPNG option at byte \(offset).")
            }
            if code == 0 { return }
            try option?(code, length, value, &input)
            offset = next
        }
    }
}
