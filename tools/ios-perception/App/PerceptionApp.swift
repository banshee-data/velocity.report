import SwiftUI
import UniformTypeIdentifiers

@main
struct PerceptionApp: App {
    var body: some Scene {
        WindowGroup { ReplayView() }
    }
}

private struct ReplayView: View {
    @State private var selecting = false
    @State private var inspecting = false
    @State private var name: String?
    @State private var summary: PCAPSummary?
    @State private var failure: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Button("Open capture…") { selecting = true }
                        .disabled(inspecting)
                } footer: {
                    Text("Open a PCAP or PCAPNG from Files. This build inspects the recording. Perception replay is pending iPhone validation.")
                }

                if let name {
                    Section("Recording") {
                        Text(name)
                        if inspecting { ProgressView("Reading capture…") }
                        if let summary {
                            LabeledContent("Format", value: summary.format.rawValue)
                            LabeledContent("Complete packets", value: summary.packetCount.formatted())
                            if summary.untimedPacketCount > 0 {
                                LabeledContent("Without timestamps", value: summary.untimedPacketCount.formatted())
                            }
                            if summary.hasIncompleteTail {
                                Text("Incomplete file ending. Only complete packet records are counted.")
                            }
                        }
                    }
                }
                if let failure { Text(failure).foregroundStyle(.red) }
            }
            .navigationTitle("LiDAR Perception")
            .fileImporter(isPresented: $selecting, allowedContentTypes: [.data]) { result in
                switch result {
                case .success(let url):
                    inspect(url)
                case .failure(let error):
                    if (error as NSError).domain == NSCocoaErrorDomain,
                       (error as NSError).code == NSUserCancelledError { return }
                    failure = error.localizedDescription
                }
            }
        }
    }

    private func inspect(_ url: URL) {
        name = url.lastPathComponent
        summary = nil
        failure = nil
        inspecting = true
        Task { @MainActor in
            do {
                summary = try await Task.detached(priority: .userInitiated) {
                    try PCAP.inspectExternal(url)
                }.value
            } catch {
                failure = error.localizedDescription
            }
            inspecting = false
        }
    }
}
