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
    @AppStorage("pointPort") private var port = Int(Pandar40P.reportPort)
    @StateObject private var model = CaptureModel()
    @State private var filePicker = false
    @FocusState private var editingAddress: Bool

    var body: some View {
        NavigationStack(path: $model.path) {
            Form {
                Section {
                    TextField("Wired IPv4 address", text: $ip)
                        .keyboardType(.numbersAndPunctuation)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($editingAddress)
                        .onSubmit { editingAddress = false }
                        .disabled(model.busy)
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
                            model.start(ip: ip.trimmingCharacters(in: .whitespaces), port: UInt16(clamping: port))
                        }
                            .disabled(ip.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                } header: {
                    Text("Pandar40P capture")
                } footer: {
                    Text("Recordings save to Captures on this device. Keep the app in the foreground while recording.")
                }
                Section("Current run") {
                    if model.busy {
                        LabeledContent("Time to storage stop", value: timeToStop)
                            .monospacedDigit()
                        if let bytes = model.stats.writableBytes {
                            LabeledContent("Space for this capture", value: ByteCountFormatter.string(fromByteCount: Int64(clamping: bytes), countStyle: .file))
                        }
                    }
                    LabeledContent("Point packets/s", value: model.stats.packetsPerSecond.formatted())
                    LabeledContent("Received / written", value: "\(model.stats.received) / \(model.stats.written)")
                    LabeledContent("Checkpointed packets", value: model.stats.checkpointed.formatted())
                    LabeledContent("Ignored datagrams", value: model.stats.ignored.formatted())
                    LabeledContent("Bytes written", value: model.stats.bytes.formatted())
                    LabeledContent(
                        "Forward sequence gaps",
                        value: model.stats.sequence.numbered == 0 ? "Unavailable" : model.stats.sequence.forwardGaps.formatted()
                    )
                    LabeledContent("Numbered packets", value: model.stats.sequence.numbered.formatted())
                    LabeledContent("Non-forward sequences", value: model.stats.sequence.nonForward.formatted())
                    if let message = model.message { Text(message).foregroundStyle(.secondary) }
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
        .task { model.refreshLibrary() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { model.stop(interrupted: true) }
            if phase == .active { model.refreshLibrary() }
        }
    }

    private var timeToStop: String {
        guard let seconds = model.stats.timeToStop else { return "Measuring rate…" }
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
    @Published var path: [CaptureFile] = []
    private var recorder: UDPRecorder?
    private var backgroundTask: UIBackgroundTaskIdentifier = .invalid
    private let directory = URL.documentsDirectory.appendingPathComponent("Captures", isDirectory: true)

    func refreshLibrary() {
        guard !busy else { return }
        do {
            try CaptureStorage.prepare(directory)
            files = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)
                .filter { ["pcap", "pcapng"].contains($0.pathExtension.lowercased()) || CaptureFile(url: $0).isPartial }
                .sorted { $0.lastPathComponent > $1.lastPathComponent }
                .map { CaptureFile(url: $0) }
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
        UIApplication.shared.isIdleTimerDisabled = true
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
        backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "Save capture") { [weak self] in
            DispatchQueue.main.async { self?.endBackgroundTask() }
        }
        recorder?.stop(interrupted: interrupted)
    }

    private func endBackgroundTask() {
        guard backgroundTask != .invalid else { return }
        UIApplication.shared.endBackgroundTask(backgroundTask)
        backgroundTask = .invalid
    }

    private func apply(_ update: CaptureUpdate) {
        switch update {
        case .listening:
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
            UIApplication.shared.isIdleTimerDisabled = false
            recorder = nil
            endBackgroundTask()
            refreshLibrary()
        }
    }
}

private enum BuildIdentity {
    static var label: String {
        let info = Bundle.main.infoDictionary ?? [:]
        let version = info["VelocityRepoVersion"] as? String ?? "dev"
        let sha = info["VelocityGitSHA"] as? String ?? "unknown"
        let built = info["VelocityBuildUTC"] as? String ?? "unknown"
        let number = info["CFBundleVersion"] as? String ?? "0"
        return "\(version)+\(sha)+\(built) · build \(number)"
    }
}
