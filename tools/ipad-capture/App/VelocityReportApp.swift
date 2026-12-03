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
    @StateObject private var model = CaptureModel()
    @State private var filePicker = false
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
                            guard let clientAddress else { return }
                            editingAddress = false
                            model.start(ip: clientAddress, port: UInt16(clamping: port))
                        }
                        .disabled(clientAddress == nil)
                    }
                    if let notice = model.activity?.notice {
                        Label(notice, systemImage: "exclamationmark.triangle")
                            .accessibilityIdentifier("capture-interruption")
                    }
                } header: {
                    Text("Pandar40P capture")
                } footer: {
                    Text("Recordings save to Captures on this device. Keep the app in the foreground while recording.")
                }
                storageSection
                if !model.stats.arrivalTimeline.isEmpty {
                    Section {
                        PacketRateChart(timeline: model.stats.arrivalTimeline)
                            .frame(height: 160)
                            .accessibilityIdentifier("live-arrival-rate")
                    } header: {
                        Text("Packet arrival rate")
                    } footer: {
                        Text("Accepted point packets per second, averaged over \(model.stats.arrivalTimeline.width) s intervals.")
                    }
                }
                Section("Current run") {
                    LabeledContent("Point packets/s", value: model.stats.packetsPerSecond.formatted())
                    LabeledContent("Received / written", value: "\(model.stats.received) / \(model.stats.written)")
                    LabeledContent("Checkpointed packets", value: model.stats.checkpointed.formatted())
                    LabeledContent("Ignored datagrams", value: model.stats.ignored.formatted())
                    LabeledContent(
                        "Forward sequence gaps",
                        value: model.stats.sequence.numbered == 0 ? "Unavailable" : model.stats.sequence.forwardGaps.formatted()
                    )
                    LabeledContent("Numbered packets", value: model.stats.sequence.numbered.formatted())
                    LabeledContent("Non-forward sequences", value: model.stats.sequence.nonForward.formatted())
                    if let message = model.message, message != model.activity?.notice { Text(message).foregroundStyle(.secondary) }
                }
                Section("Captures") {
                    Button { filePicker = true } label: { Label("Open Capture from Files…", systemImage: "folder") }
                    ForEach(model.files) { file in
                        NavigationLink(value: file) {
                            Label {
                                VStack(alignment: .leading) {
                                    Text(file.url.lastPathComponent)
                                    if file.isPartial { Text("Interrupted capture").font(.caption).foregroundStyle(.secondary) }
                                }
                            } icon: {
                                Image(systemName: file.isPartial ? "exclamationmark.triangle" : "doc")
                            }
                        }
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
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { editingAddress = false }
                }
            }
            .navigationDestination(for: CaptureFile.self) { file in
                CaptureDetail(file: file, onRecovery: model.refreshLibrary)
            }
            .fileImporter(isPresented: $filePicker, allowedContentTypes: [.data]) { result in
                model.openFile(result)
            }
        }
        .task {
            model.refreshNetwork()
            model.refreshLibrary()
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { model.stop(interrupted: true) }
            if phase == .active {
                model.refreshNetwork()
                model.refreshLibrary()
            }
        }
    }

    private var clientAddress: String? {
        CaptureAddress.resolve(addressSelection, manual: ip, interfaces: model.interfaces, wired: model.wiredInterfaces)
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

    private var storageSection: some View {
        Section {
            DisclosureGroup("Storage", isExpanded: $showStorage) {
                LabeledContent("Device free space", value: storageSize(model.stats.freeBytes))
                LabeledContent("Capture size", value: storageSize(UInt64(model.stats.bytes)))
                LabeledContent("Space before cutoff", value: storageSize(model.stats.writableBytes))
                LabeledContent("Time to storage stop", value: timeToStop).monospacedDigit()
            }
            .accessibilityIdentifier("capture-storage")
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

@MainActor
final class CaptureModel: ObservableObject {
    @Published private(set) var status = "Ready"
    @Published private(set) var busy = false
    @Published private(set) var finalising = false
    @Published private(set) var stats = CaptureStats()
    @Published private(set) var message: String?
    @Published private(set) var files: [CaptureFile] = []
    @Published private(set) var interfaces: [CaptureInterface] = []
    @Published private(set) var wiredInterfaces: Set<String> = []
    @Published private(set) var activity: CaptureActivity?
    @Published var path: [CaptureFile] = []
    private var recorder: UDPRecorder?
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
            files = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)
                .filter { ["pcap", "pcapng"].contains($0.pathExtension.lowercased()) || CaptureFile(url: $0).isPartial }
                .sorted { $0.lastPathComponent > $1.lastPathComponent }
                .map { CaptureFile(url: $0) }
            let available = try? CaptureStorage.capacity(at: directory)
            stats.freeBytes = available
            stats.writableBytes = available.map(CaptureStorage.usableBytes)
        } catch { message = "Could not read Captures: \(error.localizedDescription)" }
    }

    func openFile(_ result: Result<URL, Error>) {
        guard !busy else { return }
        switch result {
        case .success(let url): path = [CaptureFile(url: url, external: true)]
        case .failure(let error): message = "Could not open file: \(error.localizedDescription)"
        }
    }

    func start(ip: String, port: UInt16) {
        guard !busy else { return }
        busy = true
        finalising = false
        status = "Opening socket"
        message = nil
        stats = CaptureStats()
        setActivity(.recording)
        UIApplication.shared.isIdleTimerDisabled = true
        backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "Finish capture file") { [weak self] in
            self?.endBackgroundTask()
        }
        let recorder = UDPRecorder { [weak self] update in
            DispatchQueue.main.async { self?.apply(update) }
        }
        self.recorder = recorder
        recorder.start(ip: ip, port: port, directory: directory)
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
        case .listening(let stats):
            self.stats = stats
            if !finalising { status = "Waiting for packets" }
        case .statistics(let stats):
            self.stats = stats
            if !finalising, stats.received > 0 {
                status = stats.packetsPerSecond == 0 ? "Recording · no recent packets" : "Recording"
            }
        case .finished(let stats, let url, let message):
            self.stats = stats
            self.message = message
            if let url {
                let file = CaptureFile(url: url, notice: message)
                status = file.isPartial ? "Interrupted capture" : "Saved"
                if UIApplication.shared.applicationState == .active { path = [file] }
            } else {
                status = stats.received == 0 && stats.writableBytes != nil ? "No capture saved" : "Capture failed"
            }
            busy = false
            finalising = false
            if activity == .recording { setActivity(nil) }
            UIApplication.shared.isIdleTimerDisabled = false
            recorder = nil
            endBackgroundTask()
            refreshLibrary()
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
