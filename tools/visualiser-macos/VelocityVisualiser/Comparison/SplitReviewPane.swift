import AppKit
import SwiftUI
import UniformTypeIdentifiers

struct SplitReviewPane: View {
    @EnvironmentObject private var app: AppState
    @ObservedObject var comparison: RunComparison
    @State private var filter: SplitFilter = .priority
    @State private var query = ""
    @State private var dropsOnly = false
    @State private var notice = ""
    @State private var open = false

    private static let methodNames = [
        "surface": "Surface continuity", "delayed": "Delayed return recovery",
        "partial": "Partial visibility", "face": "Face comparison", "curve": "Curved path",
        "body": "Body continuity",
    ]

    @ViewBuilder private func surfaceSummary(_ surface: SplitAudit.Shadow.Surface) -> some View {
        if !surface.end.isEmpty {
            Text("Selected end · " + surface.end).accessibilityIdentifier("split-surface")
        }
        if surface.counts.contains(where: { $0 > 0 }) {
            Text(String(format: "Minimum |cos| %.3f", surface.cosine))
            Text("End returns · " + surface.counts.map { String($0) }.joined(separator: " / "))
            if let width = surface.width, let height = surface.height {
                Text(String(format: "Minimum width %.2f m · height %.2f m", width, height))
            }
        }
        if let drift = surface.drift { Text(String(format: "Lateral drift %.2f m", drift)) }
        if let pair = surface.errors, pair.forward.count == 2, pair.reverse.count == 2 {
            Text(String(format: "Surface forward %.2f / %.2f m", pair.forward[0], pair.forward[1]))
            Text(String(format: "Surface reverse %.2f / %.2f m", pair.reverse[0], pair.reverse[1]))
            Text(String(format: "Surface step error %.2f m", pair.follow))
        }
    }

    var body: some View {
        DisclosureGroup("Split review", isExpanded: $open) {
            VStack(alignment: .leading, spacing: 7) {
                HStack {
                    Button("Scan A") { comparison.scanSplits() }.accessibilityIdentifier(
                        "split-scan")
                    Button("A audit…") { choose(witness: false) }.help(
                        "Load the full-rate JSON from velocity scene movements")
                    if comparison.loadingSplits { ProgressView().controlSize(.small) }
                }.disabled(comparison.baselineRotation == nil || comparison.loadingSplits)
                if let scan = comparison.splitScan {
                    queue(scan)
                    if comparison.recording != nil {
                        Button(
                            comparison.loadingSplitB
                                ? "Reading B audit…"
                                : (comparison.splitB == nil ? "Load B audit…" : "Replace B audit…")
                        ) { choose(witness: false, other: true) }.disabled(
                            comparison.loadingSplits || comparison.loadingSplitB)
                    }
                } else if !comparison.loadingSplits {
                    Text(
                        "Scan the local A filter record, or load a movement report to include join decisions."
                    ).foregroundStyle(.secondary)
                }
                if let error = comparison.splitError { Text(error).foregroundStyle(.orange) }
                if !notice.isEmpty { Text(notice).foregroundStyle(.secondary) }
            }.font(.caption).controlSize(.small).padding(.top, 5)
        }.accessibilityIdentifier("split-review").onChange(of: comparison.baselineName) { _, _ in
            notice = ""
        }
    }

    private func choose(witness: Bool, other: Bool = false) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = witness ? [.data] : [.json]
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        panel.message =
            witness
            ? "Open verified cluster witnesses (NDJSON)"
            : (other
                ? "Open the full-rate movement audit for B"
                : "Open the full-rate movement audit for A")
        guard panel.runModal() == .OK, let url = panel.url else { return }
        notice = ""
        if witness {
            comparison.loadSplitWitnesses(url)
        } else if other {
            comparison.loadSplitB(url)
        } else {
            comparison.scanSplits(report: url)
        }
    }

    private func copy(_ operation: () throws -> String) {
        do {
            let text = try operation()
            NSPasteboard.general.clearContents()
            notice =
                NSPasteboard.general.setString(text, forType: .string)
                ? "Copied to clipboard." : "Copy failed."
        } catch { notice = error.localizedDescription }
    }

    private func queue(_ scan: SplitScan) -> some View {
        let rows = scan.cases.filter { item in
            guard filter.includes(item) else { return false }
            if dropsOnly, let drops = comparison.splitDrops, !drops.contains(item.id) {
                return false
            }
            return query.isEmpty || item.id.localizedCaseInsensitiveContains(query)
                || item.reason.localizedCaseInsensitiveContains(query)
                || item.decision?.from == query || item.decision?.to == query
        }
        let index = rows.firstIndex { $0.id == comparison.splitSelection?.id }
        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Picker("Filter", selection: $filter) {
                    ForEach(SplitFilter.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }.labelsHidden()
                Text("\(rows.count) / \(scan.cases.count)").monospacedDigit()
            }
            TextField("Source ID, audit key or reason", text: $query).accessibilityIdentifier(
                "split-search")
            if comparison.splitDrops != nil {
                Toggle("Return drops only", isOn: $dropsOnly).help(
                    "Loaded windows with at least 70% loss and 3× recovery. A review cue only.")
            }
            if !scan.hasAudit { Text("Native pairs only · no join decisions") }
            if scan.unbound > 0 {
                Text("\(scan.unbound) audit decisions could not be bound uniquely.")
                    .foregroundStyle(.orange)
            }
            HStack {
                Button("Previous") { if let index { comparison.inspectSplit(rows[index - 1]) } }
                    .disabled((index ?? 0) == 0)
                Text(index.map { "\($0+1)" } ?? "–").monospacedDigit()
                Button(index == nil ? "Inspect first" : "Next") {
                    comparison.inspectSplit(rows[(index ?? -1) + 1])
                }.disabled(rows.isEmpty || index == rows.count - 1).accessibilityIdentifier(
                    "split-next")
                Button("Nearest") {
                    if let cursor = comparison.baselineRotation?.timestampNanos {
                        comparison.inspectSplit(
                            rows.min {
                                abs(Double($0.first.time) - Double(cursor))
                                    < abs(Double($1.first.time) - Double(cursor))
                            })
                    }
                }.disabled(rows.isEmpty)
            }
            if let index { selected(rows[index], scan: scan) }
            HStack {
                Button("Copy requests") { copy { try SplitWitness.requests(for: rows) } }.disabled(
                    rows.isEmpty
                ).help("Copy cluster reconstruction requests for the filtered queue")
                Button("Load counts…") { choose(witness: true) }
            }
        }.disabled(comparison.loadingSplits).onChange(of: index == nil) { _, _ in
            if let item = comparison.splitSelection, !rows.contains(where: { $0.id == item.id }) {
                comparison.inspectSplit(nil)
            }
            notice = ""
        }
    }

    private func selected(_ item: SplitCase, scan: SplitScan) -> some View {
        let offset = Double(item.first.time - scan.recording.info.startNanos) / 1e9
        let from = item.decision?.from ?? String(item.before.id.suffix(8))
        let to = item.decision?.to ?? String(item.after.id.suffix(8))
        return VStack(alignment: .leading, spacing: 5) {
            Text("\(from) → \(to) · \(offset, specifier:"%.3f") s").bold()
            Text(item.reason.replacingOccurrences(of: "_", with: " ").capitalized).foregroundStyle(
                item.reason == "linked" ? Color.green : Color.orange
            ).accessibilityIdentifier("split-reason")
            if let movement = item.movement { Text(movement) }
            Text(item.explanation)
            if let rival = item.decision?.competitor {
                Text("Shadow · withhold join").bold().foregroundStyle(.orange)
                    .accessibilityIdentifier("split-competitor")
                Text("Competing " + rival.side + " · " + rival.id)
                Text(String(format: "Three shared scans · at least %.2f m apart", rival.separation))
                Text(
                    String(
                        format: "Prediction error %.2f m · rival %.2f m", rival.original,
                        rival.alternative))
                Text("Diagnostic only. No identity is reassigned.").foregroundStyle(.secondary)
            }
            if let shadow = item.decision?.shadow {
                Text("Recovery · " + shadow.reason.replacingOccurrences(of: "_", with: " ")).bold()
                    .foregroundStyle(.purple).accessibilityIdentifier("split-shadow")
                if let projection = item.projection { Text(projection) }
                if let method = shadow.method {
                    Text(Self.methodNames[method] ?? method)
                    if let surface = shadow.surface {
                        surfaceSummary(surface)
                        Text("Delayed return comparison").bold()
                    }
                    if let pair = shadow.delay, pair.forward.count == 2, pair.reverse.count == 2 {
                        Text(
                            String(
                                format: "Observations %d and %d · first at +%.3f s", pair.wait + 1,
                                pair.wait + 2, pair.elapsed))
                        Text(
                            String(
                                format: "Forward %.2f / %.2f m", pair.forward[0], pair.forward[1]))
                        Text(
                            String(
                                format: "Reverse %.2f / %.2f m", pair.reverse[0], pair.reverse[1]))
                        Text(String(format: "Step error %.2f m", pair.follow))
                        Text("At birth").bold()
                    }
                    if let support = shadow.visibility {
                        if let id = support.neighbour, let gap = support.nearest {
                            Text(String(format: "Nearby %@ · %.2f m", id, gap))
                        }
                        if let loss = support.loss, let growth = support.growth {
                            Text(
                                String(
                                    format: "Return loss %.0f%% · span growth %.2f m", 100 * loss,
                                    growth))
                        }
                        if let step = support.step, let side = support.lateral {
                            Text(
                                String(
                                    format: "Rear step %.2f m · lateral range %.2f m", step, side))
                        }
                        if let f = support.forward, let r = support.reverse,
                            let follow = support.follow
                        {
                            Text(
                                String(
                                    format: "Return errors %.2f / %.2f m · next %.2f m", f, r,
                                    follow))
                        }
                    }
                    if let face = shadow.face {
                        Text("Selected " + face.side + " face")
                        Text(
                            String(
                                format: "Face forward %.2f m · reverse %.2f m", face.forward,
                                face.reverse))
                        Text(String(format: "Within-leg drift %.2f m", face.drift))
                    }
                    if let reverse = shadow.reverse {
                        Text(
                            String(
                                format: "Centre forward %.2f m · reverse %.2f m", shadow.original,
                                reverse))
                    }
                    if let bend = shadow.bend { Text(String(format: "Local bend %+.1f°", bend)) }
                    if let radius = shadow.radius {
                        Text(String(format: "Estimated radius %.1f m", radius))
                    }
                }
                if let settled = shadow.settled {
                    Text(
                        String(
                            format: "Birth error %.2f m · settled %.2f m · lateral %.2f m",
                            shadow.original, settled, shadow.lateral ?? 0))
                }
                if let area = shadow.area {
                    Text(String(format: "Birth footprint %.0f%% of settled area", area * 100))
                    if let progress = shadow.progress {
                        Text(String(format: "Early / late progress %.2f", progress))
                    }
                }
                Text("Diagnostic only. Original identities and counts are unchanged.")
                    .foregroundStyle(.secondary)
            }
            let rivals = scan.cases.filter {
                $0.id != item.id && ($0.before.id == item.before.id || $0.after.id == item.after.id)
                    && $0.substantive
            }
            if !rivals.isEmpty {
                Menu("Other matches (\(rivals.count))") {
                    ForEach(rivals) { other in
                        Button(
                            "\(other.decision?.from ?? String(other.before.id.suffix(6))) → \(other.decision?.to ?? String(other.after.id.suffix(6))) · \(other.reason)"
                        ) {
                            dropsOnly = false
                            filter = .all
                            query = ""
                            comparison.inspectSplit(other)
                        }
                    }
                }
            }
            Text(
                "Gap \(item.gap, specifier:"%.3f") s · separation \(item.separation,specifier:"%.2f") m"
            )
            Text("Prediction error \(item.residual,specifier:"%.2f") m")
            Text(
                "Observations \(item.before.observations) → \(item.after.observations) · old tail \(Double(item.before.end-item.last.time)/1e9,specifier:"%.2f") s"
            )
            Text(
                "Direction cosines · "
                    + item.cosines.map { value in value.map { String(format: "%.3f", $0) } ?? "–" }
                    .joined(separator: " / ")
            ).help(
                "Entry to gap / gap to exit / entry to exit. Each must exceed 0.8. Native 3 m chords, up to 64 observations."
            )
            if let detail = comparison.splitDetail {
                if let loss = detail.returnLoss, let recovery = detail.recovery {
                    Text(
                        String(format: "Return loss %.0f%% · recovery %.1f×", loss * 100, recovery)
                    ).help("Last count versus peak of four before. Peak versus first of six after.")
                }
                Text(detail.outcome).bold()
                if let b = comparison.splitB { Text("Offline B · " + detail.decision(in: b)) }
                Text("B requires one observed neighbour within 1 m at every sampled rotation.")
                    .foregroundStyle(.secondary)
                if let issue = detail.samples.compactMap(\.issue).first {
                    Text(issue).foregroundStyle(.orange)
                }
                HStack {
                    Button("Last A") { jump(detail.samples[detail.boundary - 1]) }
                    Button("New A") { jump(detail.samples[detail.boundary]) }
                    Button("Identity Review") {
                        app.toggleComparisonBrowser()
                        app.openTrackReview()
                        app.identityReview.isOpen = true
                        app.identityReview.pinnedTrackID = item.before.id
                        app.highlightIdentityPin(item.before.id)
                        jump(detail.samples[detail.boundary])
                    }.disabled(app.currentRunID == nil)
                }.disabled(!app.isSeekable || app.playbackControlsBusy)
                Text("Rotation    Returns    L × W (m)    NIS").foregroundStyle(.secondary)
                ForEach(detail.samples.indices, id: \.self) { i in
                    let sample = detail.samples[i]
                    if i == detail.boundary { Divider() }
                    Button {
                        jump(sample)
                    } label: {
                        HStack {
                            Text(String(sample.rotation))
                            Spacer()
                            Text(
                                sample.returns.map {
                                    String($0) + (sample.reconstructed ? "*" : "")
                                } ?? "–")
                            Spacer()
                            Text(String(format: "%.1f × %.1f", sample.length, sample.width))
                            Text(sample.nis.map { String(format: "%.1f", $0) } ?? "–").frame(
                                width: 35, alignment: .trailing)
                        }.contentShape(Rectangle())
                    }.buttonStyle(.plain).font(.caption.monospacedDigit()).foregroundStyle(
                        i < detail.boundary ? Color.cyan : Color.orange
                    ).disabled(!app.isSeekable || app.playbackControlsBusy).help(
                        "\(sample.source) · cluster \(sample.cluster.map(String.init) ?? "unknown") · B \(sample.bID ?? sample.issue ?? "–")"
                    )
                }
                Text("* Reconstructed · – unavailable. NIS measures filter innovation.")
                    .foregroundStyle(.secondary)
                Button("Copy case JSON") {
                    copy {
                        try detail.summary(
                            item, fingerprint: scan.recording.sceneFingerprint,
                            candidate: comparison.splitCandidateFingerprint,
                            other: comparison.splitB)
                    }
                }.accessibilityIdentifier("split-copy")
            } else if comparison.splitError == nil {
                ProgressView().controlSize(.small)
            }
        }.monospacedDigit()
    }

    private func jump(_ sample: SplitDetail.Sample) {
        guard let recording = comparison.splitScan?.recording else { return }
        Task {
            guard await app.pauseForFollowingReview(), comparison.splitScan?.recording === recording
            else { return }
            app.showPoints = true
            app.showTrails = true
            app.selectTrack(sample.source, showInspector: false)
            comparison.selectDeltaTrack(sample.source)
            app.seekToTimestamp(sample.time)
        }
    }
}

/// Columns are observed rotations, not interpolated time samples. Missing
/// counts remain empty. Moving between sources never draws a connecting line.
struct SplitReturnStrip: View {
    @EnvironmentObject private var app: AppState
    let detail: SplitDetail
    let cursor: ComparisonRotation?

    var body: some View {
        let peak = max(1, detail.samples.compactMap(\.returns).max() ?? 1)
        HStack(spacing: 4) {
            Text("Returns").foregroundStyle(.secondary)
            ForEach(detail.samples.indices, id: \.self) { i in
                let row = detail.samples[i]
                if i == detail.boundary { Divider() }
                Button {
                    Task {
                        guard await app.pauseForFollowingReview(),
                            app.runComparison.splitDetail?.samples.first?.time
                                == detail.samples.first?.time
                        else { return }
                        app.showPoints = true
                        app.showTrails = true
                        app.selectTrack(row.source, showInspector: false)
                        app.runComparison.selectDeltaTrack(row.source)
                        app.seekToTimestamp(row.time)
                    }
                } label: {
                    VStack(spacing: 1) {
                        ZStack(alignment: .bottom) {
                            Rectangle().fill(Color.secondary.opacity(0.08)).frame(height: 25)
                            if let count = row.returns {
                                Rectangle().fill(i < detail.boundary ? Color.cyan : Color.orange)
                                    .frame(height: max(1, 25 * CGFloat(count) / CGFloat(peak)))
                            }
                        }
                        Text(row.returns.map(String.init) ?? "–")
                    }.overlay {
                        if cursor?.timestampNanos == row.time {
                            Rectangle().stroke(.primary, lineWidth: 1)
                        }
                    }.contentShape(Rectangle())
                }.buttonStyle(.plain).disabled(!app.isSeekable || app.playbackControlsBusy).help(
                    "Seek to rotation \(row.rotation) · \(row.source)")
            }
        }.frame(height: 44).padding(.horizontal).font(.caption.monospacedDigit())
            .accessibilityIdentifier("split-return-strip")
    }
}
