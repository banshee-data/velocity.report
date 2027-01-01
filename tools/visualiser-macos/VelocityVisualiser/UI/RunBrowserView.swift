// RunBrowserView.swift
// UI for browsing and loading analysis runs.
//
// This view displays a list of available runs with VRLOG files
// and allows the user to load a run for replay and labelling.

import SwiftUI

private let runBrowserLogger = DevLogger(category: "RunBrowser")

private enum RunBrowserLayout {
    static let statusDotSize: CGFloat = 8
    static let runStatusSpacing: CGFloat = 4
    static let runWidth: CGFloat = 80
    static let dateWidth: CGFloat = 120
    // The clip is the group's header now, so the file takes its column.
    static let fileWidth: CGFloat = 260
    static let reviewWidth: CGFloat = 76
    static let framesWidth: CGFloat = 44
    static let durationWidth: CGFloat = 60
    static let tracksWidth: CGFloat = 50
    static let labelsWidth: CGFloat = 54
    static let rowInset = EdgeInsets(top: 0, leading: 24, bottom: 0, trailing: 24)
}

@available(macOS 15.0, *) @MainActor func loadRunForReplayAndUpdateAppState(
    runID: String, appState: AppState, runBrowserState: RunBrowserState,
    loadRunForReplay: @escaping @MainActor () async -> VRLogLoadResponse?
) async {
    // Attempt the load first — if the guard rejects it (e.g. already
    // loading), bail out without touching playback state.
    let loadResponse = await loadRunForReplay()
    guard loadResponse != nil else { return }

    // Whether Accumulate frames can collect from this VRLOG: only a run
    // recorded with full frames carries background in its frames.
    let run = runBrowserState.runs.first { $0.runId == runID }
    // Reset all per-site state only after a successful load. The previous
    // site's geometry and hint must never accompany a different recording.
    appState.enterRecordingSite(runID: runID, run: run, clips: runBrowserState.clips)
    // Its background is uploaded under the run's own name (its clip, else the
    // run id), never the site picker's, which may be another position.
    let clip = run?.clipId?.trimmingCharacters(in: .whitespaces) ?? ""
    appState.alignment.noteLoadedRun(
        fullFrames: run?.holdsFullFrames == true, captureRef: clip.isEmpty ? runID : clip,
        runID: runID)
    // Set currentRunID so labels route to run-track API
    appState.currentRunID = runID
    // enterSite clears the shared browser's previous selection too.
    runBrowserState.selectedRunID = runID
    await runBrowserState.primeTrackCache(runID: runID)
    // Restart the gRPC stream AFTER the VRLOG has loaded on the
    // server.  Doing this before the HTTP POST would disconnect
    // the client while the server starts broadcasting, causing
    // frames_sent=0 (frames lost before the new stream connects).
    appState.restartGRPCStream()
}

/// View for browsing and selecting analysis runs.
@available(macOS 15.0, *) struct RunBrowserView: View {
    @StateObject private var runBrowserState: RunBrowserState
    @EnvironmentObject var appState: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openWindow) private var openWindow
    /// The rows whose folded repeats are shown, by the lead run's ID.
    @State private var expandedFolds: Set<String> = []
    @State private var query = ""

    private var matchingRuns: [Run] {
        RunGrouping.search(runBrowserState.runs, query: query, clips: runBrowserState.clips)
    }

    init() { _runBrowserState = StateObject(wrappedValue: RunBrowserState()) }

    /// Inject a shared run-browser state instance for the production sheet or tests.
    init(state: RunBrowserState) { _runBrowserState = StateObject(wrappedValue: state) }

    var body: some View {
        VStack(spacing: 0) {
            // Header
            HStack {
                Text("Analysis Runs").font(.headline)
                if let opening = runBrowserState.openingReplay {
                    ProgressView().controlSize(.small)
                    Text("Opening \(opening.run.prefix(12))…")
                    Text(opening.started, style: .timer).monospacedDigit()
                }
                Spacer()
                Button(action: { Task { await runBrowserState.refresh() } }) {
                    Image(systemName: "arrow.clockwise")
                }.buttonStyle(.borderless).inert(runBrowserState.isLoading, hint: "Loading runs")
            }.padding()

            Divider()

            TextField("Find run ID, source file, clip or recorded site", text: $query)
                .textFieldStyle(.roundedBorder).padding(.horizontal).padding(.vertical, 8)
                .accessibilityLabel("Find a recording")
            if !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Text(
                    "\(matchingRuns.count) matching runs. File names do not establish a site binding."
                ).font(.caption).foregroundStyle(.secondary).padding(.bottom, 6)
            }

            // Content
            if runBrowserState.isLoading && runBrowserState.runs.isEmpty {
                Spacer()
                ProgressView("Loading runs...").padding()
                Spacer()
            } else if let error = runBrowserState.error {
                Spacer()
                VStack(spacing: 8) {
                    Image(systemName: "exclamationmark.triangle").font(.largeTitle).foregroundColor(
                        .orange)
                    Text(error).foregroundColor(.secondary).multilineTextAlignment(.center)
                    Button("Retry") { Task { await runBrowserState.refresh() } }
                }.padding()
                Spacer()
            } else if runBrowserState.runs.isEmpty {
                Spacer()
                VStack(spacing: 8) {
                    Image(systemName: "doc.text.magnifyingglass").font(.largeTitle).foregroundColor(
                        .secondary)
                    Text("No runs available").foregroundColor(.secondary)
                    Text("Complete an analysis run to see it here").font(.caption).foregroundColor(
                        .secondary)
                }.padding()
                Spacer()
            } else {
                // Sticky header outside ScrollView. Both header and rows
                // use the same horizontal padding constant for alignment.
                RunBrowserHeaderRow().padding(.top, 6).padding(.bottom, 4).padding(
                    .horizontal, RunBrowserLayout.rowInset.leading)

                Divider()

                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 0) {
                        ForEach(RunGrouping.groups(matchingRuns, clips: runBrowserState.clips)) {
                            group in
                            RunClipGroupHeader(group: group)
                            ForEach(group.rows) { row in
                                runRow(row.run)
                                if let label = row.foldLabel {
                                    // The open run is never hidden in a fold.
                                    let holdsOpenRun = row.folds(runBrowserState.selectedRunID)
                                    let expanded = holdsOpenRun || expandedFolds.contains(row.id)
                                    RunFoldToggle(label: label, isExpanded: expanded) {
                                        if expandedFolds.contains(row.id) {
                                            expandedFolds.remove(row.id)
                                        } else {
                                            expandedFolds.insert(row.id)
                                        }
                                    }.inert(holdsOpenRun, hint: "The open run is in this fold")
                                    if expanded { ForEach(row.folded) { run in runRow(run) } }
                                }
                            }
                        }
                    }
                }
            }

            Divider()

            // Footer
            HStack {
                if let selectedRunID = runBrowserState.selectedRunID {
                    // The loaded run's ID in full: this is the one an operator
                    // needs when locating its vrlog directory or passing it to
                    // an offline tool.
                    CopyableID(value: selectedRunID, label: "Loaded").foregroundColor(.secondary)
                        .lineLimit(1)
                    Spacer()
                    Button("Stop Replay") {
                        Task {
                            await runBrowserState.stopReplay()
                            await MainActor.run {
                                appState.setPlaybackMode(.live)
                                appState.currentRunID = nil
                            }
                        }
                    }.buttonStyle(.bordered)
                } else {
                    Text("Select a run to load for labelling").font(.caption).foregroundColor(
                        .secondary)
                    Spacer()
                }
                Button("Close") { dismiss() }.buttonStyle(.bordered)
            }.padding()
        }.frame(width: 760, height: 700).task { await runBrowserState.fetchRuns() }
    }

    /// A run's row: tapping it opens the run, or closes the sheet when it is
    /// the run already open.
    private func runRow(_ run: Run) -> some View {
        RunRowView(
            run: run, isSelected: runBrowserState.selectedRunID == run.runId,
            onReview: {
                Task {
                    guard run.hasVRLog else { return }
                    if appState.currentRunID != run.runId {
                        await loadRunForReplayAndUpdateAppState(
                            runID: run.runId, appState: appState, runBrowserState: runBrowserState
                        ) { await runBrowserState.loadRunForReplay(run.runId) }
                    }
                    guard appState.currentRunID == run.runId else { return }
                    dismiss()
                    openWindow(id: "following-review")
                    await appState.openFollowingReview(run.runId)
                }
            }
        ) {
            Task {
                if runBrowserState.selectedRunID == run.runId {
                    dismiss()
                    return
                }
                guard run.hasVRLog else { return }
                await loadRunForReplayAndUpdateAppState(
                    runID: run.runId, appState: appState, runBrowserState: runBrowserState
                ) { await runBrowserState.loadRunForReplay(run.runId) }
                if runBrowserState.selectedRunID == run.runId { dismiss() }
            }
        }
    }
}

/// A clip's header: its name, its site when known, and how many runs it has.
struct RunClipGroupHeader: View {
    let group: RunClipGroup

    var body: some View {
        HStack(spacing: 8) {
            Text(group.title).font(.subheadline.weight(.semibold)).lineLimit(1)
            if let site = group.site {
                Text(site).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer()
            Text(group.runCount == 1 ? "1 run" : "\(group.runCount) runs").font(.caption)
                .foregroundStyle(.secondary)
        }.padding(.top, 10).padding(.bottom, 3).padding(
            .horizontal, RunBrowserLayout.rowInset.leading
        ).frame(maxWidth: .infinity, alignment: .leading).background(Color.primary.opacity(0.04))
            .accessibilityAddTraits(.isHeader)
    }
}

/// The line under a row with folded repeats, which shows or hides them.
struct RunFoldToggle: View {
    let label: String
    let isExpanded: Bool
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            HStack(spacing: 4) {
                Image(systemName: isExpanded ? "chevron.down" : "chevron.right").font(.caption2)
                Text(label).font(.caption)
            }.foregroundStyle(.secondary)
        }.buttonStyle(.borderless).padding(.leading, RunBrowserLayout.rowInset.leading + 12)
            .padding(.vertical, 2).help(
                isExpanded
                    ? "Hide the repeats" : "Show the runs with the same capture and parameters")
    }
}

private struct RunBrowserHeaderRow: View {
    var body: some View {
        HStack(spacing: 0) {
            HStack(spacing: RunBrowserLayout.runStatusSpacing) {
                Color.clear.frame(
                    width: RunBrowserLayout.statusDotSize, height: RunBrowserLayout.statusDotSize)
                Text("Run")
            }.frame(width: RunBrowserLayout.runWidth, alignment: .leading)
            Text("Date").frame(width: RunBrowserLayout.dateWidth, alignment: .leading)
            Text("File").frame(width: RunBrowserLayout.fileWidth, alignment: .leading)
            Text("Frames").frame(width: RunBrowserLayout.framesWidth, alignment: .leading).help(
                "What the VRLOG holds: FG, foreground points only; Full, background and foreground in every frame"
            )
            Text("Duration").frame(width: RunBrowserLayout.durationWidth, alignment: .trailing)
            Text("Tracks").frame(width: RunBrowserLayout.tracksWidth, alignment: .trailing)
            Text("Labels").frame(width: RunBrowserLayout.labelsWidth, alignment: .center)
            Text("Review").frame(width: RunBrowserLayout.reviewWidth, alignment: .center)
        }.frame(maxWidth: .infinity, alignment: .leading).font(.caption).foregroundColor(.secondary)
    }
}

/// Row view for a single run — 7-column table layout; its clip is the group's.
@available(macOS 15.0, *) struct RunRowView: View {
    let run: Run
    let isSelected: Bool
    let onSelect: () -> Void
    let onReview: (() -> Void)?
    @State private var isHovered = false

    init(run: Run, isSelected: Bool, onReview: (() -> Void)? = nil, onSelect: @escaping () -> Void)
    {
        self.run = run
        self.isSelected = isSelected
        self.onReview = onReview
        self.onSelect = onSelect
    }

    private var rowBackground: Color {
        if isSelected { return Color.accentColor.opacity(0.1) }
        if isHovered, run.hasVRLog { return Color.primary.opacity(0.08) }
        return Color.clear
    }

    var body: some View {
        HStack(spacing: 0) {
            // Col 1: 0xfirst6uuid with status dot
            HStack(spacing: RunBrowserLayout.runStatusSpacing) {
                StatusDot(status: run.status)
                // The cell shows a prefix but copies the whole run ID, which
                // is the only form any tool accepts. Drag-selection stays off
                // here: the row's tap is what loads the run for replay, and a
                // selectable Text would swallow it.
                CopyableID(
                    value: run.runId, display: run.shortIdPrefix, label: "Run", selectable: false
                ).lineLimit(1)
            }.frame(width: RunBrowserLayout.runWidth, alignment: .leading)

            // Col 2: Date/time (space-padded for monospaced alignment)
            Text(run.formattedDate).font(.system(.caption, design: .monospaced)).frame(
                width: RunBrowserLayout.dateWidth, alignment: .leading
            ).lineLimit(1)

            // Col 3: the capture or recording the run read (source_name).
            Text(run.fileDisplay).font(.caption).frame(
                width: RunBrowserLayout.fileWidth, alignment: .leading
            ).lineLimit(1).truncationMode(.middle).help(run.sourcePath ?? run.fileDisplay)

            // Col 5: what the VRLOG's frames hold.
            Text(run.frameModeDisplay).font(.caption2.weight(.medium)).foregroundStyle(
                run.holdsFullFrames ? Color.accentColor : Color.secondary
            ).frame(width: RunBrowserLayout.framesWidth, alignment: .leading).help(
                run.holdsFullFrames
                    ? "Full frames: background and foreground in every frame"
                    : "Foreground points only")

            // Col 6: Duration mm:ss
            Text(runRowFormatDuration(run.durationSecs)).font(
                .system(.caption, design: .monospaced)
            ).frame(width: RunBrowserLayout.durationWidth, alignment: .trailing)

            // Col 7: Tracks count
            Text("\(run.totalTracks)").font(.system(.caption, design: .monospaced)).frame(
                width: RunBrowserLayout.tracksWidth, alignment: .trailing)

            // Col 8: Label rollup
            RunLabelRollupIcon(rollup: run.labelRollup).frame(
                width: RunBrowserLayout.labelsWidth, alignment: .center)
            Button("Following") {
                guard run.hasVRLog else { return }
                onReview?()
            }.buttonStyle(.borderless).inert(
                !run.hasVRLog || onReview == nil, hint: "Following review is unavailable"
            ).frame(width: RunBrowserLayout.reviewWidth).help(
                "Open this recording's following evidence and saved review")
        }.frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 2).padding(
            .horizontal, RunBrowserLayout.rowInset.leading
        ).contentShape(Rectangle()).onTapGesture {
            guard run.hasVRLog else { return }
            onSelect()
        }.opacity(run.hasVRLog ? 1.0 : 0.5).accessibilityAddTraits(.isButton).background(
            rowBackground
        ).onHover { hovering in isHovered = hovering }
    }
}

/// Map a run status string to a display colour.
/// Extracted from StatusDot for testability.
func statusDotColour(_ status: String) -> Color {
    switch status {
    case "completed": return .green
    case "running": return .orange
    case "failed": return .red
    default: return .gray
    }
}

/// Format a duration in seconds as M:SS.
/// Extracted from RunRowView for testability.
func runRowFormatDuration(_ seconds: Double) -> String {
    let mins = Int(seconds) / 60
    let secs = Int(seconds) % 60
    return String(format: "%d:%02d", mins, secs)
}

/// Status indicator dot for run status.
struct StatusDot: View {
    let status: String

    var body: some View {
        Circle().fill(statusDotColour(status)).frame(
            width: RunBrowserLayout.statusDotSize, height: RunBrowserLayout.statusDotSize
        ).help("Status: \(status)")
    }
}

struct RunLabelRollupIcon: View {
    let rollup: RunLabelRollup?

    var body: some View {
        GeometryReader { geometry in
            let width = geometry.size.width
            let height = geometry.size.height
            let classifiedWidth = width * (rollup?.classifiedFraction ?? 0)
            let taggedWidth = width * (rollup?.taggedOnlyFraction ?? 0)
            let unlabelledWidth = max(0, width - classifiedWidth - taggedWidth)

            ZStack {
                Capsule().fill(Color.gray.opacity(0.18))
                HStack(spacing: 0) {
                    Color.confirmedGreen.frame(width: classifiedWidth)
                    Color.accentColor.frame(width: taggedWidth)
                    Color.gray.opacity(0.45).frame(width: unlabelledWidth)
                }.clipShape(Capsule())
                Capsule().stroke(Color.secondary.opacity(0.35), lineWidth: 1)
            }.frame(width: width, height: height)
        }.frame(width: 42, height: 10).help(rollup?.helpText ?? "No label rollup available")
            .accessibilityLabel(rollup?.helpText ?? "No label rollup available")
    }
}

// MARK: - Preview

@available(macOS 15.0, *) #Preview { RunBrowserView().environmentObject(AppState()) }
