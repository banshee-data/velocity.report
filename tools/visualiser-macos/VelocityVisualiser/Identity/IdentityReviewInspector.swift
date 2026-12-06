import AppKit
import SwiftUI
import simd

struct IdentityReviewInspector: View {
    @EnvironmentObject private var appState: AppState
    @ObservedObject var review: IdentityReviewSession
    @State private var sourceID = ""
    @State private var author = ""
    @State private var reason = ""
    @State private var objectName = ""
    @State private var isOpening = false

    private var selected: String? { appState.selectedTrackID }
    private var reviewed: IdentityJournal? { review.draft ?? review.journal }
    private var sources: [String] { review.sourceIDs(selected: selected) }
    private var currentTrack: String? {
        selected.flatMap { review.rotation?.sources[$0] == nil ? nil : $0 }
    }

    var body: some View {
        DisclosureGroup("Identity Review", isExpanded: $review.isOpen) {
            VStack(alignment: .leading, spacing: 9) {
                evidenceControls
                if let rotation = review.rotation { evidence(rotation) }
                if review.journal != nil { decisionControls }
                if let message = review.message {
                    Text(message).font(.caption).foregroundStyle(.secondary)
                }
            }.padding(.top, 8)
        }.onChange(of: review.isOpen) { _, open in
            if open {
                appState.showPoints = true
                appState.showTrails = true
                if let frame = appState.currentFrame { review.receive(frame) }
            }
        }.onChange(of: review.pinnedTrackID) { _, id in appState.highlightIdentityPin(id) }
            .onDisappear {
                review.isOpen = false
                appState.highlightIdentityPin(nil)
            }
    }

    private var evidenceControls: some View {
        VStack(alignment: .leading, spacing: 6) {
            TextField("Select by source ID", text: $sourceID).onSubmit {
                let id = sourceID.trimmingCharacters(in: .whitespacesAndNewlines)
                if appState.trackListOrder.contains(id) || review.rotation?.sources[id] != nil {
                    appState.selectTrack(id)
                    sourceID = ""
                } else {
                    review.message = "That source ID is unavailable in this run."
                }
            }
            HStack {
                Button("Pin track") { review.pinnedTrackID = selected }.disabled(
                    selected == nil || review.pinnedTrackID == selected
                ).keyboardShortcut("p", modifiers: [.command, .option])
                if review.pinnedTrackID != nil { Button("Unpin") { review.pinnedTrackID = nil } }
                Button("Open masks…") { Task { await openMasks() } }.help(
                    "Read a matching annotation pack for evidence")
            }
            HStack {
                Button("Previous event") { jump(backwards: true) }.keyboardShortcut(
                    .leftArrow, modifiers: [.option, .shift])
                Button("Next event") { jump(backwards: false) }.keyboardShortcut(
                    .rightArrow, modifiers: [.option, .shift])
            }.disabled(sources.isEmpty)
            if review.journal == nil {
                Button("Bind recording…") { Task { await bindRecording() } }.help(
                    "Choose the run’s VRLOG to save decisions against its recording fingerprint")
            }
        }.disabled(isOpening)
    }

    private func evidence(_ rotation: IdentityRotation) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Rotation \(rotation.index) · source frame \(rotation.frameID)").font(
                .caption.monospacedDigit()
            ).help("Capture timestamp \(rotation.timestamp) ns")
            ForEach(sources, id: \.self) { id in
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text(id == review.pinnedTrackID ? "Pinned" : "Selected").font(.caption)
                        .foregroundStyle(id == review.pinnedTrackID ? .orange : .cyan)
                    Text(id).font(.caption.monospaced()).textSelection(.enabled)
                    Spacer(minLength: 2)
                    Text(support(rotation.sources[id])).font(.caption)
                }
                if review.showReviewed, let journal = reviewed, rotation.sources[id] != nil {
                    assignmentLabel(journal.assignment(trackID: id, at: rotation.timestamp))
                }
            }
            if review.showReviewed, let journal = reviewed, sources.count == 2,
                sources.allSatisfy({ rotation.sources[$0] != nil }),
                case .linked(let identity) = journal.assignment(
                    trackID: sources[0], at: rotation.timestamp),
                journal.assignment(trackID: sources[1], at: rotation.timestamp) == .linked(identity)
            {
                Text("Both sources claim this identity at the same rotation.").font(.caption)
                    .foregroundStyle(.orange)
            }
            if sources.isEmpty {
                Text("Select a track in Tracked Objects or click its box or trail.").font(.caption)
                    .foregroundStyle(.secondary)
            }
            if let frame = review.frame {
                IdentityEvidenceMap(
                    frame: frame, mask: review.mask, pinned: review.pinnedTrackID,
                    selected: selected, fallbackCentre: fallbackCentre,
                    journal: review.showReviewed ? reviewed : nil
                ).frame(height: 150).clipShape(RoundedRectangle(cornerRadius: 5))
                Text("\(frame.pointCloud?.pointCount ?? 0) recorded returns in this rotation").font(
                    .caption
                ).foregroundStyle(.secondary)
            }
            if let mask = review.mask {
                Text(
                    "Mask sample \(mask.sampleID), revision \(mask.revision) · purple reviewed, yellow draft"
                ).font(.caption).foregroundStyle(.secondary)
            } else if let name = review.maskPackName {
                Text("No packet-matched mask from \(name) at this rotation.").font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
    }

    @ViewBuilder private func assignmentLabel(_ assignment: IdentityJournal.Assignment) -> some View
    {
        switch assignment {
        case .raw: EmptyView()
        case .excluded: Text("Flagged as a false detection").font(.caption).foregroundStyle(.orange)
        case .linked(let object):
            Text("Reviewed identity \(object)").font(.caption).textSelection(.enabled)
        }
    }

    private func support(_ row: IdentitySourceEvidence?) -> String {
        guard let row else { return "Absent" }
        guard row.observed else { return "Coasted · \(row.misses) misses" }
        guard let speed = row.observedSpeed else { return "Observed" }
        return String(format: "Observed · %.1f mph", Double(speed) * 2.236936)
    }

    private var decisionControls: some View {
        VStack(alignment: .leading, spacing: 6) {
            Picker("Playback", selection: $review.showReviewed) {
                Text("Raw").tag(false)
                Text("Reviewed").tag(true)
            }.pickerStyle(.segmented)
            if review.showReviewed, let journal = reviewed, let currentTrack,
                let rotation = review.rotation,
                case .linked(let object) = journal.assignment(
                    trackID: currentTrack, at: rotation.timestamp)
            {
                Button("Peak in visited rotations") {
                    if let speed = journal.observedPeak(in: review.timeline, objectID: object) {
                        review.message = String(
                            format: "Observed peak in visited rotations · %.1f mph",
                            Double(speed) * 2.236936)
                    } else {
                        review.message = "No unambiguous observed speed in the visited rotations."
                    }
                }
            }
            HStack {
                Button("Mark start") { if let currentTrack { review.markStart(for: currentTrack) } }
                    .disabled(currentTrack == nil)
                Button("Mark end") { if let currentTrack { review.markEnd(for: currentTrack) } }
                    .disabled(currentTrack.flatMap { review.marks[$0] } == nil)
            }
            ForEach(review.marks.keys.sorted(), id: \.self) { id in
                if let mark = review.marks[id] {
                    let end = mark.last.map { String($0.frameIndex) } ?? "…"
                    Text("\(id.shortTrackID) · rotations \(mark.first.frameIndex)–\(end)").font(
                        .caption.monospacedDigit())
                }
            }
            TextField("Physical object ID (optional)", text: $objectName)
            TextField("Reviewer", text: $author)
            TextField("Decision reason", text: $reason)
            if review.draft != nil {
                HStack {
                    Button("Save decision") { commitPreview() }
                    Button("Discard preview") { review.discardDraft() }
                }
            } else {
                HStack {
                    Button("Link spans") { preview(.link) }.disabled(
                        review.marks.values.filter { $0.last != nil }.count < 2)
                    Button("Split here") { preview(.split) }.disabled(!hasMarkedSelection)
                    Button("Flag false") { preview(.falseDetection) }.disabled(!hasMarkedSelection)
                }.disabled(!canSave)
                Button("Undo last decision") { preview(.undo) }.disabled(
                    !canSave || review.journal?.active.last == nil)
            }
            if let split = review.journal?.active.last(where: { $0.kind == .split }),
                let boundary = split.spans.dropFirst().first?.startNs
            {
                Button("Jump to last split") { appState.seekToTimestamp(boundary) }
            }
        }
    }

    private var hasMarkedSelection: Bool { currentTrack.flatMap { review.marks[$0]?.last } != nil }

    private var fallbackCentre: SIMD2<Float> {
        guard let last = sources.compactMap({ appState.allSeenTracks[$0] }).first else {
            return .zero
        }
        return SIMD2(last.boxCentreX, last.boxCentreY)
    }

    private var canSave: Bool {
        !author.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !reason.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private func jump(backwards: Bool) {
        guard let rotation = review.rotation else { return }
        let moments = review.timeline.moments(for: sources)
        let next =
            backwards
            ? moments.last { $0.rotation.index < rotation.index }
            : moments.first { $0.rotation.index > rotation.index }
        if let next {
            appState.seekToTimestamp(next.rotation.timestamp)
            review.message = next.kind.rawValue
        } else {
            review.message = "No event in that direction among the rotations already visited."
        }
    }

    private func bindRecording() async {
        guard let runID = appState.currentRunID else { return }
        guard let directory = await chooseDirectory(prompt: "Bind VRLOG") else { return }
        isOpening = true
        defer { isOpening = false }
        do {
            let run = try await appState.identityReviewRun(runID)
            let recording = try await Self.readRecording(directory, run: run)
            try review.bind(recording, store: makeStore())
        } catch { review.message = error.localizedDescription }
    }

    private func openMasks() async {
        guard let directory = await chooseDirectory(prompt: "Open Masks") else { return }
        let run = appState.currentRunID
        isOpening = true
        defer { isOpening = false }
        do {
            let pack = try await Self.readMasks(directory)
            guard run == appState.currentRunID else { return }
            review.setMaskPack(pack)
        } catch { review.message = error.localizedDescription }
    }

    private func chooseDirectory(prompt: String) async -> URL? {
        guard let window = NSApp.keyWindow else { return nil }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = false
        panel.prompt = prompt
        let result = await panel.beginSheetModal(for: window)
        return result == .OK ? panel.url : nil
    }

    #if compiler(>=6.2)
        @concurrent
    #endif

    private nonisolated static func readRecording(
        _ directory: URL, run: sending Run
    ) async throws -> IdentityRecording {
        let access = directory.startAccessingSecurityScopedResource()
        defer { if access { directory.stopAccessingSecurityScopedResource() } }
        return try IdentityRecording.open(directory, for: run)
    }

    #if compiler(>=6.2)
        @concurrent
    #endif

    private nonisolated static func readMasks(
        _ directory: URL
    ) async throws -> sending IdentityMaskPack {
        let access = directory.startAccessingSecurityScopedResource()
        defer { if access { directory.stopAccessingSecurityScopedResource() } }
        return try IdentityMaskPack(directory: directory)
    }

    private func makeStore() throws -> IdentityJournalStore {
        let support = try FileManager.default.url(
            for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil,
            create: true)
        return IdentityJournalStore(
            directory: support.appendingPathComponent("VelocityVisualiser/IdentityReview"))
    }

    private func preview(_ kind: IdentityDecision.Kind) {
        do {
            try review.preview(
                kind, selected: selected, objectName: objectName, author: author, reason: reason,
                store: makeStore())
        } catch { review.message = error.localizedDescription }
    }

    private func commitPreview() {
        do { try review.saveDraft(store: makeStore()) } catch {
            review.message = error.localizedDescription
        }
    }
}

private struct IdentityEvidenceMap: View {
    let frame: FrameBundle
    let mask: IdentityMask?
    let pinned: String?
    let selected: String?
    let fallbackCentre: SIMD2<Float>
    let journal: IdentityJournal?

    var body: some View {
        Canvas { context, size in paint(context, size: size) }.background(Color.black)
            .accessibilityLabel("Top view of recorded returns and selected track boxes")
    }

    private func paint(_ context: GraphicsContext, size: CGSize) {
        let ids = Set([pinned, selected].compactMap { $0 })
        let pair: [Track] = (frame.tracks?.tracks ?? []).filter { ids.contains($0.trackID) }
        let centre: SIMD2<Float>
        if pair.isEmpty {
            centre = fallbackCentre
        } else {
            let sum = pair.reduce(into: SIMD2<Float>.zero) { total, track in
                total += SIMD2<Float>(track.boxCentreX, track.boxCentreY)
            }
            centre = sum / Float(pair.count)
        }
        let scale = min(size.width, size.height) / 24
        let bounds = CGRect(origin: .zero, size: size)
        func project(_ point: SIMD2<Float>) -> CGPoint {
            CGPoint(
                x: size.width / 2 + CGFloat(point.x - centre.x) * scale,
                y: size.height / 2 - CGFloat(point.y - centre.y) * scale)
        }

        if let cloud = frame.pointCloud, cloud.hasValidPointLayout {
            var returns = Path()
            for i in cloud.x.indices {
                let point = project(SIMD2<Float>(cloud.x[i], cloud.y[i]))
                if bounds.contains(point) {
                    returns.addRect(CGRect(x: point.x, y: point.y, width: 1, height: 1))
                }
            }
            context.fill(returns, with: .color(Color.white.opacity(0.35)))
        }
        for labelled in mask?.points ?? [] {
            let point = project(labelled.position)
            guard bounds.contains(point) else { continue }
            let dot = CGRect(x: point.x - 1, y: point.y - 1, width: 3, height: 3)
            let colour: Color = labelled.reviewed ? .purple : .yellow
            context.fill(Path(ellipseIn: dot), with: .color(colour))
        }
        for track in pair {
            let placement = journal?.assignment(trackID: track.trackID, at: frame.timestampNanos)
            if placement != .excluded { drawBox(track, in: context, project: project) }
        }
    }

    private func drawBox(
        _ track: Track, in context: GraphicsContext, project: (SIMD2<Float>) -> CGPoint
    ) {
        let origin = SIMD2<Float>(track.boxCentreX, track.boxCentreY)
        let heading = track.bboxHeadingRad != 0 ? track.bboxHeadingRad : track.headingRad
        let along = SIMD2<Float>(cos(heading), sin(heading)) * (track.bboxLength / 2)
        let across = SIMD2<Float>(-sin(heading), cos(heading)) * (track.bboxWidth / 2)
        let front = origin + along
        let back = origin - along
        let corners = [front + across, front - across, back - across, back + across]
        var outline = Path()
        outline.addLines(corners.map(project))
        outline.closeSubpath()
        let colour: Color = track.trackID == pinned ? .orange : .cyan
        let style = StrokeStyle(lineWidth: 2, dash: track.misses == 0 ? [] : [4, 3])
        context.stroke(outline, with: .color(colour), style: style)
    }
}
