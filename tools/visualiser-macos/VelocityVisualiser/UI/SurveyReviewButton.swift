import SwiftUI

@available(macOS 15.0, *) struct SurveyReviewButton: View {
    @ObservedObject var session: AlignmentSession
    @ObservedObject var painter: StreetPainterSession
    @ObservedObject var browser: RunBrowserState
    @EnvironmentObject var app: AppState
    @State private var presented = false

    var body: some View {
        Button("Review…") { presented.toggle() }.accessibilityLabel("Survey review").popover(
            isPresented: $presented
        ) {
            let scope = SurveyReview.scope(app)
            SurveyReviewPanel(session: session, painter: painter, browser: browser, scope: scope)
                .id(scope?.key)
        }
    }
}

@available(macOS 15.0, *) private struct SurveyReviewPanel: View {
    @ObservedObject var session: AlignmentSession
    @ObservedObject var painter: StreetPainterSession
    @ObservedObject var browser: RunBrowserState
    let scope: SurveyReviewScope?
    @EnvironmentObject var app: AppState
    @State private var queue = SurveyReviewQueue()
    @State private var label = ""
    @State private var message = ""
    @State private var loaded = false

    var body: some View {
        let blocker = SurveyReview.blocker(app)
        VStack(alignment: .leading, spacing: 10) {
            Text(session.site?.name ?? "Survey review").font(.headline)
            Text(
                blocker
                    ?? "Replay ready · frame \(app.currentFrameIndex) of \(app.totalFrames) (from 0)"
            ).font(.callout).accessibilityIdentifier("surveyReview.readiness")
            if let progress = session.progress, session.busy != nil {
                Text(progress.stage).font(.caption)
                if progress.fraction >= 0 { ProgressView(value: min(Double(progress.fraction), 1)) }
            }
            HStack {
                ForEach(SurveyReview.Preset.allCases, id: \.self) { preset in
                    Button(preset.rawValue) {
                        SurveyReview.preset(preset, in: app)
                        message = ""
                    }.disabled(blocker != nil || (preset == .crossing && !painter.canPaint))
                }
                Spacer()
                Button("Copy review context", action: copyContext).accessibilityIdentifier(
                    "surveyReview.copy")
            }
            if let problem = painter.errorMessage { Text(problem).foregroundStyle(.orange) }
            Divider()
            Text("Approaches on this Mac").font(.subheadline.bold())
            Text(
                "Bookmark the current view for each approach, including ones without paint. Inspection does not approve a crossing."
            ).font(.caption).foregroundStyle(.secondary).fixedSize(
                horizontal: false, vertical: true)
            controls.disabled(!loaded || blocker != nil)
            if !message.isEmpty { Text(message).font(.caption).textSelection(.enabled) }
        }.padding().frame(width: 400).onAppear {
            guard let scope else { return }
            do {
                queue = try SurveyReviewQueue.load(scope)
                loaded = true
            } catch { message = "Could not read the local checklist. Its data has been preserved." }
        }
    }

    @ViewBuilder private var controls: some View {
        HStack {
            TextField("Approach and span", text: $label)
            Button("Add view") {
                guard let view = SurveyReview.snapshot(app) else { return }
                var next = queue
                guard next.add(label, view: view) else {
                    message = "Choose a unique approach name."
                    return
                }
                if persist(next) { label = "" }
            }.disabled(label.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
        if painter.isPainting {
            Button("Add saved crossings") {
                guard let view = SurveyReview.snapshot(app) else { return }
                var next = queue
                let count = next.addCrossings(painter.edit.marks, from: view)
                if persist(next) {
                    message = "Added \(count) views. Choose Restore to visit the selected span."
                }
            }.disabled(
                painter.loadedToken == nil || painter.loadedToken != session.site?.l16Token
                    || painter.errorMessage != nil)
        }
        if let item = queue.current {
            Menu {
                ForEach(queue.items) { row in
                    Button("\(row.name) · \(row.status.rawValue)") { open(row) }
                }
            } label: {
                Text(item.name)
            }
            HStack {
                Button("Restore") { open(item) }
                Button("Update view") {
                    guard let view = SurveyReview.snapshot(app) else { return }
                    var next = queue
                    next.update(view: view)
                    persist(next)
                }
                Button("Next unresolved") { if let next = queue.next { open(next) } }.disabled(
                    queue.next == nil)
            }
            Picker(
                "Local status",
                selection: Binding(
                    get: { item.status },
                    set: { value in
                        var next = queue
                        next.update(status: value)
                        persist(next)
                    })
            ) {
                ForEach(SurveyReviewQueue.Status.allCases, id: \.self) { status in
                    Text(status.rawValue).tag(status)
                }
            }.pickerStyle(.segmented)
            Text(
                "\(queue.items.count) views · \(queue.items.filter { $0.status == .pending }.count) pending · \(queue.items.filter { $0.status == .blocked }.count) blocked"
            ).font(.caption)
        }
    }

    private func open(_ item: SurveyReviewQueue.Item) {
        guard let scope, SurveyReview.restore(item.view, scope: scope, in: app) else {
            message = "Check the recording, pose and camera before restoring this view."
            return
        }
        var next = queue
        next.selected = item.id
        guard persist(next) else { return }
        message = "Requested frame \(item.view.frame). Check the displayed frame before inspection."
    }

    @discardableResult private func persist(_ next: SurveyReviewQueue) -> Bool {
        guard let scope, scope == SurveyReview.scope(app), loaded else { return false }
        do {
            try next.save(scope)
            queue = next
            message = ""
            return true
        } catch {
            message = "Could not save this local view."
            return false
        }
    }

    private func copyContext() {
        do {
            let json = try SurveyReview.context(app, queue: queue)
            NSPasteboard.general.clearContents()
            message =
                NSPasteboard.general.setString(json, forType: .string)
                ? "Copied review context." : "Could not copy review context."
        } catch { message = "Could not encode the current view." }
    }
}
