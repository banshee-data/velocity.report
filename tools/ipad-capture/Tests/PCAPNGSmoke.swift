import Foundation

enum PCAPNGSmoke {
    static func validate(in directory: URL) throws {
        let little = Section(order: .little)
        let big = Section(order: .big)
        let file = directory.appendingPathComponent("mixed.pcapng")

        var fixture = little.header()
        fixture += little.interface(snapLength: 4)
        fixture += little.interface(resolution: 9)
        fixture += little.packet(interface: 0, ticks: 5_125_000, comment: "Start")
        fixture += little.simplePacket(originalLength: 6, capturedLength: 4)
        fixture += little.block(0x1abc_def0, body: Data(repeating: 0, count: 256 * 1024))
        fixture += little.packet(interface: 1, ticks: 7_250_000_000)
        fixture += big.header(minor: 2)
        fixture += big.interface(resolution: 0x80 | 10, offset: -2)
        let lastBlock = big.packet(interface: 0, ticks: 1_536, obsolete: true)
        fixture += lastBlock

        try fixture.write(to: file)
        let validated = try PCAP.inspectExternal(file)
        precondition(validated.format == .pcapng && !validated.hasIncompleteTail)
        precondition(
            validated.packetCount == 4 && validated.timedPacketCount == 3
                && validated.untimedPacketCount == 1)
        precondition(validated.firstPacket == Date(timeIntervalSince1970: 5.125))
        precondition(validated.lastPacket == Date(timeIntervalSince1970: -0.5))
        let nonEmpty = validated.timeline.bins.filter { $0.count != 0 }.map(\.id)
        precondition(nonEmpty == [-1, 5, 7])

        try Data(fixture.dropLast(3)).write(to: file)
        let torn = try PCAP.inspect(file)
        precondition(
            torn.packetCount == 3 && torn.hasIncompleteTail
                && torn.validLength == UInt64(fixture.count - lastBlock.count))

        let initial = little.header() + little.interface(resolution: 9)
        let ticks: UInt64 = 1_700_000_000_999_999_999
        try (initial + little.packet(interface: 0, ticks: ticks)).write(to: file)
        let highResolution = try PCAP.inspect(file)
        precondition(highResolution.timeline.bins.map(\.id) == [1_700_000_000])

        try
            (little.header() + little.interface()
            + little.simplePacket(originalLength: 3, capturedLength: 3)).write(to: file)
        let untimed = try PCAP.inspect(file)
        precondition(
            untimed.packetCount == 1 && untimed.firstPacket == nil && untimed.timeline.bins.isEmpty)

        var badLength = little.packet(interface: 0, ticks: 1)
        badLength[20] = 32  // The claimed captured packet bytes would extend past the block.
        try expectError(initial + badLength, at: file, contains: "packet length")
        var badTrailer = fixture
        badTrailer[badTrailer.count - 1] ^= 1
        try expectError(badTrailer, at: file, contains: "block lengths disagree")
        try expectError(
            initial + big.header() + big.packet(interface: 0, ticks: 1), at: file,
            contains: "packet interface")
        try expectError(
            little.header()
                + little.block(
                    1,
                    body: Data(repeating: 0, count: 8) + little.int(UInt16(9))
                        + little.int(UInt16(1))), at: file, contains: "option")
        try expectError(little.header(minor: 1), at: file, contains: "version 1.1")

        let partial = directory.appendingPathComponent("hesai-imported.partial")
        try fixture.write(to: partial)
        do {
            _ = try CaptureStorage.recover(partial)
            preconditionFailure("A PCAPNG file went through classic recorder recovery")
        } catch let error as CaptureError {
            precondition(error.localizedDescription.contains("recorder’s PCAP header"))
        }
        let preserved = try Data(contentsOf: partial)
        precondition(preserved == fixture)
    }

    private static func expectError(_ data: Data, at file: URL, contains message: String) throws {
        try data.write(to: file)
        do {
            _ = try PCAP.inspect(file)
            preconditionFailure("Malformed PCAPNG was accepted")
        } catch let error as CaptureError {
            precondition(error.localizedDescription.contains(message))
        }
    }

    private struct Section {
        let order: CaptureByteOrder

        func int<T: FixedWidthInteger>(_ value: T) -> Data {
            let encoded = order == .little ? value.littleEndian : value.bigEndian
            return withUnsafeBytes(of: encoded) { Data($0) }
        }

        func block(_ type: UInt32, body: Data) -> Data {
            let size = UInt32(body.count + 12)
            precondition(size % 4 == 0)
            return int(type) + int(size) + body + int(size)
        }

        func header(minor: UInt16 = 0) -> Data {
            block(
                0x0a0d_0d0a,
                body: int(UInt32(0x1a2b_3c4d)) + int(UInt16(1)) + int(minor) + int(Int64(-1)))
        }

        func interface(
            snapLength: UInt32 = 0, resolution: UInt8? = nil, offset: Int64? = nil
        ) -> Data {
            var body = int(UInt16(1)) + int(UInt16(0)) + int(snapLength)
            if let resolution { body += option(9, with: Data([resolution])) }
            if let offset { body += option(14, with: int(offset)) }
            return block(1, body: body)
        }

        func packet(
            interface: UInt32, ticks: UInt64, comment: String? = nil, obsolete: Bool = false
        ) -> Data {
            var body = obsolete ? int(UInt16(interface)) + int(UInt16(0)) : int(interface)
            body += int(UInt32(ticks >> 32)) + int(UInt32(truncatingIfNeeded: ticks))
            body += int(UInt32(3)) + int(UInt32(24)) + padded(Data([1, 2, 3]))
            if let comment { body += option(1, with: Data(comment.utf8)) + int(UInt32(0)) }
            return block(obsolete ? 2 : 6, body: body)
        }

        func simplePacket(originalLength: UInt32, capturedLength: Int) -> Data {
            block(
                3, body: int(originalLength) + padded(Data(repeating: 0x42, count: capturedLength)))
        }

        private func option(_ type: UInt16, with value: Data) -> Data {
            int(type) + int(UInt16(value.count)) + padded(value)
        }

        private func padded(_ data: Data) -> Data {
            data + Data(repeating: 0, count: (4 - data.count % 4) % 4)
        }
    }
}
