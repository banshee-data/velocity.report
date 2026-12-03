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
        return try PCAP.inspectExternal(url)
    }
}

struct CaptureLibraryRow: View {
    let capture: CaptureLibraryEntry

    var body: some View {
        Label {
            VStack(alignment: .leading, spacing: 3) {
                if let start = capture.runStart, capture.showsParts {
                    Text(start, format: .dateTime.year().month().day().hour().minute().second())
                } else if let first = capture.files.first {
                    Text(first.lastPathComponent)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
                if capture.runStart != nil { CaptureDuration(capture: capture) }
                if capture.missingParts { Text("Missing parts").font(.caption).foregroundStyle(.secondary) }
                if capture.isInterrupted { Text("Interrupted capture").font(.caption).foregroundStyle(.secondary) }
            }
        } icon: {
            Image(systemName: capture.isInterrupted || capture.missingParts ? "exclamationmark.triangle" : (capture.showsParts ? "doc.on.doc" : "doc"))
        }
    }
}

struct CaptureParts: View {
    let capture: CaptureLibraryEntry
    let notice: String?

    var body: some View {
        List {
            Section {
                CaptureDuration(capture: capture)
                if capture.missingParts { Label("Missing parts", systemImage: "exclamationmark.triangle") }
                if let notice { Text(notice).foregroundStyle(.secondary) }
            }
            Section("Files in recording order") {
                ForEach(capture.files, id: \.self) { url in
                    let file = CaptureFile(url: url)
                    NavigationLink(value: CaptureDestination.file(file)) {
                        VStack(alignment: .leading) {
                            if let part = CapturePartName(url: url) {
                                Text("Part \(part.number)")
                            }
                            Text(url.lastPathComponent).font(.caption).foregroundStyle(.secondary)
                            if file.isPartial { Text("Interrupted capture").font(.caption).foregroundStyle(.secondary) }
                        }
                    }
                }
            }
        }
        .navigationTitle("Capture parts")
    }
}

private struct CaptureDuration: View {
    let capture: CaptureLibraryEntry

    var body: some View {
        HStack {
            Text("\(capture.files.count) file\(capture.files.count == 1 ? "" : "s")")
            if let seconds = capture.duration {
                Text("·")
                Text(capture.estimatedDuration ? "About \(duration(seconds))" : duration(seconds))
            }
        }
        .font(.caption)
        .foregroundStyle(.secondary)
        .accessibilityElement(children: .combine)
    }

    private func duration(_ seconds: TimeInterval) -> String {
        let formatter = DateComponentsFormatter()
        formatter.allowedUnits = [.hour, .minute, .second]
        formatter.unitsStyle = .abbreviated
        formatter.zeroFormattingBehavior = .dropLeading
        return formatter.string(from: seconds.rounded(.up)) ?? ""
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

struct LivePacketChart: View {
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @State private var selectedTime: Date?
    let bins: [PacketMonitor.Bin]

    private let previewColor = Color.blue
    private let recordColor = Color.red

    var body: some View {
        if let first = bins.first, let last = bins.last {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 16) {
                    Label("Preview", systemImage: "circle.fill").foregroundStyle(previewColor)
                    Label("While recording", systemImage: "circle.fill").foregroundStyle(recordColor)
                }
                .font(.caption)
                chart(from: first, through: last)
            }
        } else {
            ContentUnavailableView("Waiting for UDP listener", systemImage: "waveform")
        }
    }

    private func chart(from first: PacketMonitor.Bin, through last: PacketMonitor.Bin) -> some View {
        let maxRate = bins.reduce(1.0) { max($0, $1.previewRate + $1.recordingRate) }
        return Chart {
            ForEach(bins) { bin in bars(for: bin) }
            if let selectedBin {
                RuleMark(x: .value("Selected interval", selectedBin.start))
                    .foregroundStyle(.secondary)
                    .annotation(position: .top) {
                        Text("\(selectedBin.counts.preview) preview · \(selectedBin.counts.recording) recording")
                            .font(.caption)
                            .padding(4)
                            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 4))
                    }
            }
        }
        .chartXScale(domain: first.start...last.end)
        .chartYScale(domain: 0.0...maxRate)
        .chartXSelection(value: $selectedTime)
        .chartXAxis { timeAxis(binWidth: first.width) }
        .chartXAxisLabel("Local time")
        .chartYAxisLabel("Packets/s")
        .accessibilityLabel("UDP packet arrival rate over time")
    }

    @ChartContentBuilder
    private func bars(for bin: PacketMonitor.Bin) -> some ChartContent {
        RectangleMark(
            xStart: .value("Start", bin.start), xEnd: .value("End", bin.end),
            yStart: .value("Baseline", 0.0), yEnd: .value("Preview packets/s", bin.previewRate)
        )
        .foregroundStyle(previewColor)
        RectangleMark(
            xStart: .value("Start", bin.start), xEnd: .value("End", bin.end),
            yStart: .value("Preview packets/s", bin.previewRate),
            yEnd: .value("Total packets/s", bin.previewRate + bin.recordingRate)
        )
        .foregroundStyle(recordColor)
    }

    private func timeAxis(binWidth: Int64) -> some AxisContent {
        AxisMarks(values: bins.map(\.start)) { value in
            AxisGridLine()
            AxisTick()
            if let time = value.as(Date.self), labels(time, binWidth: binWidth) {
                AxisValueLabel {
                    Text(time, format: .dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits).second(.twoDigits))
                        .monospacedDigit()
                }
            }
        }
    }

    private var selectedBin: PacketMonitor.Bin? {
        guard let selectedTime else { return nil }
        return bins.first { $0.start <= selectedTime && selectedTime < $0.end }
    }

    private func labels(_ time: Date, binWidth: Int64) -> Bool {
        let labelSpacing: Int64 = horizontalSizeClass == .compact ? 4 : 3
        return Int64(time.timeIntervalSince1970).isMultiple(of: binWidth * labelSpacing)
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
