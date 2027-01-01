// A local navigation aid. Nothing here writes a decision or an edit to Gerardus.
import Foundation
import simd

struct SurveyReviewScope: Codable, Equatable {
    let service: String
    let cell: String
    let clip: String
    let run: String
    let header: String
    let startNS: String
    let frames: UInt64
    let model: String
    let drawn: String?
    let accepted: String?

    var key: String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        // IDs are arbitrary strings. Encoding the tuple avoids delimiter collisions.
        return "surveyReview.v1." + ((try? encoder.encode(self)) ?? Data()).base64EncodedString()
    }
}

struct SurveyReviewView: Codable, Equatable {
    enum CameraView: Codable, Equatable {
        case plan(PlanView)
        case perspective(CameraPose)
    }
    let frame: UInt64
    var camera: CameraView
    let layers: [String: Bool]
    let translation: SIMD3<Double>
    let rotation: SIMD4<Double>

    func matches(_ pose: SitePose) -> Bool {
        // A nudge does not necessarily change the selected record.
        simd_distance(translation, pose.translation) < 1e-6
            && abs(simd_dot(rotation, pose.rotation.vector)) > 1 - 1e-12
    }
}

struct SurveyReviewQueue: Codable, Equatable {
    enum Status: String, Codable, CaseIterable {
        case pending = "Pending"
        case blocked = "Blocked"
        case inspected = "Inspected"
    }

    struct Item: Identifiable, Codable, Equatable {
        var id = UUID()
        let name: String
        var view: SurveyReviewView
        var status = Status.pending
    }

    private(set) var items: [Item] = []
    var selected: UUID?

    var current: Item? { items.first { $0.id == selected } }

    var next: Item? {
        let start = items.firstIndex { $0.id == selected }.map { $0 + 1 } ?? 0
        return (items[start...] + items[..<start]).first { $0.status == .pending }
    }

    mutating func add(_ name: String, view: SurveyReviewView) -> Bool {
        let label = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !label.isEmpty,
            !items.contains(where: { $0.name.caseInsensitiveCompare(label) == .orderedSame })
        else { return false }
        let item = Item(name: label, view: view)
        items.append(item)
        selected = item.id
        return true
    }

    /// Start at real saved surfaces. Unpainted or missing approaches still need a named view.
    mutating func addCrossings(_ marks: [StreetMark], from view: SurveyReviewView) -> Int {
        guard case .plan(let original) = view.camera else { return 0 }
        let previous = selected
        let count = items.count
        for mark in marks
        where mark.kind == .surface && mark.tags[StreetUseTags.surface] == "crossing" {
            guard !mark.featureID.isEmpty, !mark.rowID.isEmpty, mark.points.count >= 3 else {
                continue
            }
            var plan = original
            plan.centre = mark.plan.reduce(.zero, +) / Double(mark.points.count)
            var bookmark = view
            bookmark.camera = .plan(plan)
            _ = add(mark.featureID + " · " + mark.rowID, view: bookmark)
        }
        selected = previous ?? items.first?.id
        return items.count - count
    }

    mutating func update(view: SurveyReviewView? = nil, status: Status = .pending) {
        guard let i = items.firstIndex(where: { $0.id == selected }) else { return }
        if let view { items[i].view = view }
        items[i].status = status
    }

    static func load(_ scope: SurveyReviewScope, defaults: UserDefaults = .standard) throws -> Self
    {
        guard let data = defaults.data(forKey: scope.key) else { return Self() }
        return try JSONDecoder().decode(Self.self, from: data)
    }

    func save(_ scope: SurveyReviewScope, defaults: UserDefaults = .standard) throws {
        defaults.set(try JSONEncoder().encode(self), forKey: scope.key)
    }
}

@available(macOS 15.0, *) @MainActor enum SurveyReview {
    enum Preset: String, CaseIterable {
        case registration = "Registration"
        case crossing = "Crossing"
    }

    // Each preset changes only these switches. A bookmark captures the very same set.
    private static let switches: [String: ReferenceWritableKeyPath<AppState, Bool>] = [
        "points": \.showPoints, "background": \.showBackground, "boxes": \.showBoxes,
        "clusters": \.showClusters, "trails": \.showTrails, "velocity": \.showVelocity,
        "labels": \.showTrackLabels, "grid": \.showGrid, "faces": \.showFaces,
        "cityTiles": \.showCityTiles, "aerial": \.alignment.showAerial,
        "footprints": \.alignment.showFootprints, "wallBoxes": \.alignment.showBoxes,
        "registered": \.alignment.showRegisteredScans, "observed": \.alignment.showObserved,
        "walls": \.alignment.showWallPlanes, "ground": \.alignment.showGroundMesh,
        "kerbs": \.alignment.showKerbs, "cityStreets": \.alignment.showCityStreets,
        "buildings": \.alignment.showBuildings, "markings": \.alignment.showLaneMarkings,
        "furniture": \.alignment.showStreetFurniture, "trees": \.alignment.showTrees,
        "residuals": \.alignment.showResiduals, "streetUse": \.streets.showStreetUse,
        "proposals": \.streets.proposals.visible, "traffic": \.streets.traffic.visible,
    ]

    static func layers(_ app: AppState) -> [String: Bool] {
        switches.mapValues { app[keyPath: $0] }
    }

    static func apply(_ layers: [String: Bool], to app: AppState) {
        for (name, path) in switches {
            if let on = layers[name], app[keyPath: path] != on { app[keyPath: path] = on }
        }
    }

    static func preset(_ preset: Preset, in app: AppState) {
        guard blocker(app) == nil else { return }
        let painting = preset == .crossing
        guard !painting || app.streets.canPaint else { return }
        app.streets.setPainting(painting)
        var visible: Set<String> = ["points", "background", "kerbs", "observed"]
        if painting {
            visible.formUnion(["streetUse", "markings"])
        } else {
            visible.formUnion([
                "registered", "walls", "ground", "faces", "footprints", "wallBoxes", "buildings",
                "residuals",
            ])
        }
        apply(
            Dictionary(uniqueKeysWithValues: switches.keys.map { ($0, visible.contains($0)) }),
            to: app)
    }

    static func scope(_ app: AppState) -> SurveyReviewScope? {
        let session = app.alignment
        guard let site = session.site, let run = app.currentRunID, !run.isEmpty,
            session.loadedRunID == run, app.sourceMode == .vrlog, app.totalFrames > 0,
            let reference = session.reference, session.pose != nil
        else { return nil }
        return SurveyReviewScope(
            service: session.serviceAddress.description, cell: site.l16Token, clip: site.clipID,
            run: run, header: app.reviewRecordingHeader ?? "",
            startNS: String(app.logStartTimestamp), frames: app.totalFrames,
            model: reference.modelID, drawn: session.selectedRecordID,
            accepted: session.acceptedRecord?.recordID)
    }

    static func blocker(_ app: AppState) -> String? {
        let painter = app.streets
        if app.runBrowserState.isLoadingReplay { return "Opening recording…" }
        if app.holdingRecording { return "Recording changed. Reopen the run." }
        if !app.isConnected { return "Waiting for connection…" }
        if !app.isStreamOpen || !app.hasPlaybackMetadata { return "Waiting for replay frames…" }
        if app.displayPlaybackMode != .replaySeekable || !app.isSeekable || app.totalFrames == 0 {
            return "Open a seekable recording."
        }
        if app.playbackControlsBusy || app.isSeekingInProgress { return "Seeking…" }
        if let busy = app.alignment.busy { return busy }
        if scope(app) == nil { return "Bind the recording and place its reference." }
        if painter.isLoading { return "Reading street marks…" }
        if painter.isSaving || painter.hasPendingSave || painter.edit.isDirty
            || !painter.drawing.isEmpty || painter.joinFirst != nil
        {
            return "Finish the street edit before changing views."
        }
        if app.camera.isActive || app.renderer?.cameraHolder == .drive
            || app.renderer?.isFlying == true
        {
            return "Release the camera first."
        }
        return nil
    }

    static func snapshot(_ app: AppState) -> SurveyReviewView? {
        guard blocker(app) == nil, let pose = app.alignment.pose,
            app.currentFrameIndex < app.totalFrames
        else { return nil }
        let camera: SurveyReviewView.CameraView
        if app.streets.isPainting, let plan = app.streets.plan {
            camera = .plan(plan)
        } else if let main = app.mainCamera {
            camera = .perspective(CameraPose(main))
        } else {
            return nil
        }
        return SurveyReviewView(
            frame: app.currentFrameIndex, camera: camera, layers: layers(app),
            translation: pose.translation, rotation: pose.rotation.vector)
    }

    static func restore(
        _ view: SurveyReviewView, scope expected: SurveyReviewScope, in app: AppState
    ) -> Bool {
        guard blocker(app) == nil, app.canRequestReviewFrame, expected == scope(app),
            let pose = app.alignment.pose, view.matches(pose), view.frame < app.totalFrames,
            let renderer = app.renderer
        else { return false }
        switch view.camera {
        case .plan(let plan):
            guard app.streets.canPaint else { return false }
            app.streets.setPainting(true)
            app.streets.restoreReviewPlan(plan)
        case .perspective(let pose):
            app.streets.setPainting(false)
            guard renderer.holdCamera(.fly, pose.applied(to: renderer.camera)) else { return false }
            renderer.releaseCamera(.fly, restore: false)
            app.camera.onCameraMoved()
        }
        apply(view.layers, to: app)
        app.showFrame(view.frame)
        return true
    }
}

@available(macOS 15.0, *) extension SurveyReview {
    private struct Context: Encodable {
        struct Crossing: Encodable {
            let featureID: String
            let rowID: String
            let stripes: Int?
            let gaps: Int?
            let widthM: Double?
        }

        let version = 1
        let scope: SurveyReviewScope?
        let site: String?
        let run: String?
        let frameMode: String?
        let source: String
        let frame: UInt64
        let timestampNS: String
        let paused: Bool
        let waitingFor: String?
        let view: SurveyReviewView?
        let dirty: Bool
        let marksLoaded: Bool
        let skippedMarks: Int
        let selectedMark: String?
        let crossings: [Crossing]
        let approach: String?
        let localStatus: SurveyReviewQueue.Status?
        let nextPending: String?
    }

    static func context(_ app: AppState, queue: SurveyReviewQueue) throws -> String {
        let painter = app.streets
        let run = app.runBrowserState.runs.first { $0.runId == app.currentRunID }
        let crossings = painter.edit.marks.compactMap { mark -> Context.Crossing? in
            guard mark.kind == .surface, mark.tags[StreetUseTags.surface] == "crossing" else {
                return nil
            }
            let pattern = CrosswalkPattern(mark)
            return Context.Crossing(
                featureID: mark.featureID, rowID: mark.rowID,
                stripes: pattern.map { $0.stripes.count - $0.gaps }, gaps: pattern?.gaps,
                widthM: pattern?.width)
        }
        let value = Context(
            scope: scope(app), site: app.alignment.site?.name, run: app.currentRunID,
            frameMode: run.map { $0.holdsFullFrames ? "full" : "foreground" },
            source: app.sourceMode.rawValue, frame: app.currentFrameIndex,
            timestampNS: String(app.currentTimestamp), paused: app.isPaused,
            waitingFor: blocker(app), view: snapshot(app),
            dirty: painter.edit.isDirty || !painter.drawing.isEmpty || painter.hasPendingSave,
            marksLoaded: painter.loadedToken != nil
                && painter.loadedToken == app.alignment.site?.l16Token && !painter.isLoading
                && painter.errorMessage == nil, skippedMarks: painter.skipped,
            selectedMark: painter.selectedKey, crossings: crossings, approach: queue.current?.name,
            localStatus: queue.current?.status, nextPending: queue.next?.name)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return String(decoding: try encoder.encode(value), as: UTF8.self)
    }
}
