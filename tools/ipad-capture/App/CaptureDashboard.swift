import SwiftUI

enum CaptureStage {
    case waiting, armed, preparing, recording, saving, interrupted, attention

    var title: String {
        switch self {
        case .waiting: return "Waiting to arm"
        case .armed: return "Armed"
        case .preparing: return "Preparing capture"
        case .recording: return "Recording"
        case .saving: return "Saving capture"
        case .interrupted: return "Capture interrupted"
        case .attention: return "Check capture"
        }
    }

    var icon: String {
        switch self {
        case .waiting: return "antenna.radiowaves.left.and.right"
        case .armed: return "dot.radiowaves.left.and.right"
        case .preparing: return "record.circle"
        case .recording: return "record.circle.fill"
        case .saving: return "arrow.down.circle.fill"
        case .interrupted, .attention: return "exclamationmark.triangle.fill"
        }
    }

    var color: Color {
        switch self {
        case .waiting, .armed, .preparing: return Color(red: 0.12, green: 0.27, blue: 0.52)
        case .recording, .saving: return Color(red: 0.68, green: 0.13, blue: 0.19)
        case .interrupted, .attention: return Color(red: 0.48, green: 0.27, blue: 0.03)
        }
    }

    var canStop: Bool { self == .preparing || self == .recording }
}

struct CaptureStageBanner: View {
    let stage: CaptureStage

    var body: some View {
        Label(stage.title, systemImage: stage.icon).font(.footnote.weight(.semibold))
            .foregroundStyle(.white).frame(maxWidth: .infinity, alignment: .leading).padding(
                .horizontal, 20
            ).padding(.vertical, 6).background(stage.color).accessibilityIdentifier("capture-stage")
    }
}

struct CaptureStatusPanel: View {
    let stage: CaptureStage
    let detail: String
    let notice: String?
    let beganAt: Date?
    let health: CaptureHealth
    let canStart: Bool
    let start: () -> Void
    let stop: () -> Void
    let retry: (() -> Void)?
    @State private var confirmingStop = false

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: 24) {
                    heading
                    Spacer(minLength: 0)
                    action.fixedSize(horizontal: true, vertical: false)
                }
                VStack(alignment: .leading, spacing: 16) {
                    heading
                    action
                }
            }
            if let beganAt, stage == .recording || stage == .saving {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    metrics(beganAt: beganAt, now: context.date)
                }
            }
            if let retry {
                Button("Retry listener", action: retry).buttonStyle(.bordered).tint(.white)
            }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(20).foregroundStyle(.white)
            .background(stage.color, in: RoundedRectangle(cornerRadius: 18)).alert(
                "Stop this capture?", isPresented: $confirmingStop
            ) {
                Button("Stop and save", role: .destructive, action: stop).accessibilityIdentifier(
                    "confirm-capture-stop")
                Button("Keep recording", role: .cancel) {}
            } message: {
                Text("The app will finish saving this capture. You can start a new one afterwards.")
            }
    }

    private var heading: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: stage.icon).font(.system(size: 40, weight: .semibold))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 5) {
                Text(stage.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
                Text(detail).font(.subheadline).accessibilityIdentifier("capture-status")
                if let notice, notice != detail {
                    Text(notice).font(.subheadline).accessibilityIdentifier(
                        stage == .interrupted ? "capture-interruption" : "capture-notice")
                }
            }
        }
    }

    @ViewBuilder private var action: some View {
        if stage.canStop {
            Button {
                confirmingStop = true
            } label: {
                Label("Stop capture", systemImage: "stop.fill").foregroundStyle(stage.color)
            }.accessibilityIdentifier("capture-stop").buttonStyle(.borderedProminent).tint(.white)
                .controlSize(.large)
        } else if stage != .saving {
            Button(action: start) {
                Label("Start capture", systemImage: "record.circle").foregroundStyle(stage.color)
            }.accessibilityIdentifier("capture-start").buttonStyle(.borderedProminent).tint(.white)
                .controlSize(.large).disabled(!canStart)
        }
    }

    @ViewBuilder private func metrics(beganAt: Date, now: Date) -> some View {
        let elapsed = clock(now.timeIntervalSince(beganAt))
        let recent = health.lastPacketAt.map { "\(clock(now.timeIntervalSince($0))) ago" }
        let healthy = health.healthyDuration(at: now).map(clock)
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .top, spacing: 22) {
                metric("Elapsed", elapsed)
                metric("Last packet", recent ?? "Waiting")
                metric("Steady traffic", healthy ?? "—")
            }
            VStack(alignment: .leading, spacing: 8) {
                metric("Elapsed", elapsed)
                metric("Last packet", recent ?? "Waiting")
                metric("Steady traffic", healthy ?? "—")
            }
        }
        if health.lastPacketAt != nil && !health.isReceiving(at: now) && stage == .recording {
            Label(
                "No matching packets in the last 5 seconds",
                systemImage: "exclamationmark.triangle.fill"
            ).font(.subheadline.weight(.semibold))
        }
    }

    private func metric(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.caption)
            Text(value).font(.headline.monospacedDigit())
        }.accessibilityElement(children: .combine)
    }

    private func clock(_ seconds: TimeInterval) -> String {
        Duration.seconds(max(0, seconds.rounded(.down))).formatted(
            .time(pattern: .hourMinuteSecond))
    }
}
