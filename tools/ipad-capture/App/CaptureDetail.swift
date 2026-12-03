import Charts
import SwiftUI
import UIKit

struct CaptureFile: Hashable, Identifiable, Sendable {
    let url: URL
    var external = false
    var notice: String? = nil

    var id: URL { url }
    var isPartial: Bool { !external && url.pathExtension == "partial" && url.lastPathComponent.hasPrefix("hesai-") }

    func inspect() throws -> PCAPSummary {
        if !external { return try PCAP.inspect(url, recorderFormatOnly: isPartial) }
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
}

struct CaptureDetail: View {
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @State var file: CaptureFile
    let onRecovery: () -> Void
    @State private var summary: PCAPSummary?
    @State private var error: String?
    @State private var confirmRecovery = false
    @State private var recovering = false
    @State private var exporting = false
    @State private var exportResult: CaptureExportResult?

    var body: some View {
        Form {
            Section("File") {
                Text(file.url.lastPathComponent).textSelection(.enabled)
                if let notice = file.notice { Text(notice).foregroundStyle(.secondary) }
                if let summary {
                    LabeledContent("Validation", value: validation(summary))
                    LabeledContent("Packets", value: summary.packetCount.formatted()).monospacedDigit()
                    if summary.untimedPacketCount > 0 {
                        LabeledContent("Packets without timestamps", value: summary.untimedPacketCount.formatted())
                    }
                    if let first = summary.firstPacket, let last = summary.lastPacket {
                        timestampRow("First packet (UTC)", date: first)
                        timestampRow("Last packet (UTC)", date: last)
                    }
                    if !file.external && !file.isPartial && !summary.hasIncompleteTail {
                        Button {
                            guard FileManager.default.isReadableFile(atPath: file.url.path) else {
                                exportResult = .unavailable
                                return
                            }
                            exportResult = nil
                            exporting = true
                        } label: {
                            Label("Save a Copy to Files…", systemImage: "folder")
                        }
                        .accessibilityIdentifier("capture-export")
                        if let exportResult { Text(exportResult.message).foregroundStyle(.secondary) }
                        Text("You can also copy the original from Files → \(filesLocation) → \(BuildIdentity.appName) → Captures.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    if file.isPartial && summary.packetCount > 0 {
                        Button("Recover complete packets…") { confirmRecovery = true }.disabled(recovering)
                    }
                } else if error == nil {
                    ProgressView("Validating capture…")
                }
                if let error { Text(error).foregroundStyle(.red) }
                if recovering { ProgressView("Recovering PCAP…") }
            }
            if let summary, summary.timedPacketCount > 0 {
                Section {
                    PacketRateChart(timeline: summary.timeline).frame(height: 240)
                } header: {
                    Text("Packet arrival rate")
                } footer: {
                    Text("Timestamped packets per second, averaged over \(summary.timeline.width) s intervals.")
                }
            }
        }
        .navigationTitle("Capture details")
        .task { await validate() }
        .fullScreenCover(isPresented: $exporting, onDismiss: {
            if exportResult == nil { exportResult = .cancelled }
        }) {
            CaptureExportPicker(source: file.url) { result in
                exportResult = result
                exporting = false
            }
            .ignoresSafeArea()
            .interactiveDismissDisabled()
        }
        .confirmationDialog("Recover this recording?", isPresented: $confirmRecovery, titleVisibility: .visible) {
            Button("Recover complete packets") { Task { await recover() } }
        } message: {
            Text("The app will remove any unfinished final record and save the complete packets as a recovered PCAP.")
        }
    }

    private var filesLocation: String { UIDevice.current.userInterfaceIdiom == .pad ? "On My iPad" : "On My iPhone" }

    private func validation(_ summary: PCAPSummary) -> String {
        if summary.hasIncompleteTail { return summary.format == .pcapng ? "Incomplete final block" : "Incomplete final packet" }
        if file.isPartial { return "Interrupted · complete records" }
        return "Valid \(summary.format.rawValue)"
    }

    @ViewBuilder
    private func timestampRow(_ title: LocalizedStringKey, date: Date) -> some View {
        let value = date.formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true))
        if horizontalSizeClass == .compact || dynamicTypeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                Text(value).monospacedDigit().foregroundStyle(.secondary).textSelection(.enabled)
            }
            .accessibilityElement(children: .combine)
        } else {
            LabeledContent(title, value: value).monospacedDigit()
        }
    }

    private func validate() async {
        let file = self.file
        let read = Task.detached(priority: .userInitiated) { try file.inspect() }
        do {
            let summary = try await withTaskCancellationHandler { try await read.value } onCancel: { read.cancel() }
            if !Task.isCancelled { self.summary = summary }
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
    }

    private func recover() async {
        guard !recovering else { return }
        recovering = true
        error = nil
        defer {
            recovering = false
            onRecovery()
        }
        let url = file.url
        do {
            let (recovered, summary) = try await Task.detached(priority: .userInitiated) { try CaptureStorage.recover(url) }.value
            file = CaptureFile(url: recovered)
            self.summary = summary
        } catch { self.error = error.localizedDescription }
    }
}

struct PacketRateChart: View {
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    let timeline: PacketTimeline

    var body: some View {
        Chart(timeline.bins) { bin in
            BarMark(
                xStart: .value("From", bin.start), xEnd: .value("To", bin.end),
                y: .value("Packets per second", bin.rate)
            )
        }
        .chartXAxis { AxisMarks(values: .automatic(desiredCount: horizontalSizeClass == .compact ? 3 : 6)) }
        .chartXAxisLabel("Packet arrival time (UTC)")
        .chartYAxisLabel("Packets/s")
        .environment(\.timeZone, .gmt)
        .accessibilityLabel("Packet arrival rate over time")
    }
}

private enum CaptureExportResult {
    case copied, cancelled, failed, unavailable

    var message: String {
        switch self {
        case .copied: return "Copy saved. The original is in Captures."
        case .cancelled: return "Export cancelled. You can try again from Captures."
        case .failed: return "Files didn’t confirm the copy. The original is in Captures."
        case .unavailable: return "This capture is no longer readable. Check its location in Files."
        }
    }
}

private struct CaptureExportPicker: UIViewControllerRepresentable {
    let source: URL
    let finish: (CaptureExportResult) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(finish: finish) }

    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forExporting: [source], asCopy: true)
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ controller: UIDocumentPickerViewController, context: Context) {}

    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        let finish: (CaptureExportResult) -> Void

        init(finish: @escaping (CaptureExportResult) -> Void) { self.finish = finish }

        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            finish(urls.isEmpty ? .failed : .copied)
        }

        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish(.cancelled) }
    }
}
