import Foundation

// Serialise coordinated reads away from the UI. The shared scanner checks the
// calling task for cancellation whenever it refills its file buffer.
actor ReplayCaptureReader {
    func inspect(_ url: URL) throws -> PCAPSummary {
        try Task.checkCancellation()
        return try PCAP.inspectExternal(url)
    }
}
