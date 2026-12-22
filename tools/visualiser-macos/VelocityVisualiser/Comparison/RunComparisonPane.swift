import SwiftUI
import UniformTypeIdentifiers

struct RunComparisonPane: View {
    @ObservedObject var comparison: RunComparison
    private enum ImportTarget { case a, b }
    @State private var showImporter = false
    @State private var importTarget: ImportTarget = .b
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
                    Picker(
                        "Comparison tool",
                        selection: Binding(get: { comparison.mode }, set: comparison.setMode)
                    ) { ForEach(ComparisonMode.allCases) { Text($0.rawValue).tag($0) } }
                    .pickerStyle(.segmented).labelsHidden()

                    VStack(alignment: .leading, spacing: 4) {
                        Text("A · Active replay").font(.subheadline.weight(.semibold))
                        Text(comparison.baselineName ?? "Open a recording in Runs").font(.caption)
                            .foregroundStyle(.secondary).textSelection(.enabled)
                        if let state = comparison.evidence[.a] {
                            Text(state.label).font(.caption).foregroundStyle(.secondary)
                        }
                        if comparison.baselineRotation != nil {
                            Button("Open A Evidence…") { choose(.a) }
                        }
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
                            { choose(.b) }.disabled(comparison.isOpening)
                            if comparison.recording != nil {
                                Button("Remove", action: comparison.removeRecording)
                            }
                            if comparison.isOpening { ProgressView().controlSize(.small) }
                        }
                        if let state = comparison.evidence[.b] {
                            Text(state.label).font(.caption).foregroundStyle(.secondary)
                        }
                        if let error = comparison.loadError {
                            Text(error).font(.caption).foregroundStyle(.secondary)
                        }
                    }

                    Divider()

                    SplitReviewPane(comparison: comparison)
                    Divider()

                    if comparison.mode == .delta {
                        RunComparisonVariables(comparison: comparison)
                        Divider()
                    }

                    VStack(alignment: .leading, spacing: 5) {
                        Text("Shared timeline").font(.subheadline.weight(.semibold))
                        frameStatus
                    }
                }.frame(maxWidth: .infinity, alignment: .leading).padding()
            }
        }.background(Color(nsColor: .controlBackgroundColor)).accessibilityIdentifier(
            "run-comparison-browser"
        ).fileImporter(isPresented: $showImporter, allowedContentTypes: [.folder]) { result in
            switch (importTarget, result) {
            case (.a, .success(let url)): comparison.openBaselineEvidence(url)
            case (.a, .failure(let error)): comparison.reportBaselineEvidenceError(error)
            case (.b, .success(let url)): comparison.open(url)
            case (.b, .failure(let error)): comparison.reportOpeningError(error)
            }
        }
    }

    private func choose(_ target: ImportTarget) {
        importTarget = target
        showImporter = true
    }

    @ViewBuilder private var frameStatus: some View {
        if let rotation = comparison.baselineRotation {
            Text("Rotation \(rotation.frameID.formatted(.number.grouping(.never)))").font(
                .caption.monospacedDigit())
            if let result = comparison.result, result.rotation == rotation {
                Text(result.status).font(.caption).foregroundStyle(.secondary)
                    .accessibilityIdentifier("comparison-match-status")
                if let change = result.change {
                    if change.onlyA == 0, change.onlyB == 0 {
                        Text("Identical box and trail geometry").font(.caption.weight(.semibold))
                    }
                    Text(
                        "\(change.onlyA) A-only · \(change.onlyB) B-only · \(change.shared) shared segments"
                    ).font(.caption).monospacedDigit()
                } else if let tracks = result.trackCount, let trails = result.trailCount {
                    Text("\(tracks) B tracks · \(trails) trails").font(.caption)
                }
            } else if comparison.recording != nil {
                Text("Reading B at the current rotation…").font(.caption).foregroundStyle(
                    .secondary)
            } else {
                Text("Choose the local VRLOG folder for B.").font(.caption).foregroundStyle(
                    .secondary)
            }
            if let result = comparison.result, result.rotation == rotation, result.exactRotation,
                let event = comparison.events.first(where: { $0.time == rotation.timestampNanos })
            {
                Label(event.label, systemImage: "flag").font(.caption.weight(.semibold))
                Text(
                    "Reported instances · A \(event.aReports.map(String.init) ?? "unknown") · B \(event.bReports.map(String.init) ?? "unknown")"
                ).font(.caption).foregroundStyle(.secondary)
                Text("Shared-detection diagnostic").font(.caption).foregroundStyle(.secondary)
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
