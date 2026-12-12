import SwiftUI

struct RunComparisonLegend: View {
    @ObservedObject var comparison: RunComparison

    var body: some View {
        HStack(spacing: 10) {
            if comparison.mode == .diff {
                label("A-only", colour: .cyan)
                label("Shared", colour: .gray)
                label("B-only", colour: .orange, dashed: true)
            } else if comparison.mode == .delta {
                if comparison.variable == .jitter {
                    label("Along-path residuals", colour: .orange)
                } else {
                    label(comparison.deltaReversed ? "B → A" : "A → B", colour: .orange)
                }
            } else {
                label("B", colour: .orange, dashed: true)
            }
        }.font(.caption).padding(6).background(.regularMaterial, in: .rect(cornerRadius: 5))
            .padding(8).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
            .allowsHitTesting(false)
    }

    private func label(_ text: String, colour: Color, dashed: Bool = false) -> some View {
        Label {
            Text(text)
        } icon: {
            Image(systemName: dashed ? "line.horizontal.dashed" : "minus").foregroundStyle(colour)
        }
    }
}

struct RunComparisonTimeline: View {
    @EnvironmentObject var appState: AppState
    @ObservedObject var comparison: RunComparison
    @State private var flagSelection: ComparisonFlagSelection?

    var body: some View {
        let start = appState.logStartTimestamp
        let end = appState.logEndTimestamp
        if let rotation = comparison.baselineRotation, end > start,
            let recording = comparison.recording
        {
            let events = comparison.events.filter { $0.time >= start && $0.time <= end }
            let now = rotation.timestampNanos
            let frameIndex = appState.currentFrameIndex
            let selection = flagSelection.flatMap { flag in
                events.contains { $0.time == flag.requested } ? flag : nil
            }
            let eventCursor = selection?.anchor(at: now, frameIndex: frameIndex) ?? now
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("A span")
                    Text("B span")
                    Text("Flags")
                }.font(.caption2).foregroundStyle(.secondary)

                GeometryReader { geometry in
                    Canvas { context, size in
                        func x(_ time: Int64) -> CGFloat {
                            let clamped = min(end, max(start, time))
                            return 1 + CGFloat(Double(clamped - start) / Double(end - start))
                                * max(0, size.width - 2)
                        }
                        func line(from: CGPoint, to: CGPoint) -> Path {
                            Path { path in
                                path.move(to: from)
                                path.addLine(to: to)
                            }
                        }
                        let aY = size.height / 6
                        let bY = size.height / 2
                        context.stroke(
                            line(from: CGPoint(x: x(start), y: aY), to: CGPoint(x: x(end), y: aY)),
                            with: .color(.cyan.opacity(0.65)), lineWidth: 3)
                        if recording.startNanos <= end, recording.endNanos >= start,
                            recording.endNanos >= recording.startNanos
                        {
                            context.stroke(
                                line(
                                    from: CGPoint(x: x(recording.startNanos), y: bY),
                                    to: CGPoint(x: x(recording.endNanos), y: bY)),
                                with: .color(.orange.opacity(0.75)), lineWidth: 3)
                        }
                        // A pixel can cover several reports. Draw each source once per
                        // pixel and keep all timestamps available to the seek controls.
                        var aMarks = Set<Int>()
                        var bMarks = Set<Int>()
                        for event in events {
                            let column = Int(x(event.time))
                            if (event.aReports ?? 0) > 0 { aMarks.insert(column) }
                            if (event.bReports ?? 0) > 0 { bMarks.insert(column) }
                        }
                        for (marks, colour, low, high) in [
                            (aMarks, Color.cyan, size.height * 0.7, size.height * 0.84),
                            (bMarks, Color.orange, size.height * 0.84, size.height * 0.98),
                        ] {
                            let ticks = Path { path in
                                for column in marks {
                                    path.move(to: CGPoint(x: CGFloat(column), y: low))
                                    path.addLine(to: CGPoint(x: CGFloat(column), y: high))
                                }
                            }
                            context.stroke(ticks, with: .color(colour), lineWidth: 1.5)
                        }
                        // References the transport cursor. This strip has no seek state
                        // of its own.
                        context.stroke(
                            line(
                                from: CGPoint(x: x(now), y: 0),
                                to: CGPoint(x: x(now), y: size.height)),
                            with: .color(.primary.opacity(0.72)), lineWidth: 1)
                    }.contentShape(Rectangle()).onTapGesture { location in
                        guard canSeek,
                            let time = nearestEvent(
                                to: location.x, width: geometry.size.width - 2, start: start,
                                end: end, events: events)
                        else { return }
                        seekFlag(time)
                    }
                }.frame(height: 38).accessibilityHidden(true).help(
                    "Capture time · A and B recording spans and shared-detection reports")

                if let selection, selection.isInGap(at: now, frameIndex: frameIndex) {
                    Label("Flag in A gap", systemImage: "flag").font(.caption2).help(
                        "A has no frame at the selected event. Playback moved to its next frame.")
                }

                Button {
                    if let event = events.last(where: { $0.time < eventCursor }) {
                        seekFlag(event.time)
                    }
                } label: {
                    Image(systemName: "chevron.left")
                }.accessibilityLabel("Previous shared-detection flag").help(
                    "Previous shared-detection flag"
                ).disabled(!canSeek || (events.first.map { $0.time >= eventCursor } ?? true))

                Button {
                    if let event = events.first(where: { $0.time > eventCursor }) {
                        seekFlag(event.time)
                    }
                } label: {
                    Image(systemName: "chevron.right")
                }.accessibilityLabel("Next shared-detection flag").help(
                    "Next shared-detection flag"
                ).disabled(!canSeek || (events.last.map { $0.time <= eventCursor } ?? true))
            }.controlSize(.small).padding(.horizontal).padding(.bottom, 6).background(
                Color(nsColor: .controlBackgroundColor)
            ).accessibilityIdentifier("comparison-timeline-lanes").onChange(of: frameIndex) {
                _, index in if index != flagSelection?.landedFrameIndex { flagSelection = nil }
            }
        }
    }

    private func seekFlag(_ time: Int64) {
        appState.seekToTimestamp(time) { index in
            flagSelection = ComparisonFlagSelection(requested: time, landedFrameIndex: index)
        }
    }

    private var canSeek: Bool { appState.isSeekable && !appState.playbackControlsBusy }

    private func nearestEvent(
        to x: CGFloat, width: CGFloat, start: Int64, end: Int64, events: [ComparisonEvent]
    ) -> Int64? {
        guard width > 0 else { return nil }
        let duration = Double(end - start)
        func distance(_ event: ComparisonEvent) -> CGFloat {
            abs(1 + width * CGFloat(Double(event.time - start) / duration) - x)
        }
        guard let event = events.min(by: { distance($0) < distance($1) }), distance(event) <= 7
        else { return nil }
        return event.time
    }
}
