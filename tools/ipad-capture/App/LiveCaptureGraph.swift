import Charts
import SwiftUI

@MainActor final class CaptureTrafficFeed: ObservableObject {
    @Published var monitor = PacketMonitor()
}

struct LiveCaptureGraph: View {
    @ObservedObject var feed: CaptureTrafficFeed
    let filter: PacketSizeFilter
    @State private var selectedTime: Date?
    @State private var scale = PacketRateScale()
    private let previewColor = Color.blue
    private let recordingColor = Color.red

    var body: some View {
        if let window = feed.monitor.window(filter: filter) {
            if window.liveRate == nil {
                TimelineView(.periodic(from: .now, by: 0.1)) { context in
                    if let paused = pausedWindow(at: context.date) { graph(paused) }
                }
            } else {
                graph(window)
            }
        } else if #available(iOS 17.0, *) {
            ContentUnavailableView("Waiting for UDP listener", systemImage: "waveform").frame(
                minHeight: 150)
        } else {
            Label("Waiting for UDP listener", systemImage: "waveform")
                .font(.headline).foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, minHeight: 150)
        }
    }

    private func pausedWindow(at now: Date) -> PacketMonitor.Window? {
        // Keep the presentation window aligned while no socket is publishing samples.
        var monitor = feed.monitor
        monitor.advance(to: now)
        return monitor.window(filter: filter)
    }

    private func graph(_ window: PacketMonitor.Window) -> some View {
        let peak = window.completed.compactMap { $0.counts?.rate }.max() ?? 0
        let ceiling = max(scale.ceiling, PacketRateScale.target(for: peak))
        let gaugeCeiling = max(ceiling, PacketRateScale.target(for: window.liveRate ?? 0))
        return VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 14) {
                Label("Preview", systemImage: "circle.fill").foregroundStyle(previewColor)
                Label("Recording", systemImage: "circle.fill").foregroundStyle(recordingColor)
            }.font(.caption)
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: 12) {
                    rateChart(window, ceiling: ceiling).frame(minWidth: 255)
                    liveGauge(window, ceiling: gaugeCeiling).frame(minWidth: 100)
                }
                VStack(alignment: .leading, spacing: 8) {
                    rateChart(window, ceiling: ceiling)
                    liveGauge(window, ceiling: gaugeCeiling)
                }
            }
        }
        .onAppear { scale.update(peak: peak, at: window.end) }
        .onChange(of: window.end) { sample in scale.update(peak: peak, at: sample) }
    }

    @ViewBuilder private func rateChart(_ window: PacketMonitor.Window, ceiling: Double) -> some View {
        let chart = Chart {
            ForEach(window.completed) { bin in completedBin(bin, ceiling: ceiling) }
            if let selectedTime,
                let selected = window.completed.first(where: {
                    $0.start <= selectedTime && selectedTime < $0.end
                })
            {
                RuleMark(x: .value("Selected slot", selected.start)).foregroundStyle(.secondary)
                    .annotation(position: .top) {
                        Group {
                            if let counts = selected.counts {
                                Text(
                                    "\(counts.rate.formatted(.number.precision(.fractionLength(0)))) packets/s"
                                )
                            } else {
                                Text("Listener unavailable")
                            }
                        }.font(.caption).padding(4).background(
                            .regularMaterial, in: RoundedRectangle(cornerRadius: 4))
                    }
            }
        }.chartXScale(domain: window.start...window.end).chartYScale(domain: 0...ceiling)
            .chartXAxis {
                timeAxis(window.completed.map(\.start) + [window.end])
            }.chartYAxis { AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) }
            .chartYAxisLabel("Packets/s").frame(height: 150).accessibilityLabel(
                "Packet arrival rate over the last five seconds")
        if #available(iOS 17.0, *) {
            chart.chartXSelection(value: $selectedTime)
        } else {
            chart.chartOverlay { proxy in
                GeometryReader { geometry in
                    Rectangle().fill(.clear).contentShape(Rectangle())
                        .onTapGesture { point in
                            let plot = geometry[proxy.plotAreaFrame]
                            selectedTime = plot.contains(point) ? proxy.value(atX: point.x - plot.minX, as: Date.self) : nil
                        }
                }
            }
        }
    }

    @ChartContentBuilder private func completedBin(
        _ bin: PacketMonitor.Bin, ceiling: Double
    ) -> some ChartContent {
        if let counts = bin.counts {
            if counts.total == 0 {
                RectangleMark(
                    xStart: .value("Start", bin.start), xEnd: .value("End", bin.end),
                    yStart: .value("Zero", 0.0), yEnd: .value("Observed zero", ceiling * 0.014)
                ).foregroundStyle(previewColor.opacity(0.35)).accessibilityLabel("Observed")
                    .accessibilityValue("Zero packets/s")
            }
            if counts.preview > 0 {
                RectangleMark(
                    xStart: .value("Start", bin.start), xEnd: .value("End", bin.end),
                    yStart: .value("Zero", 0.0),
                    yEnd: .value("Preview packets/s", counts.previewRate)
                ).foregroundStyle(previewColor)
            }
            if counts.recording > 0 {
                RectangleMark(
                    xStart: .value("Start", bin.start), xEnd: .value("End", bin.end),
                    yStart: .value("Preview packets/s", counts.previewRate),
                    yEnd: .value("Total packets/s", counts.rate)
                ).foregroundStyle(recordingColor)
            }
        }
    }

    private func timeAxis(_ dates: [Date]) -> some AxisContent {
        AxisMarks(values: dates) { value in
            if let time = value.as(Date.self) {
                let slot = Int64((time.timeIntervalSince1970 * 10).rounded())
                let whole = slot.isMultiple(of: 10)
                let halfway = slot.isMultiple(of: 5)
                AxisGridLine(stroke: StrokeStyle(lineWidth: halfway ? 0.8 : 0.35)).foregroundStyle(
                    Color.secondary.opacity(whole ? 0.42 : halfway ? 0.26 : 0.13))
                AxisTick(length: whole ? 5 : halfway ? 3 : 1).foregroundStyle(
                    Color.secondary.opacity(halfway ? 0.7 : 0.3))
                if whole {
                    AxisValueLabel {
                        Text(
                            time,
                            format: .dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits)
                                .second(.twoDigits)
                        ).font(.caption2.monospacedDigit())
                    }
                }
            }
        }
    }

    private func liveGauge(_ window: PacketMonitor.Window, ceiling: Double) -> some View {
        let rate = window.liveRate
        let reading = rate.map { PacketRateScale.compactRate($0) }
        let fullReading = rate.map { $0.formatted(.number.precision(.fractionLength(0))) }
        return VStack(spacing: 4) {
            Text("Live estimate").font(.caption.weight(.semibold))
            Gauge(value: rate ?? 0, in: 0...ceiling) {
                Text("Live packets per second")
            } currentValueLabel: {
                Text(reading ?? "—").monospacedDigit().lineLimit(1).minimumScaleFactor(0.55)
            }.gaugeStyle(.accessoryCircularCapacity).tint(
                window.isRecording ? recordingColor : previewColor
            ).accessibilityLabel("Live arrival rate").accessibilityValue(
                fullReading.map { "\($0) packets per second" } ?? "Listener paused"
            ).accessibilityIdentifier("live-rate-gauge")
            Text(rate == nil ? "Listener paused" : "Packets/s").font(.caption2).foregroundStyle(
                .secondary)
        }
    }
}
