import Network
import SwiftUI
import UIKit
import UniformTypeIdentifiers

@main
struct VelocityReportApp: App {
    var body: some Scene {
        WindowGroup { CaptureScreen() }
    }
}

struct CaptureScreen: View {
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("wiredIPv4") private var ip = ""
    @AppStorage("captureAddressSelection") private var addressSelection = CaptureAddress.automatic
    @AppStorage("pointPort") private var port = Int(Pandar40P.reportPort)
    @AppStorage("showCaptureStorage") private var showStorage = false
    @AppStorage("splitCaptureFiles") private var splitCaptureFiles = true
    @StateObject private var model = CaptureModel()
    @State private var filePicker = false
    @State private var showingSettings = false
    @State private var packetInterval = PacketInterval.five
    @State private var sizeFilter = PacketSizeFilter.all
    @FocusState private var editingAddress: Bool

    var body: some View {
        NavigationStack(path: $model.path) {
            Form {
                Section {
                    addressPicker
                    Picker("UDP port", selection: $port) {
                        Text("2369 (velocity.report)").tag(Int(Pandar40P.reportPort))
                        Text("2368 (Hesai default)").tag(Int(Pandar40P.factoryPort))
                    }
                    .disabled(model.busy)
                    LabeledContent("Status", value: model.status)
                        .accessibilityIdentifier("capture-status")
                    if model.busy {
                        Button("Stop and save") { model.stop() }
                            .disabled(model.finalising)
                    } else {
                        Button("Start capture") {
                            editingAddress = false
                            model.start(splitFiles: splitCaptureFiles)
                        }
                        .disabled(!model.previewReady)
                        if model.canRetryPreview {
                            Button("Retry listener") { model.retryPreview() }
                        }
                    }
                    if let notice = model.activity?.notice {
                        Label(notice, systemImage: "exclamationmark.triangle")
                            .accessibilityIdentifier("capture-interruption")
                    }
                    if let message = model.message, message != model.activity?.notice {
                        Text(message).foregroundStyle(.secondary)
                    }
                } header: {
                    Text("Pandar40P capture")
                } footer: {
                    Text("Recordings save to Captures on this device. Keep the app in the foreground while recording.")
                }
                liveSection
                storageSection
                Section("Current run") {
                    LabeledContent("Point packets/s", value: model.stats.packetsPerSecond.formatted())
                    LabeledContent("Received / written", value: "\(model.stats.received) / \(model.stats.written)")
                    LabeledContent("Checkpointed packets", value: model.stats.checkpointed.formatted())
                    if model.stats.completedParts > 0 {
                        LabeledContent("Files saved", value: model.stats.completedParts.formatted())
                    }
                    LabeledContent("Ignored datagrams", value: model.stats.ignored.formatted())
                    LabeledContent(
                        "Forward sequence gaps",
                        value: model.stats.sequence.numbered == 0 ? "Unavailable" : model.stats.sequence.forwardGaps.formatted()
                    )
                    LabeledContent("Numbered packets", value: model.stats.sequence.numbered.formatted())
                    LabeledContent("Non-forward sequences", value: model.stats.sequence.nonForward.formatted())
                }
                Section("Captures") {
                    Button { filePicker = true } label: { Label("Open Capture from Files…", systemImage: "folder") }
                    ForEach(model.captures) { capture in
                        NavigationLink(value: destination(for: capture)) { CaptureLibraryRow(capture: capture) }
                    }
                }
                .disabled(model.busy)
                Section {
                    Text(BuildIdentity.label)
                        .font(.footnote.monospaced())
                        .textSelection(.enabled)
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle("velocity.report")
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
            .navigationDestination(for: CaptureDestination.self) { target in
                switch target {
                case .file(let file):
                    CaptureDetail(file: file, onRecovery: model.refreshLibrary)
                case .run(let id, let notice):
                    if let capture = model.captures.first(where: { $0.id == id }) {
                        CaptureParts(capture: capture, notice: notice)
                    } else {
                        ContentUnavailableView("Capture unavailable", systemImage: "doc")
                    }
                }
            }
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
            .fileImporter(isPresented: $filePicker, allowedContentTypes: [.data]) { result in
                model.openFile(result)
            }
        }
        .task {
            model.refreshNetwork()
            model.refreshLibrary()
        }
        .onChange(of: endpoint, initial: true) { _, endpoint in
            model.select(endpoint)
        }
        .onChange(of: scenePhase, initial: true) { _, phase in
            if phase == .background { model.setForeground(false) }
            if phase == .active {
                model.setForeground(true)
                model.refreshNetwork()
                model.refreshLibrary()
            }
        }
        .onChange(of: model.stats.monitor.filters) { _, filters in
            if !filters.contains(sizeFilter) { sizeFilter = .all }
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
        guard let clientAddress else { return nil }
        return CaptureEndpoint(ip: clientAddress, port: UInt16(clamping: port))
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

    private var liveSection: some View {
        Section {
            Picker("Interval", selection: $packetInterval) {
                ForEach(PacketInterval.allCases, id: \.self) { interval in
                    Text(interval.label).tag(interval)
                }
            }
            .pickerStyle(.segmented)
            .accessibilityIdentifier("packet-interval")
            Picker("UDP payload size", selection: $sizeFilter) {
                ForEach(model.stats.monitor.filters, id: \.self) { filter in
                    Text(filter.label).tag(filter)
                }
            }
            if let bytes = model.stats.monitor.lastPayloadBytes {
                LabeledContent("Latest UDP payload", value: "\(bytes.formatted()) B")
            }
            LivePacketChart(bins: model.stats.monitor.bins(interval: packetInterval, filter: sizeFilter))
                .frame(height: 170)
                .accessibilityIdentifier("live-arrival-rate")
        } header: {
            Text("Packet arrival rate")
        } footer: {
            Text("Destination UDP \(port.formatted(.number.grouping(.never))). Packet size filters this chart. Captures save valid Pandar40P point packets.")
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

private struct CaptureEndpoint: Equatable {
    let ip: String
    let port: UInt16
}

enum CaptureDestination: Hashable {
    case file(CaptureFile)
    case run(String, notice: String? = nil)
}

@MainActor
final class CaptureModel: ObservableObject {
    @Published private(set) var status = "Ready"
    @Published private(set) var busy = false
    @Published private(set) var finalising = false
    @Published private(set) var previewReady = false
    @Published private(set) var canRetryPreview = false
    @Published private(set) var stats = CaptureStats()
    @Published private(set) var message: String?
    @Published private(set) var captures: [CaptureLibraryEntry] = []
    @Published private(set) var interfaces: [CaptureInterface] = []
    @Published private(set) var wiredInterfaces: Set<String> = []
    @Published private(set) var activity: CaptureActivity?
    @Published var path: [CaptureDestination] = []
    private var recorder: UDPRecorder?
    private var endpoint: CaptureEndpoint?
    private var boundEndpoint: CaptureEndpoint?
    private var foreground = false
    private var closingPreview = false
    private var backgroundTask: UIBackgroundTaskIdentifier = .invalid
    private let directory = URL.documentsDirectory.appendingPathComponent("Captures", isDirectory: true)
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

    deinit { ethernet.cancel() }

    func refreshNetwork() { interfaces = CaptureInterface.localIPv4() }

    func refreshLibrary() {
        guard !busy else { return }
        do {
            try CaptureStorage.prepare(directory)
            let files = try FileManager.default.contentsOfDirectory(
                at: directory, includingPropertiesForKeys: [.contentModificationDateKey], options: .skipsHiddenFiles
            )
                .filter { ["pcap", "pcapng"].contains($0.pathExtension.lowercased()) || CaptureFile(url: $0).isPartial }
            captures = CaptureLibraryEntry.group(files)
            stats.updateStorage(try? CaptureStorage.capacity(at: directory))
        } catch { message = "Could not read Captures: \(error.localizedDescription)" }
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

    func retryPreview() { updatePreview() }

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
                status = "Select a client IPv4 address"
                stats.monitor = PacketMonitor()
                boundEndpoint = nil
            }
            return
        }
        if boundEndpoint != desired { stats.monitor = PacketMonitor() }
        boundEndpoint = desired
        canRetryPreview = false
        status = "Opening UDP listener"
        let recorder = UDPRecorder(monitor: stats.monitor) { [weak self] update in
            DispatchQueue.main.async { self?.apply(update) }
        }
        self.recorder = recorder
        recorder.watch(ip: desired.ip, port: desired.port)
    }

    func start(splitFiles: Bool) {
        guard !busy, previewReady, let recorder else { return }
        busy = true
        previewReady = false
        finalising = false
        status = "Preparing capture"
        message = nil
        stats = CaptureStats(monitor: stats.monitor)
        setActivity(.recording)
        backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "Finish capture file") { [weak self] in
            self?.endBackgroundTask()
        }
        recorder.startRecording(in: directory, splitFiles: splitFiles)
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
            previewReady = true
            status = stats.monitor.hasRecentPackets ? "Receiving packets · preview" : "Listening · no recent packets"
        case .listening(let stats):
            self.stats = stats
            if !finalising { status = "Waiting for packets" }
        case .statistics(let stats):
            self.stats = stats
            if !finalising, stats.received > 0 {
                status = stats.packetsPerSecond == 0 ? "Recording · no recent packets" : "Recording"
            }
        case .finished(let stats, let url, let message):
            recorder = nil
            previewReady = false
            if !busy {
                let replacing = closingPreview
                closingPreview = false
                if replacing { updatePreview() }
                else {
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
    static var appName: String { Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "velocity.report" }

    static var label: String {
        let info = Bundle.main.infoDictionary ?? [:]
        let version = info["VelocityRepoVersion"] as? String ?? "dev"
        let sha = info["VelocityGitSHA"] as? String ?? "unknown"
        let built = info["VelocityBuildUTC"] as? String ?? "unknown"
        let number = info["CFBundleVersion"] as? String ?? "0"
        return "\(version)+\(sha)+\(built) · build \(number)"
    }
}
