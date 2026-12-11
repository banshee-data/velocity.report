import SwiftUI
import UniformTypeIdentifiers

struct RunComparisonPane: View {
    @ObservedObject var comparison: RunComparison
    @State private var showImporter = false
    let close: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Compare runs").font(.headline)
                Spacer()
                Button(action: close) { Image(systemName: "xmark") }.buttonStyle(.borderless)
                    .accessibilityLabel("Close comparison browser")
            }.padding()

            Divider()

            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("A · Active replay").font(.subheadline.weight(.semibold))
                        Text(comparison.baselineName ?? "Open a recording in Runs").font(.caption)
                            .foregroundStyle(.secondary).textSelection(.enabled)
                    }

                    Divider()

                    VStack(alignment: .leading, spacing: 6) {
                        Text("B · Local recording").font(.subheadline.weight(.semibold))
                        if let recording = comparison.recording {
                            Text(recording.name).font(.caption).textSelection(.enabled)
                            if let capture = recording.captureName, !capture.isEmpty {
                                detail("Capture file", capture)
                            }
                            if let build = recording.buildVersion {
                                let sha = recording.buildSHA.map { String($0.prefix(8)) } ?? ""
                                detail("Build", sha.isEmpty ? build : "\(build) · \(sha)")
                            }
                            if let config = recording.configHash, !config.isEmpty {
                                detail("Effective parameters", config)
                            }
                            let (duration, overflow) = recording.endNanos
                                .subtractingReportingOverflow(recording.startNanos)
                            if let rotations = recording.rotationCount, !overflow, duration >= 0 {
                                let seconds = (Double(duration) / 1e9).formatted(
                                    .number.precision(.fractionLength(1)))
                                detail(
                                    "Recorded coverage",
                                    "\(rotations.formatted()) rotations · \(seconds) s")
                            }
                        }
                        HStack {
                            Button(comparison.recording == nil ? "Open B Recording…" : "Replace B…")
                            { showImporter = true }.disabled(comparison.isOpening)
                            if comparison.recording != nil {
                                Button("Remove", action: comparison.removeRecording)
                            }
                            if comparison.isOpening { ProgressView().controlSize(.small) }
                        }
                        if let error = comparison.loadError {
                            Text(error).font(.caption).foregroundStyle(.secondary)
                        }
                    }

                    Divider()

                    VStack(alignment: .leading, spacing: 5) {
                        Text("Shared timeline").font(.subheadline.weight(.semibold))
                        frameStatus
                    }
                }.frame(maxWidth: .infinity, alignment: .leading).padding()
            }
        }.background(Color(nsColor: .controlBackgroundColor)).accessibilityIdentifier(
            "run-comparison-browser"
        ).fileImporter(isPresented: $showImporter, allowedContentTypes: [.folder]) { result in
            switch result {
            case .success(let url): comparison.open(url)
            case .failure(let error): comparison.reportOpeningError(error)
            }
        }
    }

    @ViewBuilder private var frameStatus: some View {
        if let rotation = comparison.baselineRotation {
            Text("Rotation \(rotation.frameID.formatted(.number.grouping(.never)))").font(
                .caption.monospacedDigit())
            if let result = comparison.result, result.rotation == rotation {
                Text(result.status).font(.caption).foregroundStyle(.secondary)
                    .accessibilityIdentifier("comparison-match-status")
                if let tracks = result.trackCount, let trails = result.trailCount {
                    Text("\(tracks) B tracks · \(trails) trails").font(.caption)
                }
            } else if comparison.recording != nil {
                Text("Reading B at the current rotation…").font(.caption).foregroundStyle(
                    .secondary)
            } else {
                Text("Choose the local VRLOG folder for B.").font(.caption).foregroundStyle(
                    .secondary)
            }
        } else {
            Text("Waiting for a rotation from A.").font(.caption).foregroundStyle(.secondary)
        }
    }

    private func detail(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.caption).textSelection(.enabled)
        }
    }
}
