import Charts
import SwiftUI

struct ComparisonVariablePicker: View {
    @ObservedObject var comparison: RunComparison

    var body: some View {
        Picker(
            "Variable",
            selection: Binding(get: { comparison.variable }, set: comparison.setVariable)
        ) {
            ForEach(ComparisonVariable.allCases) { variable in Text(variable.rawValue).tag(variable)
            }
        }.labelsHidden()
    }
}

struct RunComparisonVariables: View {
    @EnvironmentObject var appState: AppState
    @ObservedObject var comparison: RunComparison

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Variables").font(.subheadline.weight(.semibold))
            ComparisonVariablePicker(comparison: comparison)

            Picker(
                "A track",
                selection: Binding(
                    get: { comparison.deltaPrimaryID },
                    set: { id in
                        comparison.selectDeltaTrack(id)
                        appState.selectTrack(id, showInspector: false)
                    })
            ) {
                Text("Choose A…").tag(String?.none)
                ForEach(primaryOptions, id: \.self) { id in Text(shortID(id)).tag(Optional(id)) }
            }

            if let pair = comparison.deltaPair {
                paired(pair)
            } else if comparison.deltaPrimaryID != nil {
                candidates
            } else {
                Text("Choose a track in the scene or from the A list.").font(.caption)
                    .foregroundStyle(.secondary)
            }
        }.onChange(of: appState.selectedTrackID, initial: true) { _, id in
            comparison.selectDeltaTrack(id)
        }
    }

    private var primaryOptions: [String] {
        let current = comparison.deltaPrimaryOptions
        if let id = comparison.deltaPrimaryID, !current.contains(id) { return [id] + current }
        return current
    }

    @ViewBuilder private var candidates: some View {
        let list = comparison.deltaCandidates
        switch list.count {
        case 0:
            Text("No comparable B anchor within 5 m at this rotation.").font(.caption)
                .foregroundStyle(.secondary)
        case 1: Text("Confirm the B track.").font(.caption).foregroundStyle(.secondary)
        default:
            Text("\(list.count) candidates within 5 m. Choose the B track to resolve the match.")
                .font(.caption).foregroundStyle(.secondary)
        }
        ForEach(list) { item in
            Button {
                comparison.acceptDeltaCandidate(item.id)
            } label: {
                HStack {
                    Text(shortID(item.id)).font(.caption.monospaced())
                    Spacer()
                    Text(distance(item.distance))
                    Text(item.support.isEmpty ? "Unknown support" : item.support.capitalized)
                }.frame(maxWidth: .infinity)
            }.help(item.id)
        }
    }

    @ViewBuilder private func paired(_ pair: ComparisonDeltaPair) -> some View {
        Text("B track \(shortID(pair.b))").font(.caption.monospaced()).help(pair.b)
        HStack {
            Button(
                "Swap A/B", systemImage: "arrow.left.arrow.right", action: comparison.reverseDelta)
            Button("Clear pair", action: comparison.clearDeltaPair)
        }.controlSize(.small)
        Text(comparison.deltaReversed ? "Delta direction: A − B" : "Delta direction: B − A").font(
            .caption
        ).foregroundStyle(.secondary)

        if comparison.isLoadingDelta {
            ProgressView("Reading the paired window…").controlSize(.small)
        } else if let error = comparison.deltaError {
            Text(error).font(.caption).foregroundStyle(.secondary)
            Text("Use Open A Evidence to grant access to the matching local VRLOG.").font(.caption)
                .foregroundStyle(.secondary)
        } else if let window = comparison.deltaWindow {
            if let row = comparison.deltaCursor {
                if let value = row.value(comparison.variable, reversed: comparison.deltaReversed) {
                    let reversed = comparison.deltaReversed
                    Text(signedDistance(value.delta)).font(.title3.monospacedDigit())
                        .accessibilityLabel("Signed delta \(signedDistance(value.delta))")
                    Text(
                        "\(reversed ? "B" : "A") \(distance(value.a)) · \(reversed ? "A" : "B") \(distance(value.b))"
                    ).font(.caption.monospacedDigit())
                } else {
                    Text(
                        row.issue
                            ?? (window.axis == nil
                                ? "Paired travel is too short to define an along-path axis."
                                : "Jitter requires observed samples on both adjacent rotations.")
                    ).font(.caption).foregroundStyle(.secondary)
                }
            } else {
                Text("Cursor outside the paired window.").font(.caption).foregroundStyle(.secondary)
            }
            if comparison.variable == .jitter,
                let rms = window.pairedRMS(reversed: comparison.deltaReversed)
            {
                let reversed = comparison.deltaReversed
                Text(
                    "RMS \(reversed ? "B" : "A") \(distance(rms.value.a)) · \(reversed ? "A" : "B") \(distance(rms.value.b))"
                ).font(.caption.monospacedDigit())
                Text("\(rms.count) paired jitter samples").font(.caption).foregroundStyle(
                    .secondary)
            }
        }
        Button("Centre window here", action: comparison.centreDeltaWindow).controlSize(.small)
            .disabled(comparison.isLoadingDelta)
    }

    private func shortID(_ id: String) -> String { String(id.prefix(12)) }

    private func distance(_ value: Double) -> String { String(format: "%.3f m", value) }

    private func signedDistance(_ value: Double) -> String {
        String(format: "%+.3f m", value == 0 ? 0 : value)
    }
}

struct RunComparisonDeltaChart: View {
    @EnvironmentObject var appState: AppState
    @ObservedObject var comparison: RunComparison

    private struct Point: Identifiable {
        let id: ComparisonRotation
        let seconds: Double
        let delta: Double
        let segment: String
    }

    var body: some View {
        if let window = comparison.deltaWindow, let first = window.rows.first,
            let last = window.rows.last,
            first.rotation.timestampNanos < last.rotation.timestampNanos
        {
            let values = points(window)
            let extent = max(0.05, (values.map { abs($0.delta) }.max() ?? 0) * 1.1)
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    Text(comparison.deltaReversed ? "A − B (m)" : "B − A (m)").font(.caption)
                    Spacer()
                    ComparisonVariablePicker(comparison: comparison).frame(width: 176)
                }
                if values.isEmpty {
                    Text("No paired values in this window").foregroundStyle(.secondary).font(
                        .caption)
                } else {
                    Chart {
                        RuleMark(y: .value("Zero", 0.0)).foregroundStyle(.secondary.opacity(0.65))
                        ForEach(values) { point in
                            LineMark(
                                x: .value("Capture time", point.seconds),
                                y: .value("Delta", point.delta),
                                series: .value("Contiguous samples", point.segment)
                            ).foregroundStyle(.orange)
                            PointMark(
                                x: .value("Capture time", point.seconds),
                                y: .value("Delta", point.delta)
                            ).foregroundStyle(.orange).symbolSize(13)
                        }
                        if let row = comparison.deltaCursor {
                            RuleMark(x: .value("Replay cursor", seconds(row.rotation, in: window)))
                                .foregroundStyle(.primary.opacity(0.65))
                        }
                    }.chartXScale(
                        domain: seconds(
                            first.rotation, in: window)...seconds(last.rotation, in: window)
                    ).chartYScale(domain: -extent...extent).chartXAxis {
                        AxisMarks(values: .automatic(desiredCount: 4))
                    }.chartYAxis { AxisMarks(values: .automatic(desiredCount: 3)) }.chartXAxisLabel(
                        "Seconds from window centre"
                    ).frame(height: 85).chartOverlay { proxy in
                        GeometryReader { geometry in
                            Color.clear.contentShape(Rectangle()).onTapGesture { location in
                                guard appState.isSeekable, !appState.playbackControlsBusy,
                                    let plot = proxy.plotFrame, geometry[plot].contains(location),
                                    let at = proxy.value(
                                        atX: location.x - geometry[plot].minX, as: Double.self),
                                    let row = window.rows.min(by: {
                                        abs(seconds($0.rotation, in: window) - at)
                                            < abs(seconds($1.rotation, in: window) - at)
                                    })
                                else { return }
                                appState.seekToTimestamp(row.rotation.timestampNanos)
                            }
                        }
                    }.accessibilityLabel("Delta on the shared capture timeline")
                }
            }.padding(.horizontal).padding(.bottom, 6).controlSize(.small).background(
                Color(nsColor: .controlBackgroundColor))
        }
    }

    private func points(_ window: ComparisonDeltaWindow) -> [Point] {
        var previous: UInt64?
        var segment = 0
        var points: [Point] = []
        for row in window.rows {
            guard let value = row.value(comparison.variable, reversed: comparison.deltaReversed)
            else {
                previous = nil
                continue
            }
            if previous.map({ row.rotation.frameID > $0 && row.rotation.frameID - $0 == 1 }) != true
            {
                segment += 1
            }
            points.append(
                Point(
                    id: row.id, seconds: seconds(row.rotation, in: window), delta: value.delta,
                    segment: String(segment)))
            previous = row.rotation.frameID
        }
        return points
    }

    private func seconds(_ rotation: ComparisonRotation, in window: ComparisonDeltaWindow) -> Double
    { Double(rotation.timestampNanos - window.centre.timestampNanos) / 1e9 }
}

struct RunComparisonTimelineStack: View {
    @ObservedObject var comparison: RunComparison

    var body: some View {
        VStack(spacing: 0) {
            RunComparisonTimeline(comparison: comparison)
            if let detail = comparison.splitDetail {
                SplitReturnStrip(detail: detail, cursor: comparison.baselineRotation)
            }
            if comparison.mode == .delta { RunComparisonDeltaChart(comparison: comparison) }
        }
    }
}
