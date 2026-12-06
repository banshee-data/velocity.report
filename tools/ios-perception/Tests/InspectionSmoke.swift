import Foundation

@main
struct InspectionSmoke {
    static func main() async throws {
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString).appendingPathExtension("pcap")
        var capture = PCAP.header
        for second in 0...300 {
            PCAP.append(to: &capture, payload: [1], seconds: UInt32(second), micros: 0,
                        source: 0, destination: 0, sourcePort: 2369, destinationPort: 2369)
        }
        try capture.write(to: url)
        defer { try? FileManager.default.removeItem(at: url) }

        let reader = ReplayCaptureReader()
        let stopped = Task {
            withUnsafeCurrentTask { $0?.cancel() }
            return try await reader.inspect(url)
        }
        do {
            _ = try await stopped.value
            preconditionFailure("A cancelled read returned a summary")
        } catch is CancellationError {}

        let summary = try await reader.inspect(url)
        precondition(summary.packetCount == 301 && !summary.hasIncompleteTail)
        precondition(summary.firstPacket == Date(timeIntervalSince1970: 0))
        precondition(summary.lastPacket == Date(timeIntervalSince1970: 300))
        print("Cancelled inspection and subsequent five-minute capture-time range passed.")
    }
}
