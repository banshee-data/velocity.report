import SwiftUI
import UIKit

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

    var body: some View {
        NavigationStack {
            Form {
                Section("Pandar40P capture") {
                    TextField("iPad wired IPv4 address", text: $ip)
                        .keyboardType(.numbersAndPunctuation)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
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
                            model.start(ip: ip.trimmingCharacters(in: .whitespaces), port: UInt16(clamping: port))
                        }
                            .disabled(ip.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                Section("Current run") {
                    LabeledContent("Point packets/s", value: model.stats.packetsPerSecond.formatted())
                    LabeledContent("Received / written", value: "\(model.stats.received) / \(model.stats.written)")
                    LabeledContent("Ignored datagrams", value: model.stats.ignored.formatted())
                    LabeledContent("Bytes written", value: model.stats.bytes.formatted())
                    LabeledContent(
                        "Forward sequence gaps",
                        value: model.stats.sequence.numbered == 0 ? "Unavailable" : model.stats.sequence.forwardGaps.formatted()
                    )
                    LabeledContent("Numbered packets", value: model.stats.sequence.numbered.formatted())
                    LabeledContent("Non-forward sequences", value: model.stats.sequence.nonForward.formatted())
                    if let error = model.error { Text(error).foregroundStyle(.red) }
                    if let url = model.saved {
                        ShareLink(item: url) { Label("Share saved PCAP", systemImage: "square.and.arrow.up") }
                    }
                }
                Section {
                    Text(BuildIdentity.label)
                        .font(.footnote.monospaced())
                        .textSelection(.enabled)
                } footer: {
                    Text("Capture stays on this iPad. Keep the app in the foreground. A saved file is not proof of zero packet loss.")
                }
            }
            .navigationTitle("velocity.report")
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { model.stop(interrupted: true) }
        }
    }
}

@MainActor
final class CaptureModel: ObservableObject {
    @Published private(set) var status = "Ready"
    @Published private(set) var busy = false
    @Published private(set) var finalising = false
    @Published private(set) var stats = CaptureStats()
    @Published private(set) var saved: URL?
    @Published private(set) var error: String?
    private var recorder: UDPRecorder?

    func start(ip: String, port: UInt16) {
        guard !busy else { return }
        guard let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else {
            error = "App Documents folder unavailable."
            return
        }
        busy = true
        finalising = false
        status = "Opening socket"
        saved = nil
        error = nil
        stats = CaptureStats()
        UIApplication.shared.isIdleTimerDisabled = true
        let recorder = UDPRecorder { [weak self] update in
            DispatchQueue.main.async { self?.apply(update) }
        }
        self.recorder = recorder
        recorder.start(ip: ip, port: port, directory: documents.appendingPathComponent("Captures", isDirectory: true))
    }

    func stop(interrupted: Bool = false) {
        guard busy, !finalising else { return }
        finalising = true
        status = "Finalising"
        recorder?.stop(interrupted: interrupted)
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
        case .finished(let stats, let url, let error):
            self.stats = stats
            self.stats.packetsPerSecond = 0
            self.error = error
            saved = error == nil ? url : nil
            status = error == nil ? "Saved · file closed" : "Incomplete"
            busy = false
            finalising = false
            UIApplication.shared.isIdleTimerDisabled = false
            recorder = nil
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
