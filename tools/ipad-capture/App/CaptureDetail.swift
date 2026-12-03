import Charts
import SwiftUI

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
                        ShareLink(item: file.url) {
                            Label(summary.format == .pcapng ? "Export PCAPNG…" : "Export PCAP…", systemImage: "square.and.arrow.up")
                        }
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
                    Chart(summary.timeline.bins) { bin in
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
                    .frame(height: 240)
                } header: {
                    Text("Packet arrival rate")
                } footer: {
                    Text("Timestamped packets per second, averaged over \(summary.timeline.width) s intervals.")
                }
            }
        }
        .navigationTitle("Capture details")
        .task { await validate() }
        .confirmationDialog("Recover this recording?", isPresented: $confirmRecovery, titleVisibility: .visible) {
            Button("Recover complete packets") { Task { await recover() } }
        } message: {
            Text("The app will remove any unfinished final record and save the complete packets as a recovered PCAP.")
        }
    }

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
