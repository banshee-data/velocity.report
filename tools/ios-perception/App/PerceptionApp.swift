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
    @State private var pendingInspection: URL?
    @State private var reader = ReplayCaptureReader()
    @State private var name: String?
    @State private var summary: PCAPSummary?
    @State private var failure: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Button("Open capture…") { selecting = true }
                        .disabled(pendingInspection != nil)
                } footer: {
                    Text("Open a PCAP or PCAPNG from Files. This build inspects the recording. Perception replay is pending iPhone validation.")
                }

                if let name {
                    Section("Recording") {
                        Text(name)
                        if pendingInspection != nil {
                            ProgressView("Reading capture…")
                            Button("Cancel reading", role: .cancel) {
                                pendingInspection = nil
                                self.name = nil
                            }
                        }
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
                    name = url.lastPathComponent
                    failure = nil
                    summary = nil
                    pendingInspection = url
                case .failure(let error):
                    if (error as NSError).domain == NSCocoaErrorDomain,
                       (error as NSError).code == NSUserCancelledError { return }
                    failure = error.localizedDescription
                }
            }
            .task(id: pendingInspection) {
                guard let url = pendingInspection else { return }
                do {
                    let result = try await reader.inspect(url)
                    try Task.checkCancellation()
                    guard pendingInspection == url else { return }
                    summary = result
                } catch {
                    guard !Task.isCancelled, pendingInspection == url else { return }
                    failure = error.localizedDescription
                }
                pendingInspection = nil
            }
        }
    }
}
