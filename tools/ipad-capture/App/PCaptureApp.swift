import Network
import SwiftUI
import UIKit
import UniformTypeIdentifiers

@main
struct PCaptureApp: App {
    var body: some Scene {
        WindowGroup { CaptureScreen() }
    }
}

struct CaptureScreen: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @AppStorage("wiredIPv4") private var ip = ""
    @AppStorage("captureAddressSelection") private var addressSelection = CaptureAddress.automatic
    @AppStorage("pointPort") private var firstPort = Int(Pandar40P.reportPort)
    @AppStorage("listenerLastPort") private var lastPort = 0
    @AppStorage("captureDestinationPort") private var selectedPort = 0
    @AppStorage("captureSourceIPv4") private var sourceIPv4 = ""
    @AppStorage("capturePayloadMode") private var payloadMode = CapturePayloadMode.pandar40P
    @AppStorage("showCaptureStorage") private var showStorage = false
    @AppStorage("splitCaptureFiles") private var splitCaptureFiles = true
    @StateObject private var model = CaptureModel()
    @State private var filePicker = false
    @State private var pendingDayDeletion: CaptureLibraryDay?
    @State private var dayDeletionError: String?
    @State private var showingSettings = false
    @State private var showingPorts = false
    @State private var showingRecordingStream = false
    @State private var partExport: CapturePartExport?
    @State private var partExportResult: CaptureExportResult?
    @State private var discoveryWindow = DiscoveryWindow.fiveSeconds
    @State private var sizeFilter = PacketSizeFilter.all
    @FocusState private var editingAddress: Bool

    var body: some View {
        NavigationStack(path: $model.path) {
            dashboardNavigation
            .sheet(isPresented: $showingSettings) {
                NavigationStack {
                    Form {
                        Section {
                            Toggle("Split every five minutes", isOn: $splitCaptureFiles)
                                .accessibilityIdentifier("split-capture-files")
                        } footer: {
                            Text("When off, one file grows until you stop or reach the storage reserve. Opening or transferring very large files can hit memory or file-size limits.")
                        }
                    }
                    .navigationTitle("Capture settings")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Done") { showingSettings = false }
                        }
                    }
                }
            }
            .sheet(isPresented: $showingPorts) {
                ListeningPortsEditor(firstPort: firstPort, lastPort: lastPort, onApply: applyListeningRange)
            }
            .sheet(isPresented: $showingRecordingStream) {
                RecordingStreamEditor(
                    ports: model.stats.boundPorts,
                    destination: destinationPort,
                    singlePort: listeningRange?.ports.count == 1,
                    source: sourceIPv4,
                    mode: payloadMode
                ) { port, source, mode in
                    selectedPort = port
                    sourceIPv4 = source
                    payloadMode = mode
                }
            }
            .fullScreenCover(item: $partExport, onDismiss: {
                if partExportResult == nil { partExportResult = .cancelled }
            }) { request in
                CaptureExportPicker(sources: request.sources) { result in
                    partExportResult = result
                    partExport = nil
                }
                .ignoresSafeArea()
                .interactiveDismissDisabled()
            }
            .fileImporter(isPresented: $filePicker, allowedContentTypes: [.data]) { result in
                model.openFile(result)
            }
        }
        .task {
            model.refreshNetwork()
            model.refreshLibrary()
        }
        .onCaptureChange(of: endpoint, initial: true) { endpoint in
            model.select(endpoint)
        }
        .onCaptureChange(of: captureFilter, initial: true) { filter in
            model.setPreviewFilter(filter)
        }
        .onCaptureChange(of: scenePhase, initial: true) { phase in
            if phase == .background { model.setForeground(false) }
            if phase == .active {
                model.setForeground(true)
                model.refreshNetwork()
                model.refreshLibraryOnActivation()
            }
        }
        .onCaptureChange(of: model.path.isEmpty) { isAtLibrary in
            if isAtLibrary { model.refreshLibraryOnActivation() }
        }
        .onCaptureChange(of: model.stats.monitor.filters) { filters in
            if !filters.contains(sizeFilter) { sizeFilter = .all }
        }
    }

    private var dashboardNavigation: some View {
        dashboardLayout
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle(BuildIdentity.appName)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showingSettings = true } label: { Label("Capture settings", systemImage: "gearshape") }
                        .disabled(model.busy)
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { editingAddress = false }
                }
            }
            .navigationDestination(for: CaptureDestination.self, destination: captureDestination)
    }

    @ViewBuilder
    private func captureDestination(_ target: CaptureDestination) -> some View {
        switch target {
        case .file(let file):
            CaptureDetail(file: file, onRecovery: model.refreshLibrary) { url in
                model.deleteFile(url)
            }
        case .day(let id):
            dayDetails(id)
        case .run(let id, let notice):
            if let capture = model.captures.first(where: { $0.id == id }) {
                CaptureParts(capture: capture, notice: notice)
            } else if #available(iOS 17.0, *) {
                ContentUnavailableView("Capture unavailable", systemImage: "doc")
            } else {
                Label("Capture unavailable", systemImage: "doc").foregroundStyle(.secondary)
            }
        }
    }

    private var dashboardLayout: some View {
        GeometryReader { geometry in
            VStack(spacing: 0) {
                CaptureStageBanner(stage: captureStage)
                if geometry.size.width >= 750 && !dynamicTypeSize.isAccessibilitySize {
                    statusPanel
                        .frame(maxWidth: .infinity)
                        .padding(.horizontal, 20)
                        .padding(.vertical, 12)
                    HStack(spacing: 0) {
                        Form {
                            connectionSection
                            completedPartsSection
                            discoverySection
                            librarySection
                            buildSection
                        }
                        .frame(maxWidth: .infinity)
                        Form {
                            liveSection
                            storageSection
                            currentRunSection
                        }
                        .frame(maxWidth: .infinity)
                    }
                } else {
                    Form {
                        Section { statusPanel }
                        completedPartsSection
                        connectionSection
                        discoverySection
                        liveSection
                        storageSection
                        currentRunSection
                        librarySection
                        buildSection
                    }
                }
            }
            .background(Color(uiColor: .systemGroupedBackground))
        }
    }

    private var captureStage: CaptureStage {
        if model.finalising { return .saving }
        if model.busy { return model.stats.recordingStartedAt == nil ? .preparing : .recording }
        if model.activity?.notice != nil { return .interrupted }
        if model.message != nil || (model.canRetryPreview && !canStart) { return .attention }
        return canStart ? .armed : .waiting
    }

    private var statusNotice: String? {
        guard let interruption = model.activity?.notice else { return model.message }
        guard let message = model.message, message != interruption else { return interruption }
        return "\(interruption)\n\(message)"
    }

    private var statusPanel: some View {
        CaptureStatusPanel(
            stage: captureStage,
            detail: model.status,
            notice: statusNotice,
            beganAt: model.stats.recordingStartedAt,
            health: model.stats.health,
            canStart: canStart,
            start: {
                editingAddress = false
                partExportResult = nil
                model.start(splitFiles: splitCaptureFiles, filter: captureFilter, mode: payloadMode)
            },
            stop: { model.stop() },
            retry: model.canRetryPreview ? { model.retryPreview() } : nil
        )
    }

    @ViewBuilder
    private var completedPartsSection: some View {
        if !model.sealedParts.isEmpty {
            CaptureInProgressParts(parts: model.sealedParts, exportResult: partExportResult, onExport: copyParts)
        }
    }

    private func copyParts(_ parts: [InProgressCapturePart]) {
        guard !parts.isEmpty, parts.allSatisfy({ part in
            guard part.isVerified,
                FileManager.default.isReadableFile(atPath: part.sealed.url.path),
                let size = try? part.sealed.url.resourceValues(forKeys: [.fileSizeKey]).fileSize
            else { return false }
            return UInt64(exactly: size) == part.sealed.byteCount
        }) else {
            partExportResult = .unavailable
            return
        }
        partExportResult = nil
        partExport = CapturePartExport(sources: parts.map(\.sealed.url))
    }

    private var connectionSection: some View {
        Section {
            addressPicker
            Button {
                editingAddress = false
                showingPorts = true
            } label: {
                LabeledContent("Listen on UDP", value: listeningRange?.label ?? "Set ports")
            }
            .accessibilityIdentifier("listen-ports")
            .disabled(model.busy)
            if !model.stats.unavailablePorts.isEmpty {
                Text("Unavailable UDP ports \(model.stats.unavailablePorts.map(String.init).joined(separator: ", "))")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Button {
                editingAddress = false
                showingRecordingStream = true
            } label: {
                LabeledContent("Record from", value: streamSummary)
            }
            .accessibilityLabel("Record from")
            .accessibilityValue(streamSummary)
            .accessibilityIdentifier("recording-stream")
            .disabled(model.busy)
            LabeledContent("Packets to save", value: payloadMode.label)
        } header: {
            Text("UDP capture")
        } footer: {
            Text("Recordings save to Captures on this device. Keep the app in the foreground while recording.")
        }
    }

    private var currentRunSection: some View {
        Section("Current run") {
            LabeledContent("Packets/s", value: model.stats.packetsPerSecond.formatted())
            LabeledContent("Received / written", value: "\(model.stats.received) / \(model.stats.written)")
            LabeledContent("Checkpointed packets", value: model.stats.checkpointed.formatted())
            if model.stats.completedParts > 0 {
                LabeledContent("Files saved", value: model.stats.completedParts.formatted())
            }
            LabeledContent("Ignored datagrams", value: model.stats.ignored.formatted())
            if (model.runMode ?? payloadMode) == .pandar40P {
                LabeledContent(
                    "Estimated missing packets",
                    value: model.stats.sequence.numbered == 0 ? "Unavailable" : model.stats.sequence.missing.formatted()
                )
                LabeledContent(
                    "Forward sequence gaps",
                    value: model.stats.sequence.numbered == 0 ? "Unavailable" : model.stats.sequence.forwardGaps.formatted()
                )
                LabeledContent("Numbered packets", value: model.stats.sequence.numbered.formatted())
                LabeledContent("Non-forward sequences", value: model.stats.sequence.nonForward.formatted())
            }
            if model.stats.bufferCapacityBytes > 0 {
                receiptDiagnostics
            }
        }
    }

    private var receiptDiagnostics: some View {
        let stats = model.stats
        let timing = stats.timing
        return DisclosureGroup("Timing and buffer") {
            ProgressView(
                value: Double(stats.bufferedBytes), total: Double(stats.bufferCapacityBytes)
            ) {
                LabeledContent(
                    "Write buffer",
                    value: "\(storageSize(UInt64(stats.bufferedBytes))) / \(storageSize(UInt64(stats.bufferCapacityBytes)))"
                )
            }
            LabeledContent("Peak buffered", value: storageSize(UInt64(stats.peakBufferedBytes)))
            LabeledContent("Longest receive gap", value: milliseconds(timing.maxReceiveGap))
            LabeledContent("Longest socket delay", value: milliseconds(timing.maxDequeueDelay))
            LabeledContent("Arrival jitter", value: milliseconds(timing.jitter))
            LabeledContent("Kernel timestamps", value: timing.kernelPackets.formatted())
            LabeledContent("App timestamps", value: timing.fallbackPackets.formatted())
            Text("A receive gap can include quiet periods. Socket delay measures the wait from kernel arrival until the app reads a packet.")
                .font(.footnote).foregroundStyle(.secondary)
        }
        .accessibilityIdentifier("capture-timing")
    }

    private func milliseconds(_ seconds: TimeInterval?) -> String {
        guard let seconds else { return "—" }
        return (seconds * 1_000).formatted(.number.precision(.fractionLength(3))) + " ms"
    }

    private var librarySection: some View {
        Section {
            Button { filePicker = true } label: { Label("Open Capture from Files…", systemImage: "folder") }
            ForEach(model.days) { day in
                NavigationLink(value: CaptureDestination.day(day.id)) {
                    LabeledContent(day.id, value: day.files.count.formatted())
                }
                .accessibilityIdentifier("capture-day-\(day.id)")
            }
        } header: {
            Text("Captures")
        } footer: {
            if let error = model.migrationError { Text(error).foregroundStyle(.secondary) }
        }
        .disabled(model.busy)
    }

    private func dayDetails(_ id: String) -> some View {
        List {
            if let day = model.days.first(where: { $0.id == id }) {
                Section("Captures") {
                    ForEach(day.captures) { capture in
                        NavigationLink(value: destination(for: capture)) { CaptureLibraryRow(capture: capture) }
                    }
                }
                Section {
                    Button("Delete Day…", role: .destructive) { pendingDayDeletion = day }
                    if let dayDeletionError { Text(dayDeletionError).foregroundStyle(.red) }
                }
            } else {
                Text("No captures available for this day.").foregroundStyle(.secondary)
            }
        }
        .navigationTitle(id)
        .onAppear { dayDeletionError = nil }
        .alert(item: $pendingDayDeletion) { day in
            Alert(
                title: Text("Delete all captures for this day?"),
                message: Text("This permanently removes the recordings for \(day.id) from this device."),
                primaryButton: .destructive(Text("Delete Day")) { dayDeletionError = model.deleteDay(day) },
                secondaryButton: .cancel()
            )
        }
    }

    private var buildSection: some View {
        Section {
            Text(BuildIdentity.label)
                .font(.footnote.monospaced())
                .textSelection(.enabled)
        }
    }

    private func destination(for capture: CaptureLibraryEntry) -> CaptureDestination {
        if !capture.showsParts, let onlyFile = capture.files.first { return .file(CaptureFile(url: onlyFile)) }
        return .run(capture.id)
    }

    private var clientAddress: String? {
        CaptureAddress.resolve(addressSelection, manual: ip, interfaces: model.interfaces, wired: model.wiredInterfaces)
    }

    private var endpoint: CaptureEndpoint? {
        guard let clientAddress, let listeningRange else { return nil }
        return CaptureEndpoint(ip: clientAddress, ports: listeningRange)
    }

    private var listeningRange: CapturePortRange? {
        CapturePortRange(first: firstPort, last: lastPort == 0 ? nil : lastPort)
    }

    private var destinationPort: UInt16? {
        guard let ports = listeningRange?.ports else { return nil }
        if ports.lowerBound == ports.upperBound { return ports.lowerBound }
        guard let selected = UInt16(exactly: selectedPort), ports.contains(selected) else { return nil }
        return selected
    }

    private var captureFilter: CaptureFilter {
        CaptureFilter(port: destinationPort, source: CaptureAddress.numericIPv4(sourceIPv4))
    }

    private var canStart: Bool {
        guard model.previewReady, let port = destinationPort else { return false }
        return model.stats.boundPorts.contains(port) && (sourceIPv4.isEmpty || captureFilter.source != nil)
    }

    private var streamSummary: String {
        guard let destinationPort else { return "Choose a destination port" }
        let source = sourceIPv4.isEmpty ? "First matching sender" : sourceIPv4
        return "UDP \(destinationPort) · \(source)"
    }

    private func applyListeningRange(_ range: CapturePortRange) {
        let lower = range.ports.lowerBound
        let upper = range.ports.upperBound
        firstPort = Int(lower)
        lastPort = lower == upper ? 0 : Int(upper)
        if let selected = UInt16(exactly: selectedPort), !range.ports.contains(selected) {
            selectedPort = 0
        }
    }

    @ViewBuilder
    private var addressPicker: some View {
        Picker("Client IPv4", selection: $addressSelection) {
            Text("Automatic Ethernet").tag(CaptureAddress.automatic)
            ForEach(model.interfaces) { interface in
                let network = model.wiredInterfaces.contains(interface.name) ? "Ethernet \(interface.name)" : interface.name
                Text("\(interface.address) · \(network)").tag(interface.id)
            }
            if addressSelection != CaptureAddress.automatic, addressSelection != CaptureAddress.manual, clientAddress == nil {
                Text("Selected address unavailable").tag(addressSelection)
            }
            Text("Enter manually").tag(CaptureAddress.manual)
        }
        .disabled(model.busy)
        if addressSelection == CaptureAddress.manual {
            TextField("Wired IPv4 address", text: $ip)
                .keyboardType(.numbersAndPunctuation)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($editingAddress)
                .onSubmit { editingAddress = false }
                .disabled(model.busy)
        } else if let clientAddress, addressSelection == CaptureAddress.automatic {
            LabeledContent("Detected address", value: clientAddress)
        } else if clientAddress == nil {
            Button("Refresh Addresses") { model.refreshNetwork() }.disabled(model.busy)
            Text("Select the wired address from the list or enter it manually.")
                .font(.footnote).foregroundStyle(.secondary)
        }
    }

    private var discoverySection: some View {
        let streams = model.stats.discovery.streams(since: Date().addingTimeInterval(-discoveryWindow.seconds))
        return Section {
            Picker("Traffic activity", selection: $discoveryWindow) {
                ForEach(DiscoveryWindow.allCases, id: \.self) { window in
                    Text(window.label).tag(window)
                }
            }
            .pickerStyle(.segmented)
            .accessibilityIdentifier("discovery-window")
            if streams.isEmpty {
                Text("No UDP streams seen in this period.").foregroundStyle(.secondary)
            }
            ForEach(streams) { stream in
                let selected = captureFilter == CaptureFilter(port: stream.port, source: stream.source)
                Button {
                    editingAddress = false
                    selectedPort = Int(stream.port)
                    sourceIPv4 = stream.address
                } label: {
                    HStack {
                        LabeledContent(stream.address) {
                            VStack(alignment: .trailing, spacing: 2) {
                                Text("UDP \(String(stream.port))")
                                if let lastSeen = model.stats.discovery.lastSeen(stream) {
                                    Text(lastSeen.formatted(.relative(presentation: .numeric)))
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                        if selected { Image(systemName: "checkmark").foregroundStyle(Color.accentColor) }
                    }
                }
                .accessibilityAddTraits(selected ? .isSelected : [])
                .accessibilityIdentifier("observed-stream-\(stream.address)-\(stream.port)")
                .disabled(model.busy || !model.previewReady)
            }
        } header: {
            Text("Observed UDP streams")
        } footer: {
            Text("Shows traffic received on listening ports. Tap a stream to select its source and destination.")
        }
    }

    private var liveSection: some View {
        Section {
            Picker("UDP payload size", selection: $sizeFilter) {
                ForEach(model.stats.monitor.filters, id: \.self) { filter in
                    Text(filter.label).tag(filter)
                }
            }
            if let bytes = model.stats.monitor.lastPayloadBytes {
                LabeledContent("Latest UDP payload", value: "\(bytes.formatted()) B")
            }
            LiveCaptureGraph(feed: model.trafficFeed, filter: sizeFilter)
                .id(sizeFilter)
                .accessibilityIdentifier("live-arrival-rate")
        } header: {
            Text("Packet arrival rate")
        } footer: {
            Text("The chart shows matching UDP traffic over the last 5 seconds. Blank slots mark times when the app was not listening.")
        }
    }

    private var storageSection: some View {
        Section {
            DisclosureGroup("Storage", isExpanded: $showStorage) {
                LabeledContent("Available for recording", value: storageSize(model.stats.availableToRecordBytes))
                LabeledContent("Filesystem free space", value: storageSize(model.stats.fileSystemFreeBytes))
                LabeledContent("Capture size", value: storageSize(UInt64(model.stats.bytes)))
                LabeledContent("Space before cutoff", value: storageSize(model.stats.writableBytes))
                LabeledContent("Time to storage stop", value: timeToStop).monospacedDigit()
            }
            .accessibilityIdentifier("capture-storage")
        } footer: {
            if showStorage {
                Text("The system estimates the space available for recordings. The cutoff keeps 128 MiB in reserve.")
            }
        }
    }

    private func storageSize(_ bytes: UInt64?) -> String {
        guard let bytes else { return "—" }
        return ByteCountFormatter.string(fromByteCount: Int64(clamping: bytes), countStyle: .file)
    }

    private var timeToStop: String {
        guard let seconds = model.stats.timeToStop else { return model.busy ? "Measuring rate…" : "—" }
        let formatter = DateComponentsFormatter()
        formatter.allowedUnits = seconds < 3600 ? [.minute, .second] : [.hour, .minute]
        formatter.unitsStyle = .abbreviated
        return formatter.string(from: seconds.rounded(.up)) ?? "Unavailable"
    }
}

private extension View {
    @ViewBuilder
    func onCaptureChange<Value: Equatable>(
        of value: Value, initial: Bool = false, perform action: @escaping (Value) -> Void
    ) -> some View {
        if #available(iOS 17.0, *) {
            onChange(of: value, initial: initial) { _, current in action(current) }
        } else {
            onChange(of: value, perform: action)
                .onAppear {
                    if initial { action(value) }
                }
        }
    }
}

private struct CaptureEndpoint: Equatable {
    let ip: String
    let ports: CapturePortRange
}

private enum DiscoveryWindow: CaseIterable {
    case fiveSeconds
    case fiveMinutes

    var seconds: TimeInterval { self == .fiveSeconds ? 5 : CaptureDiscovery.retentionSeconds }
    var label: String { self == .fiveSeconds ? "Last 5 seconds" : "Last 5 minutes" }
}

private struct ListeningPortsEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State private var first: String
    @State private var last: String
    let onApply: (CapturePortRange) -> Void

    init(firstPort: Int, lastPort: Int, onApply: @escaping (CapturePortRange) -> Void) {
        _first = State(initialValue: String(firstPort))
        _last = State(initialValue: lastPort == 0 ? "" : String(lastPort))
        self.onApply = onApply
    }

    private var range: CapturePortRange? {
        guard let lower = Int(first.trimmingCharacters(in: .whitespacesAndNewlines)) else { return nil }
        let end = last.trimmingCharacters(in: .whitespacesAndNewlines)
        if end.isEmpty { return CapturePortRange(first: lower) }
        guard let upper = Int(end) else { return nil }
        return CapturePortRange(first: lower, last: upper)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("First UDP port", text: $first)
                        .keyboardType(.numberPad)
                        .accessibilityIdentifier("udp-listen-from")
                    TextField("Last UDP port (optional)", text: $last)
                        .keyboardType(.numberPad)
                        .accessibilityIdentifier("udp-listen-to")
                } footer: {
                    Text("Enter a port from 1 to 65535, or up to \(CapturePortRange.maximumPorts) consecutive ports. Leave the last port blank to listen on one port.")
                }
            }
            .navigationTitle("UDP listening ports")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Apply") {
                        guard let range else { return }
                        onApply(range)
                        dismiss()
                    }
                    .disabled(range == nil)
                }
            }
        }
    }
}

private struct RecordingStreamEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State private var destination: Int
    @State private var source: String
    @State private var mode: CapturePayloadMode
    let ports: [UInt16]
    let singlePort: Bool
    let onApply: (Int, String, CapturePayloadMode) -> Void

    init(
        ports: [UInt16], destination: UInt16?, singlePort: Bool, source: String,
        mode: CapturePayloadMode,
        onApply: @escaping (Int, String, CapturePayloadMode) -> Void
    ) {
        _destination = State(initialValue: Int(destination ?? 0))
        _source = State(initialValue: source)
        _mode = State(initialValue: mode)
        self.ports = ports
        self.singlePort = singlePort
        self.onApply = onApply
    }

    private var sourceAddress: String { source.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var sourceIsValid: Bool { sourceAddress.isEmpty || CaptureAddress.numericIPv4(sourceAddress) != nil }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if singlePort {
                        LabeledContent("Destination UDP port", value: String(destination))
                    } else {
                        Picker("Destination UDP port", selection: $destination) {
                            Text("Select a port").tag(0)
                            ForEach(ports, id: \.self) { port in
                                Text("UDP \(port)").tag(Int(port))
                            }
                            if destination != 0 && !ports.contains(where: { Int($0) == destination }) {
                                Text("UDP \(String(destination)) is unavailable").tag(destination)
                            }
                        }
                    }
                    TextField("Source IPv4 (optional)", text: $source)
                        .keyboardType(.numbersAndPunctuation)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Picker("Packets to save", selection: $mode) {
                        ForEach(CapturePayloadMode.allCases, id: \.self) { mode in
                            Text(mode.label).tag(mode)
                        }
                    }
                } footer: {
                    Text("Leave Source IPv4 blank to record the first matching sender on the selected destination port.")
                }
            }
            .navigationTitle("Recording stream")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Apply") {
                        onApply(destination, sourceAddress, mode)
                        dismiss()
                    }
                    .disabled(!sourceIsValid)
                }
            }
        }
    }
}

enum CaptureDestination: Hashable {
    case file(CaptureFile)
    case day(String)
    case run(String, notice: String? = nil)
}

@MainActor
final class CaptureModel: ObservableObject {
    @Published private(set) var status = "Ready"
    @Published private(set) var busy = false
    @Published private(set) var finalising = false
    @Published private(set) var previewReady = false
    @Published private(set) var canRetryPreview = false
    @Published private(set) var runMode: CapturePayloadMode?
    @Published private(set) var stats = CaptureStats()
    @Published private(set) var message: String?
    @Published private(set) var days: [CaptureLibraryDay] = []
    @Published private(set) var migrationError: String?
    var captures: [CaptureLibraryEntry] { days.flatMap(\.captures) }
    @Published private(set) var interfaces: [CaptureInterface] = []
    @Published private(set) var wiredInterfaces: Set<String> = []
    @Published private(set) var activity: CaptureActivity?
    @Published private(set) var sealedParts: [InProgressCapturePart] = []
    @Published var path: [CaptureDestination] = []
    let trafficFeed = CaptureTrafficFeed()
    private var recorder: UDPRecorder?
    private var recorderIdentity: (id: UUID, filter: CaptureFilter)?
    private var endpoint: CaptureEndpoint?
    private var boundEndpoint: CaptureEndpoint?
    private var previewFilter = CaptureFilter()
    private var foreground = false
    private var closingPreview = false
    private var verificationRun: UUID?
    private let verificationQueue: OperationQueue = {
        let queue = OperationQueue()
        queue.maxConcurrentOperationCount = 1
        queue.qualityOfService = .utility
        return queue
    }()
    private var backgroundTask: UIBackgroundTaskIdentifier = .invalid
    private let documents = URL.documentsDirectory
    private let ethernet = NWPathMonitor(requiredInterfaceType: .wiredEthernet)
    private let activityKey = "lastCaptureActivity"

    init() {
        if let stored = UserDefaults.standard.string(forKey: activityKey).flatMap(CaptureActivity.init(rawValue:)) {
            setActivity(stored.afterRelaunch)
        }
        ethernet.pathUpdateHandler = { [weak self] path in
            let wired = Set(path.availableInterfaces.filter { $0.type == .wiredEthernet }.map(\.name))
            DispatchQueue.main.async {
                self?.wiredInterfaces = wired
                self?.refreshNetwork()
            }
        }
        ethernet.start(queue: DispatchQueue(label: "report.velocity.capture-network"))
    }

    deinit {
        ethernet.cancel()
        verificationQueue.cancelAllOperations()
    }

    func refreshNetwork() { interfaces = CaptureInterface.localIPv4() }

    func refreshLibraryOnActivation() {
        guard !busy else { return }
        if path.isEmpty {
            do {
                try CaptureStorage.migrateLegacy(in: documents)
                migrationError = nil
            } catch {
                migrationError = "Could not organise all older recordings. \(error.localizedDescription)"
            }
        }
        refreshLibrary()
    }

    func refreshLibrary() {
        guard !busy else { return }
        do {
            days = try CaptureStorage.days(in: documents)
            stats.updateStorage(try? CaptureStorage.capacity(at: documents))
        } catch { message = "Could not read Captures: \(error.localizedDescription)" }
    }

    func deleteFile(_ url: URL) -> String? {
        let error = delete([url])
        if error == nil {
            if case .file = path.last { path.removeLast() }
            if case .run(let id, _) = path.last, !captures.contains(where: { $0.id == id }) { path.removeLast() }
            if case .day(let id) = path.last, !days.contains(where: { $0.id == id }) { path.removeLast() }
        }
        return error
    }

    func deleteDay(_ day: CaptureLibraryDay) -> String? {
        guard !busy else { return "Stop recording before deleting captures." }
        defer {
            refreshLibrary()
            if !days.contains(where: { $0.id == day.id }), path.last == .day(day.id) { path.removeLast() }
        }
        do {
            try CaptureStorage.deleteDay(day, in: documents)
            return nil
        } catch {
            return "Could not delete the day: \(error.localizedDescription)"
        }
    }

    private func delete(_ files: [URL]) -> String? {
        guard !busy else { return "Stop recording before deleting captures." }
        defer { refreshLibrary() }
        do {
            try CaptureStorage.delete(files, in: documents)
            return nil
        } catch {
            return "Could not delete captures: \(error.localizedDescription)"
        }
    }

    func openFile(_ result: Result<URL, Error>) {
        guard !busy else { return }
        switch result {
        case .success(let url): path = [.file(CaptureFile(url: url, external: true))]
        case .failure(let error): message = "Could not open file: \(error.localizedDescription)"
        }
    }

    fileprivate func select(_ endpoint: CaptureEndpoint?) {
        self.endpoint = endpoint
        updatePreview()
    }

    func setForeground(_ foreground: Bool) {
        self.foreground = foreground
        UIApplication.shared.isIdleTimerDisabled = foreground
        if !foreground && busy { stop(interrupted: true) }
        updatePreview()
    }

    func retryPreview() {
        guard !busy, !closingPreview else { return }
        if let recorder {
            closingPreview = true
            previewReady = false
            canRetryPreview = false
            recorder.stop()
        } else {
            updatePreview()
        }
    }

    func setPreviewFilter(_ filter: CaptureFilter) {
        guard filter != previewFilter else { return }
        previewFilter = filter
        guard !busy else { return }
        if !closingPreview, let recorder {
            recorderIdentity?.filter = filter
            recorder.setPreviewFilter(filter)
        } else {
            stats.monitor = PacketMonitor()
            trafficFeed.monitor = stats.monitor
        }
    }

    private func updatePreview() {
        guard !busy else { return }
        let desired = foreground ? endpoint : nil
        if let recorder {
            if boundEndpoint != desired && !closingPreview {
                closingPreview = true
                previewReady = false
                recorder.stop()
            }
            return
        }
        guard let desired else {
            canRetryPreview = false
            if foreground {
                status = "Choose a client IPv4 address and listening port"
                clearPreview()
                boundEndpoint = nil
            }
            return
        }
        if boundEndpoint != desired { clearPreview() }
        boundEndpoint = desired
        canRetryPreview = false
        status = "Opening UDP listener"
        let recorderID = UUID()
        let recorder = UDPRecorder(
            monitor: stats.monitor,
            discovery: stats.discovery,
            initialFilter: previewFilter,
            trafficReport: { [weak self] monitor in
                DispatchQueue.main.async {
                    guard let self, self.recorderIdentity?.id == recorderID, !self.closingPreview else { return }
                    self.trafficFeed.monitor = monitor
                }
            },
            sealedPartReport: { [weak self] part in
                DispatchQueue.main.async {
                    guard let self, self.recorderIdentity?.id == recorderID else { return }
                    self.verifyPart(part)
                }
            }
        ) { [weak self] update in
            DispatchQueue.main.async {
                guard let self, self.recorderIdentity?.id == recorderID else { return }
                self.apply(update)
            }
        }
        recorderIdentity = (id: recorderID, filter: previewFilter)
        self.recorder = recorder
        recorder.watch(ip: desired.ip, ports: desired.ports)
    }

    private func clearPreview() {
        stats.monitor = PacketMonitor()
        trafficFeed.monitor = stats.monitor
        stats.discovery = CaptureDiscovery()
        stats.boundPorts = []
        stats.unavailablePorts = []
    }

    func start(splitFiles: Bool, filter: CaptureFilter, mode: CapturePayloadMode) {
        guard !busy, previewReady, let recorder, let port = filter.port, stats.boundPorts.contains(port) else { return }
        busy = true
        verificationQueue.cancelAllOperations()
        verificationRun = UUID()
        sealedParts = []
        previewReady = false
        canRetryPreview = false
        finalising = false
        runMode = mode
        status = "Preparing capture"
        message = nil
        var runStats = CaptureStats(monitor: stats.monitor)
        runStats.discovery = stats.discovery
        runStats.boundPorts = stats.boundPorts
        runStats.unavailablePorts = stats.unavailablePorts
        stats = runStats
        setActivity(.recording)
        backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "Finish capture file") { [weak self] in
            self?.endBackgroundTask()
        }
        recorder.startRecording(in: documents, splitFiles: splitFiles, filter: filter, mode: mode)
    }

    private func verifyPart(_ part: SealedCapturePart) {
        guard busy, let run = verificationRun, !sealedParts.contains(where: { $0.id == part.id }) else { return }
        sealedParts.append(InProgressCapturePart(sealed: part))
        verificationQueue.addOperation { [weak self] in
            let result: CapturePartVerification
            do {
                result = .verified(try CaptureStorage.verify(part))
            } catch {
                result = .failed(error.localizedDescription)
            }
            DispatchQueue.main.async { [weak self] in
                guard let self, self.verificationRun == run,
                    let index = self.sealedParts.firstIndex(where: { $0.id == part.id })
                else { return }
                self.sealedParts[index].verification = result
            }
        }
    }

    func stop(interrupted: Bool = false) {
        guard busy, !finalising else { return }
        finalising = true
        status = "Finalising"
        if interrupted { setActivity(.background) }
        recorder?.stop(interrupted: interrupted)
    }

    private func setActivity(_ activity: CaptureActivity?) {
        self.activity = activity
        UserDefaults.standard.set(activity?.rawValue, forKey: activityKey)
    }

    private func endBackgroundTask() {
        guard backgroundTask != .invalid else { return }
        UIApplication.shared.endBackgroundTask(backgroundTask)
        backgroundTask = .invalid
    }

    private func apply(_ update: CaptureUpdate) {
        switch update {
        case .preview(let stats):
            guard !busy, !closingPreview else { return }
            self.stats.monitor = stats.monitor
            self.stats.discovery = stats.discovery
            self.stats.boundPorts = stats.boundPorts
            self.stats.unavailablePorts = stats.unavailablePorts
            previewReady = !stats.boundPorts.isEmpty
            canRetryPreview = !stats.unavailablePorts.isEmpty
            status = stats.monitor.hasRecentPackets ? "Receiving packets · preview" : "Listening · no recent packets"
        case .listening(let stats):
            self.stats = stats
            if !finalising { status = "Waiting for packets" }
        case .statistics(let stats):
            self.stats = stats
            if !finalising, stats.received > 0 {
                status = stats.health.isReceiving(at: Date()) ? "Recording" : "Recording · no recent packets"
            }
        case .finished(var stats, let url, let message):
            if recorderIdentity?.filter != previewFilter { stats.monitor = PacketMonitor() }
            recorder = nil
            recorderIdentity = nil
            previewReady = false
            trafficFeed.monitor = stats.monitor
            if !busy {
                self.stats.monitor = stats.monitor
                self.stats.discovery = stats.discovery
                let replacing = closingPreview
                closingPreview = false
                if replacing { updatePreview() }
                else {
                    self.stats.boundPorts = []
                    self.stats.unavailablePorts = stats.unavailablePorts
                    status = message ?? "UDP listener stopped"
                    canRetryPreview = foreground && endpoint != nil
                }
                return
            }
            self.stats = stats
            self.message = message
            if let url {
                let file = CaptureFile(url: url, notice: message)
                status = file.isPartial ? "Interrupted capture" : "Saved"
            } else {
                status = stats.received == 0 && stats.writableBytes != nil ? "No capture saved" : "Capture failed"
            }
            busy = false
            finalising = false
            if activity == .recording { setActivity(nil) }
            endBackgroundTask()
            refreshLibrary()
            if let url, UIApplication.shared.applicationState == .active {
                if let capture = captures.first(where: { $0.files.contains(url) }), capture.showsParts {
                    path = [.run(capture.id, notice: message)]
                } else {
                    path = [.file(CaptureFile(url: url, notice: message))]
                }
            }
            updatePreview()
        }
    }
}

enum BuildIdentity {
    static var appName: String { Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "p-Capture" }

    static var label: String {
        let info = Bundle.main.infoDictionary ?? [:]
        let version = info["VelocityRepoVersion"] as? String ?? "dev"
        let sha = info["VelocityGitSHA"] as? String ?? "unknown"
        let built = info["VelocityBuildUTC"] as? String ?? "unknown"
        let number = info["CFBundleVersion"] as? String ?? "0"
        return "\(version)+\(sha)+\(built) · build \(number)"
    }
}
