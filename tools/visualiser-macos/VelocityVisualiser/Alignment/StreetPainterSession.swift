// StreetPainterSession.swift
// State behind the street painter: the operator marks a site's street use
// (surfaces, travel lanes, parked-car spaces and driveways) from a top-down
// plan view over the reference the alignment pane placed, and saves the
// marks to Gerardus in one batch (Gerardus docs/plans/VECTOR-MAP.md §4.1).
//
// The painter replaces the web street editor (web/src/routes/lidar/streets),
// whose logic it ports: StreetGeometry for the snap preview, rows of spaces
// and a lane's direction; StreetUseEditor for the marks, the save diff, and
// Undo and Redo.
//
// The operator's path, one RPC per step:
//
//   Place from hint  (the alignment pane) streams the street layers with the
//                    reference; then ListStreetUse reads the site's marks
//   Paint            nothing on the wire: marks change locally, with a snap
//                    preview against kerbs, centrelines, box walls and the
//                    other marks within 0.5 m
//   Save             EditStreetUse with every change since the marks were
//                    read, all or nothing; Gerardus snaps, drapes and checks
//                    each, and the marks it answers with replace the local
//                    ones, problems beside the marks they name
//
// While painting, the camera is locked to the plan view (PlanView): it looks
// straight down the site frame, north up, and pans and zooms but does not
// turn. Leaving paint mode puts back the camera the operator had.

import Combine
import CoreGraphics
import Foundation
import GRPCCore
import simd

/// Where the painter's overlay and camera go. MetalRenderer is the real one.
protocol StreetPaintSink: AnyObject {
    func setStreetOverlay(_ vertices: StreetOverlayVertices?)
    /// Locks the camera to the plan view. The first call while unlocked
    /// keeps the camera it replaces, for `exitPlanView()` to put back.
    func setPlanCamera(_ camera: Camera)
    /// Unlocks the camera and puts back the one kept.
    func exitPlanView()
}

/// What the street painter snaps to and stands on, from the reference the
/// alignment session streamed.
struct StreetReference: Sendable {
    var kerbs: [StreetGeometry.SnapTarget] = []
    var editableKerbs: [Gerardus_Align_V1alpha1_LineFeature] = []
    /// The City's centrelines; absent city data provides no road snap targets.
    var centrelines: [StreetGeometry.SnapTarget] = []
    /// Box walls' feet and footprint outlines.
    var walls: [StreetGeometry.SnapTarget] = []
    /// Painted markings Gerardus traced (W5), where the paint is: not the
    /// public rows placed on a centreline or at an intersection.
    var markings: [StreetGeometry.SnapTarget] = []
    /// The lane, centre and edge lines among them: what bounds a lane.
    var laneLines: [StreetGeometry.SnapTarget] = []
    /// Signs' positions (W6), where Split at sign cuts a lane.
    var signs: [PlanPoint] = []
    var ground = GroundSurface()
    /// The street layers' draped vertices, for a click where there is no
    /// ground mesh.
    private var heights: [(point: PlanPoint, z: Double)] = []

    init() {}

    init(geometry: ReferenceGeometry) {
        kerbs = geometry.kerbs.enumerated().map { Self.target($1, layer: .kerb, index: $0) }
        editableKerbs = geometry.kerbs.filter {
            $0.kind == .kerb && !$0.closed && !$0.featureID.isEmpty && !$0.sourceVersion.isEmpty
                && $0.tags["source"] == "datasf" && $0.xyz.count >= 6
                && $0.xyz.count.isMultiple(of: 3) && $0.xyz.allSatisfy(\.isFinite)
        }
        let streets = geometry.cityStreets
        centrelines = streets.enumerated().map { Self.target($1, layer: .centreline, index: $0) }
        walls = (geometry.boxes + geometry.footprints).enumerated().map {
            Self.target($1, layer: .wall, index: $0)
        }.filter { !$0.points.isEmpty }
        for (i, feature) in geometry.laneMarkings.enumerated() where Self.isPaint(feature) {
            let target = Self.target(feature, layer: .marking, index: i)
            guard !target.points.isEmpty else { continue }
            markings.append(target)
            if Self.boundsLane(feature), !target.closed, target.points.count >= 2 {
                laneLines.append(target)
            }
        }
        signs = geometry.streetFurniture.filter { $0.kind == .sign }.compactMap(Self.centre)
        ground = GroundSurface(heightfields: geometry.groundMesh)
        for feature in geometry.kerbs + streets {
            for i in stride(from: 0, to: feature.xyz.count - 2, by: 3) {
                heights.append(
                    (
                        PlanPoint(Double(feature.xyz[i]), Double(feature.xyz[i + 1])),
                        Double(feature.xyz[i + 2])
                    ))
            }
        }
    }

    var targets: [StreetGeometry.SnapTarget] { kerbs + centrelines + walls }

    /// A marking where the paint is. The public rows carry `position`
    /// (`centreline` or `intersection`): a bike lane drawn on its street's
    /// centreline, a crosswalk at its intersection's point.
    static func isPaint(_ f: Gerardus_Align_V1alpha1_LineFeature) -> Bool {
        (f.tags["position"] ?? "").isEmpty
    }

    /// A line along a lane's side: a lane, centre or edge line.
    static func boundsLane(_ f: Gerardus_Align_V1alpha1_LineFeature) -> Bool {
        ["lane_line", "centre_line", "edge_line"].contains(f.tags["marking"] ?? "")
    }

    /// A feature's mean position across the ground.
    static func centre(_ f: Gerardus_Align_V1alpha1_LineFeature) -> PlanPoint? {
        let n = f.xyz.count / 3
        guard n > 0 else { return nil }
        var sum = PlanPoint(0, 0)
        for i in 0..<n { sum += PlanPoint(Double(f.xyz[3 * i]), Double(f.xyz[3 * i + 1])) }
        return sum / Double(n)
    }

    /// How far from a click on a lane a sign may stand and still be where
    /// Split at sign cuts it.
    static let signReachM = 5.0

    /// The sign nearest p within reach, if any.
    func sign(near p: PlanPoint) -> PlanPoint? {
        signs.filter { StreetGeometry.distance($0, p) <= Self.signReachM }.min {
            StreetGeometry.distance($0, p) < StreetGeometry.distance($1, p)
        }
    }

    /// How far a street vertex may lie from a click and still lend it its
    /// height, when there is no ground mesh.
    static let heightReachM = 60.0

    /// The ground's height under p: the ground mesh, else the nearest street
    /// vertex's, else 0, which Gerardus drapes like any other height.
    func groundZ(at p: PlanPoint) -> Double {
        if let z = ground.height(at: p) { return z }
        var best: (d: Double, z: Double)?
        for h in heights {
            let d = simd_length_squared(h.point - p)
            if best == nil || d < best!.d { best = (d, h.z) }
        }
        if let best, best.d <= Self.heightReachM * Self.heightReachM { return best.z }
        return 0
    }

    /// A feature's vertices across the ground. A box wall is a vertical
    /// rectangle, so its corners fall in pairs: repeats are dropped, leaving
    /// the wall's foot.
    static func target(
        _ feature: Gerardus_Align_V1alpha1_LineFeature, layer: StreetGeometry.SnapTarget.Layer,
        index: Int
    ) -> StreetGeometry.SnapTarget {
        var points = [PlanPoint]()
        for i in stride(from: 0, to: feature.xyz.count - 2, by: 3) {
            let p = PlanPoint(Double(feature.xyz[i]), Double(feature.xyz[i + 1]))
            if let last = points.last, StreetGeometry.distance(last, p) < 1e-6 { continue }
            points.append(p)
        }
        var closed = feature.closed
        if points.count > 1, let first = points.first, let last = points.last,
            StreetGeometry.distance(first, last) < 1e-6
        {
            points.removeLast()
        }
        if points.count < 3 { closed = false }
        let id = feature.featureID.isEmpty ? "\(layer.rawValue)-\(index)" : feature.featureID
        return StreetGeometry.SnapTarget(id: id, layer: layer, points: points, closed: closed)
    }
}

@available(macOS 15.0, *) @MainActor final class StreetPainterSession: ObservableObject {
    /// The editor's name, kept by Settings and the painter's Save.
    static let authorKey = "streets.author"

    /// How far, in points of the view, a press may move and still be a click.
    static let clickSlopPoints: CGFloat = 4
    static let vertexHitPoints: Double = 8
    static let edgeHitPoints: Double = 6
    static let markHitPoints: Double = 8
    /// The scale the overlay's handles assume outside the plan view.
    static let defaultMetresPerPoint = 0.05

    // MARK: - Published state

    @Published private(set) var isPainting = false
    @Published var tool: StreetPaintTool = .select {
        didSet {
            guard tool != oldValue else { return }
            lineAction = nil
            drawing = []
            cursor = nil
            joinFirst = nil
            joinMessage = nil
            refresh()
        }
    }
    /// What a new mark's tags start as.
    @Published var fields = StreetUseTags.Fields() { didSet { refresh() } }
    /// How deep a row of spaces is, and whether it goes away from the street.
    @Published var rowDepthM = 2.4 { didSet { refresh() } }
    @Published var rowFlip = false { didSet { refresh() } }
    @Published private(set) var edit = StreetEditState()
    @Published var selectedKey: String? { didSet { if selectedKey != oldValue { refresh() } } }
    /// The vertices placed so far for the tool in hand.
    @Published private(set) var drawing: [SIMD3<Double>] = []
    /// Where the next vertex would go, and whether it snapped there.
    @Published private(set) var cursor: (point: SIMD3<Double>, snapped: Bool)?
    @Published var note = ""
    /// The site whose marks are held, once ListStreetUse has answered.
    @Published private(set) var loadedToken: String?
    @Published private(set) var isLoading = false
    @Published private(set) var isSaving = false
    @Published private(set) var errorMessage: String?
    @Published private(set) var savedMessage: String?
    /// Join lanes: the lane clicked first, and why the last join was refused
    /// (or what to click next).
    @Published private(set) var joinFirst: String?
    @Published private(set) var joinMessage: String?
    /// The last save's problems, by the feature they name, and those naming
    /// none.
    @Published private(set) var problemsByID: [String: [String]] = [:]
    @Published private(set) var generalProblems: [String] = []
    /// Features ListStreetUse sent that the painter cannot draw.
    @Published private(set) var skipped = 0
    /// Why the server has no street use, when it answered UNIMPLEMENTED.
    @Published private(set) var unsupported: String?
    /// Whether the marks are drawn while not painting.
    @Published var showStreetUse = true { didSet { refresh() } }
    /// Keep the complete intent after a lost response; retries must not create
    /// another mark or silently adopt newer row preconditions.
    private var pendingSave: Gerardus_Align_V1alpha1_EditStreetUseRequest?
    var hasPendingSave: Bool { pendingSave != nil }
    @Published private(set) var conflictingMarks: [StreetMark] = []
    /// Why the camera pane will not give up the camera now (an orbit is
    /// playing, or the camera is flying); nil when it will. The camera pane
    /// sets it: paint mode and the pane's orbit and flight exclude each
    /// other, as their holds on the renderer's camera do.
    @Published var cameraBlocker: String?

    // MARK: - Collaborators

    let alignment: AlignmentSession
    weak var sink: StreetPaintSink? { didSet { refresh() } }
    /// Mark selection and pose changes can move a paused view without a mouse event.
    var onCameraMoved: () -> Void = {}
    /// The plan view while painting, and kept for the next time at this site.
    private(set) var plan: PlanView?
    private var planToken: String?
    /// The Metal view's size, in points; AppState keeps it current.
    var viewSize = CGSize(width: 800, height: 600) {
        didSet { if viewSize != oldValue, isPainting { refresh() } }
    }
    private(set) var reference = StreetReference()
    private var subscriptions = Set<AnyCancellable>()
    private var keyCounter = 0
    private var loading: Task<Void, Never>?

    private enum Gesture {
        /// The left button is down and has not moved far: a click so far.
        case pending(start: CGPoint, last: CGPoint)
        case panning(last: CGPoint)
        /// Dragging a vertex of a mark.
        case vertex(key: String, index: Int, start: CGPoint)
        /// Dragging a vertex added on an edge, before `index`.
        case insert(key: String, index: Int, start: CGPoint)
        case rightPending(start: CGPoint, last: CGPoint)
        case rightPanning(last: CGPoint)
    }
    private var gesture: Gesture?
    /// Where the vertex being dragged is now.
    private var dragPoint: SIMD3<Double>?

    /// The traffic layer drawn under the marks (lane painter Item 1).
    let traffic: StreetTrafficLayer
    /// Gerardus's lane proposals and their review (Item 2).
    let proposals: StreetProposals

    /// velocity.report's lane snapshot route (Item 4).
    private let snapshots: LaneSnapshotSink
    /// The features the last save returned, for the snapshot; nil until a
    /// save in this session.
    private(set) var savedFeatures: [Gerardus_Align_V1alpha1_StreetUseFeature]?
    /// A saved state velocity.report has not been sent yet: the standing
    /// notice until it is.
    @Published private(set) var snapshotUnsent = false
    @Published private(set) var isSendingSnapshot = false
    @Published private(set) var snapshotMessage: String?
    @Published private(set) var snapshotError: String?
    /// A snapshot request whose outcome is not known: retried unchanged.
    private(set) var pendingSnapshot: LaneSnapshotRequest?
    /// Called with the site's cell after every save or proposal review sent,
    /// whatever its outcome, for the city's Lanes to review counts.
    var onLanesChanged: ((String) -> Void)?

    init(
        alignment: AlignmentSession, laneFields: LaneFieldSource = VelocityReportLaneFieldClient(),
        snapshots: LaneSnapshotSink = VelocityReportLaneSnapshotClient()
    ) {
        self.alignment = alignment
        self.snapshots = snapshots
        self.traffic = StreetTrafficLayer(alignment: alignment, source: laneFields)
        self.proposals = StreetProposals(alignment: alignment)
        alignment.$reference.sink { [weak self] summary in
            self?.referenceChanged(placed: summary != nil)
        }.store(in: &subscriptions)
        alignment.$pose.sink { [weak self] pose in self?.poseChanged(pose) }.store(
            in: &subscriptions)
        alignment.$availability.sink { [weak self] availability in
            if case .available = availability { return }
            self?.setPainting(false)
        }.store(in: &subscriptions)
        traffic.onChange = { [weak self] in self?.refresh() }
        proposals.onChange = { [weak self] in self?.refresh() }
        proposals.onReviewed = { [weak self] cell in self?.onLanesChanged?(cell) }
    }

    // MARK: - Paint mode

    /// Why paint mode cannot start now; nil when it can.
    var paintBlocker: String? {
        if let cameraBlocker { return cameraBlocker }
        if !alignment.isAvailable { return "No Gerardus server has answered." }
        if alignment.site == nil || alignment.pose == nil || alignment.reference == nil {
            return
                "Place the sensor from its hint first: the plan view is drawn over the placed reference."
        }
        if let unsupported { return unsupported }
        return nil
    }

    var canPaint: Bool { paintBlocker == nil }

    func togglePainting() { setPainting(!isPainting) }

    /// Enters paint mode, snapping the camera to the plan view over the
    /// sensor, or leaves it and puts back the camera the operator had.
    func setPainting(_ on: Bool) {
        if on {
            guard !isPainting, canPaint, let pose = alignment.pose, let site = alignment.site else {
                return
            }
            if plan == nil || planToken != site.l16Token {
                let centre = PlanPoint(pose.translation.x, pose.translation.y)
                plan = PlanView(centre: centre, groundZ: reference.groundZ(at: centre))
                planToken = site.l16Token
            }
            isPainting = true
            pushCamera()
            if loadedToken != site.l16Token, !isLoading { scheduleLoad() }
        } else {
            guard isPainting else { return }
            isPainting = false
            drawing = []
            cursor = nil
            gesture = nil
            dragPoint = nil
            sink?.exitPlanView()
            onCameraMoved()
        }
        refresh()
    }

    /// `pose` is the pose about to be drawn, when it is not yet the session's.
    private func pushCamera(pose next: SitePose? = nil) {
        guard isPainting, let plan, let pose = next ?? alignment.pose else { return }
        let aspect = viewSize.height > 0 ? Float(viewSize.width / viewSize.height) : 1
        sink?.setPlanCamera(plan.camera(pose: pose, aspectRatio: aspect))
        onCameraMoved()
    }

    private func poseChanged(_ pose: SitePose?) {
        guard isPainting else { return }
        if let pose {
            pushCamera(pose: pose)
            // The run's field is in the sensor frame and moves with the pose;
            // the pose is published before the session holds it.
            if traffic.shown?.frame == .sensor {
                DispatchQueue.main.async { [weak self] in self?.refresh() }
            }
        } else {
            setPainting(false)
        }
    }

    /// The reference was placed, restyled or cleared. Its street layers and
    /// ground are what the painter snaps to and stands on; a newly placed
    /// site's marks are read.
    private func referenceChanged(placed: Bool) {
        guard placed else {
            setPainting(false)
            reference = StreetReference()
            if loadedToken != nil {
                loadedToken = nil
                edit = StreetEditState()
                selectedKey = nil
                problemsByID = [:]
                generalProblems = []
                skipped = 0
                unsupported = nil
                savedMessage = nil
                errorMessage = nil
            }
            refresh()
            return
        }
        // Published before the session's own `reference` changes, but after
        // the geometry it summarises is in place.
        reference = alignment.referenceGeometry.map(StreetReference.init) ?? StreetReference()
        if let token = alignment.site?.l16Token, token != loadedToken, !isLoading,
            unsupported == nil
        {
            scheduleLoad()
        }
        refresh()
    }

    // MARK: - Loading and saving

    /// The task reading the marks, for tests to await.
    var pendingLoad: Task<Void, Never>? { loading }

    /// Marked loading at once, so a second change before the task starts
    /// does not ask again.
    private func scheduleLoad() {
        isLoading = true
        loading = Task { [weak self] in await self?.load() }
    }

    /// Reads the site's marks (ListStreetUse), dropping any unsaved changes.
    ///
    /// Written without a `defer` or an early return inside `do`, as
    /// AlignmentSession.register() is: in that shape the test host aborted
    /// in swift_task_dealloc on the Xcode 26 toolchain.
    func load() async {
        guard let client = alignment.gerardusClient, let token = alignment.site?.l16Token else {
            isLoading = false
            return
        }
        isLoading = true
        errorMessage = nil
        var features: [Gerardus_Align_V1alpha1_StreetUseFeature]?
        var failure: Error?
        do { features = try await client.listStreetUse(l16Token: token) } catch { failure = error }
        isLoading = false
        // The site changed while this was asked.
        guard alignment.site?.l16Token == token else { return }
        if let features {
            pendingSave = nil
            conflictingMarks = []
            let read = StreetUseEditing.marks(from: features)
            edit = StreetEditState(base: read.marks)
            skipped = read.skipped
            loadedToken = token
            await proposals.load()
            selectedKey = nil
            drawing = []
            problemsByID = [:]
            generalProblems = []
            unsupported = nil
        } else if let rpc = failure as? RPCError, rpc.code == .unimplemented {
            unsupported =
                "This Gerardus has no street use: it answered ListStreetUse UNIMPLEMENTED."
            loadedToken = nil
            setPainting(false)
        } else if let failure {
            errorMessage = "No street use read: " + GerardusClientError.describe(failure)
        }
        refresh()
    }

    /// Why Save is off now, one line each; empty when it is on.
    func saveBlockers(author: String) -> [String] {
        var reasons = [String]()
        if loadedToken == nil { reasons.append("No marks read for this site yet.") }
        if !edit.isDirty { reasons.append("No changes to save.") }
        if edit.marks.contains(where: {
            $0.kind == .stopLine
                && ($0.tags["source_ref"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    .isEmpty
        }) {
            reasons.append("Enter a measurement source for the painted stop line.")
        }
        let overrides = edit.pendingEdits.map(\.upsert).filter { $0.kind == .kerbOverride }
        if !overrides.isEmpty {
            let record = alignment.acceptedRecord
            if !supportsKerbOverrides || record == nil
                || alignment.pose != record.map({ SitePose($0.pose) })
                || overrides.contains(where: {
                    $0.tags["reference_bundle"] != alignment.preparedSite?.bundleID
                        || $0.tags["placement_record"] != record?.recordID
                })
            {
                reasons.append("Reopen this kerb's accepted placement and reference before saving.")
            }
        }
        if !drawing.isEmpty { reasons.append("Finish or cancel the mark being drawn first.") }
        if author.trimmingCharacters(in: .whitespaces).isEmpty {
            reasons.append(
                "No author: type your name in Author; Gerardus records who marked each feature.")
        }
        if isSaving {
            reasons.append("Saving.")
        } else if isLoading {
            reasons.append("Reading the marks.")
        }
        return reasons
    }

    /// Sends every change since the marks were read as one EditStreetUse,
    /// all or nothing, then draws the marks Gerardus answers with: it snaps
    /// and drapes every vertex, so they are not quite the ones sent.
    func save(author: String) async {
        guard saveBlockers(author: author).isEmpty, let client = alignment.gerardusClient,
            let token = loadedToken
        else { return }
        let edits = edit.pendingEdits
        var request = Gerardus_Align_V1alpha1_EditStreetUseRequest()
        request.l16Token = token
        request.author = author.trimmingCharacters(in: .whitespaces)
        request.note = note.trimmingCharacters(in: .whitespacesAndNewlines)
        request.edits = edits
        let retrying = pendingSave != nil
        if let pendingSave {
            request.requestID = pendingSave.requestID
            guard request == pendingSave else {
                errorMessage =
                    "An earlier save has an unknown outcome. Keep its draft unchanged to retry, or reload the marks before making a new save."
                return
            }
        } else {
            request.requestID = UUID().uuidString
        }
        pendingSave = request
        isSaving = true
        errorMessage = nil
        savedMessage = nil
        var response: Gerardus_Align_V1alpha1_EditStreetUseResponse?
        do { response = try await client.editStreetUse(request) } catch {
            errorMessage = "Draft kept: " + GerardusClientError.describe(error)
            if let rpc = error as? RPCError, rpc.code == .aborted {
                // Read current state separately: never overwrite the draft or
                // automatically retry it against the newly read row IDs.
                if let latest = try? await client.listStreetUse(l16Token: token) {
                    conflictingMarks = StreetUseEditing.marks(from: latest).marks
                }
                errorMessage =
                    "Conflict: your draft is kept. Reload marks to discard it and start from the current version."
            } else if !retrying && GerardusClientError.isDefiniteRejection(error) {
                // Correct rejected geometry without discarding other drafts.
                pendingSave = nil
            }
        }
        isSaving = false
        // An approval adopts its proposal; a lost answer may have been applied.
        onLanesChanged?(token)
        if let response, loadedToken == token { saved(response, sent: edits.count) }
    }

    private func saved(_ response: Gerardus_Align_V1alpha1_EditStreetUseResponse, sent: Int) {
        pendingSave = nil
        savedFeatures = response.features
        snapshotUnsent = true
        pendingSnapshot = nil
        snapshotMessage = nil
        snapshotError = nil
        conflictingMarks = []
        let read = StreetUseEditing.marks(from: response.features)
        edit = StreetEditState(base: read.marks)
        skipped = read.skipped
        let mapped = StreetUseEditing.mapProblems(
            response.problems, ids: read.marks.map(\.featureID))
        problemsByID = mapped.byID
        generalProblems = mapped.general
        selectedKey = nil
        note = ""
        let n = read.marks.count
        let flagged = response.problems.count
        savedMessage =
            "Saved \(sent) change\(sent == 1 ? "" : "s"); Gerardus holds \(n) mark\(n == 1 ? "" : "s") for this site"
            + (flagged > 0
                ? ", with \(flagged) problem\(flagged == 1 ? "" : "s") to look at." : ".")
        refresh()
    }

    // MARK: - Send lanes to velocity.report (Item 4)

    /// Why the snapshot cannot be sent now; nil when it can.
    func snapshotBlocker(author: String) -> String? {
        if savedFeatures == nil {
            return "Save the street use first: the snapshot is what Gerardus returned."
        }
        if isSendingSnapshot { return "Sending." }
        if author.trimmingCharacters(in: .whitespaces).isEmpty { return "Give an author." }
        if alignment.acceptedRecord == nil {
            return
                "Accept a pose for this capture first: a snapshot without a pose cannot place lanes in the sensor frame."
        }
        return nil
    }

    /// Writes the saved street use to velocity.report as a lane snapshot,
    /// with the accepted record that places it. A request whose outcome is
    /// unknown is retried unchanged; a refusal is shown and not retried.
    func sendSnapshot(author: String) async {
        guard snapshotBlocker(author: author) == nil, let features = savedFeatures,
            let record = alignment.acceptedRecord, let token = loadedToken
        else { return }
        let request =
            pendingSnapshot
            ?? LaneSnapshotRequest(
                requestID: UUID().uuidString,
                sensorID: record.sensorID.isEmpty
                    ? (alignment.site?.sensorID ?? "") : record.sensorID, recordID: record.recordID,
                pose: LaneSnapshotRequest.pose(record.pose),
                author: author.trimmingCharacters(in: .whitespaces),
                gerardusVersion: alignment.serverInfo?.serverVersion ?? "",
                gerardusAddress: alignment.serviceAddress.description,
                features: LaneSnapshotRequest.features(features))
        pendingSnapshot = request
        isSendingSnapshot = true
        snapshotError = nil
        do {
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.sortedKeys]
            let (status, body) = try await snapshots.putLanes(
                l16Token: token, body: try encoder.encode(request))
            if status == 200 || status == 201 {
                let answer = try JSONDecoder().decode(LaneSnapshotAnswer.self, from: body)
                pendingSnapshot = nil
                snapshotUnsent = false
                let names = answer.directions.map(\.name).joined(separator: ", ")
                snapshotMessage =
                    "Snapshot \(answer.snapshotID.suffix(8)) \(answer.repeated ? "already held" : "written"): \(answer.lanes) lane\(answer.lanes == 1 ? "" : "s")"
                    + (names.isEmpty ? "." : ", directions \(names).")
            } else {
                // A refusal is definite: shown with the server's reason, not
                // retried on its own.
                pendingSnapshot = nil
                let reason =
                    (try? JSONDecoder().decode([String: String].self, from: body))?["error"]
                    ?? String(decoding: body.prefix(300), as: UTF8.self)
                snapshotError = "velocity.report refused the snapshot (\(status)): \(reason)"
            }
        } catch {
            snapshotError =
                "Unknown outcome, the same request will be retried: \(error.localizedDescription)"
        }
        isSendingSnapshot = false
    }

    /// The last save's problems for a mark.
    func problems(for mark: StreetMark) -> [String] {
        mark.featureID.isEmpty ? [] : problemsByID[mark.featureID] ?? []
    }

    // MARK: - Editing

    var selected: StreetMark? { edit.mark(selectedKey) }

    var supportsKerbOverrides: Bool { (alignment.serverInfo?.streetUseRulesVersion ?? 0) >= 3 }

    private func overrideKerb(at p: CGPoint) {
        guard supportsKerbOverrides, let plan, let pose = alignment.acceptedRecord,
            let bundle = alignment.preparedSite?.bundleID, !bundle.isEmpty,
            loadedToken == alignment.site?.l16Token, loadedToken != nil,
            let currentPose = alignment.pose, currentPose == SitePose(pose.pose)
        else {
            errorMessage = "Place the recording at its accepted pose on a kerb-enabled service."
            return
        }
        let evidence = fields.sourceRef.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !evidence.isEmpty else {
            errorMessage = "Enter independent measurement evidence before choosing a kerb."
            return
        }
        let xy = plan.sitePoint(atView: p, size: viewSize)
        let reach = Self.markHitPoints * metresPerPoint
        let near = reference.editableKerbs.enumerated().compactMap {
            pair -> (Gerardus_Align_V1alpha1_LineFeature, Double)? in
            let feature = pair.element
            let line = StreetReference.target(feature, layer: .kerb, index: pair.offset)
            let d = StreetGeometry.distance(from: xy, toPolyline: line.points, closed: false)
            return d <= reach ? (feature, d) : nil
        }.sorted { $0.1 < $1.1 }
        guard let (source, distance) = near.first,
            near.dropFirst().allSatisfy({ $0.1 - distance > reach / 4 })
        else {
            errorMessage = "Click one unambiguous open reference kerb; zoom in if lines overlap."
            return
        }
        if let mark = edit.marks.first(where: {
            $0.kind == .kerbOverride && $0.tags["reference_feature"] == source.featureID
        }) {
            selectedKey = mark.key
            tool = .select
            return
        }
        let points = stride(from: 0, to: source.xyz.count, by: 3).map {
            SIMD3(Double(source.xyz[$0]), Double(source.xyz[$0 + 1]), Double(source.xyz[$0 + 2]))
        }
        let mark = StreetMark(
            key: newKey(), featureID: "", kind: .kerbOverride, points: points,
            tags: [
                "reference_feature": source.featureID, "reference_version": source.sourceVersion,
                "reference_bundle": bundle, "placement_record": pose.recordID,
                "source_ref": evidence,
            ])
        edit.add(mark)
        errorMessage = nil
        selectedKey = mark.key
        tool = .select
    }

    private func newKey() -> String {
        keyCounter += 1
        return "new-\(keyCounter)"
    }

    /// Makes the mark the tool's vertices describe, or keeps drawing when
    /// there are too few yet.
    func finishDrawing() {
        guard let kind = tool.kind else { return }
        let points = drawing
        var made: [SIMD3<Double>]?
        switch tool {
        case .row:
            if points.count == 2, let row = rowPreview(points[0], points[1]) {
                made = row.ring.map { SIMD3($0, reference.groundZ(at: $0)) }
            }
        default:
            if points.count >= kind.minVertices, points.count <= kind.maxVertices { made = points }
        }
        guard let made else {
            // Not enough vertices yet: keep drawing.
            if points.count >= kind.maxVertices || tool.finishesAtTwo { drawing = [] }
            refresh()
            return
        }
        drawing = []
        let base = StreetUseTags.tags(for: kind, fields)
        let mark = StreetMark(
            key: newKey(), featureID: "", kind: kind, points: made,
            tags: kind == .travelLane ? prefilled(base) : base)
        edit.add(mark)
        selectedKey = mark.key
        savedMessage = nil
        refresh()
    }

    /// Seed once from saved source rows. Subsequent edits use the polygon handles.
    func createStopZone(laneID: String, crossingID: String, depth: Double) {
        guard !edit.isDirty, depth.isFinite, depth > 0, let line = selected, line.kind == .stopLine,
            line.points.count == 2, let lane = edit.mark(laneID), lane.kind == .travelLane,
            lane.points.count >= 2, let cross = edit.mark(crossingID),
            cross.tags["surface"] == "crossing"
        else { return }
        let midpoint = (line.plan[0] + line.plan[1]) / 2
        let path = lane.plan
        let candidates = (0..<(path.count - 1)).filter { path[$0] != path[$0 + 1] }
        guard
            let station = candidates.min(by: {
                StreetGeometry.closestOnSegment(midpoint, path[$0], path[$0 + 1]).distance
                    < StreetGeometry.closestOnSegment(midpoint, path[$1], path[$1 + 1]).distance
            })
        else { return }
        let d = path[station + 1] - path[station]
        let width = line.plan[1] - line.plan[0]
        guard simd_length(d) > 0, abs(width.x * d.y - width.y * d.x) / simd_length(d) > 1e-6 else {
            return
        }
        let shift = depth * d / simd_length(d)
        let upstream = line.plan.map { point -> SIMD3<Double> in
            let p = point - shift
            return SIMD3(p, reference.groundZ(at: p))
        }
        var tags = [
            "analysis": "directed_stop_zone_v1", "length_m": String(depth),
            "lane_segment": String(station),
        ]
        for (role, source) in [("stop_line", line), ("lane", lane), ("crosswalk", cross)] {
            guard !source.rowID.isEmpty else { return }
            tags[role] = source.featureID
            tags[role + "_row"] = source.rowID
        }
        let zone = StreetMark(
            key: newKey(), featureID: "", kind: .stopZone,
            points: upstream + [line.points[1], line.points[0]], tags: tags)
        edit.add(zone)
        selectedKey = zone.key
        refresh()
    }

    enum LineAction { case extendStart, extendEnd, moveStart }
    @Published var lineAction: LineAction?

    @Published var mergeKey: String? { didSet { refresh() } }

    var mergePreview: StreetMark? {
        guard !edit.isDirty, let a = selected, a.kind.canMerge, let b = edit.mark(mergeKey) else {
            return nil
        }
        return StreetUseEditing.merged(a, b)
    }

    func applyMerge() {
        guard let merged = mergePreview, let other = mergeKey else { return }
        edit.change(
            edit.marks.filter { $0.key != other }.map { $0.key == merged.key ? merged : $0 })
        mergeKey = nil
        refresh()
    }

    func cancelDrawing() {
        drawing = []
        refresh()
    }

    func undo() {
        if !drawing.isEmpty {
            drawing.removeLast()
        } else {
            edit.undo()
            if edit.mark(selectedKey) == nil { selectedKey = nil }
        }
        refresh()
    }

    func redo() {
        edit.redo()
        if edit.mark(selectedKey) == nil { selectedKey = nil }
        refresh()
    }

    var canUndo: Bool { !drawing.isEmpty || edit.canUndo }
    var canRedo: Bool { drawing.isEmpty && edit.canRedo }

    func deleteSelected() {
        guard let key = selectedKey else { return }
        edit.remove(key)
        selectedKey = nil
        refresh()
    }

    /// Turns the selected lane round.
    func reverseSelected() {
        guard let key = selectedKey, selected?.kind == .travelLane else { return }
        edit.update(key, StreetUseEditing.reversed)
        refresh()
    }

    // MARK: - Proposals, splits and limits (lane painter Items 2 and 3)

    /// The proposal under a view point, within a few points of its line.
    func proposal(atView p: CGPoint) -> LaneProposalView? {
        guard proposals.visible, let plan else { return nil }
        let at = plan.sitePoint(atView: p, size: viewSize)
        let tolerance = Self.edgeHitPoints * metresPerPoint * 2
        var best: (LaneProposalView, Double)?
        for proposal in proposals.proposals {
            guard
                let hit = StreetGeometry.insertion(
                    at: at, into: proposal.plan, closed: false, tolerance: tolerance)
            else { continue }
            let d = StreetGeometry.distance(hit.point, at)
            if best == nil || d < best!.1 { best = (proposal, d) }
        }
        return best?.0
    }

    /// The capture's date for a limit's effective date, a lower bound.
    var captureDate: String {
        if let start = traffic.runField?.header.windowStart, start.count >= 10 {
            return String(start.prefix(10))
        }
        return LaneLimits.day(Date())
    }

    /// A travel lane's tags with the limit prefilled where it has none.
    private func prefilled(_ tags: [String: String]) -> [String: String] {
        guard (tags[LaneLimits.speedLimit] ?? "").isEmpty else { return tags }
        let jurisdiction = tags[LaneLimits.jurisdiction] ?? "US-CA"
        return tags.merging(
            LaneLimits.prefill(jurisdiction: jurisdiction, captureDate: captureDate)
        ) { a, _ in a }
    }

    private func approvedMark(_ proposal: LaneProposalView) -> StreetMark {
        StreetMark(
            key: newKey(), featureID: "", kind: .travelLane, points: proposal.points,
            tags: prefilled(proposal.approvedTags))
    }

    /// Approves a proposal: a new travel lane along it, tagged with its id
    /// and grade, its limit prefilled with the statutory default, selected.
    /// One undoable change.
    func approveProposal(_ featureID: String) {
        guard let proposal = proposals.proposals.first(where: { $0.featureID == featureID }),
            !proposal.rejected
        else { return }
        let mark = approvedMark(proposal)
        edit.add(mark)
        selectedKey = mark.key
        tool = .select
        savedMessage = nil
        refresh()
    }

    /// The proposals Approve all high takes: high, not adopted, not rejected,
    /// and not already approved in this draft.
    var approvableHigh: [LaneProposalView] {
        let drafted = Set(edit.marks.compactMap { $0.tags[LaneLimits.proposal] })
        return proposals.proposals.filter {
            $0.isHigh && !$0.isAdopted && !$0.rejected && !drafted.contains($0.featureID)
        }
    }

    /// Approves every unadopted high proposal as one undoable change.
    func approveAllHigh() {
        let made = approvableHigh.map(approvedMark)
        guard !made.isEmpty else { return }
        edit.change(edit.marks + made)
        selectedKey = nil
        savedMessage = nil
        refresh()
    }

    /// Splits the lane under a view point at that point (Split at sign).
    private func splitLane(atView p: CGPoint) {
        guard let plan else { return }
        let at = plan.sitePoint(atView: p, size: viewSize)
        let lanes = edit.marks.filter { $0.kind == .travelLane }
        let tolerance = max(1.0, Self.edgeHitPoints * metresPerPoint * 2)
        for lane in lanes {
            guard
                var (up, down) = StreetUseEditing.split(
                    lane, at: at, newKey: newKey(), tolerance: tolerance)
            else { continue }
            // At the sign, when one stands near the click: the cut goes where
            // the sign is along the lane, not where the pointer landed.
            if let sign = reference.sign(near: at),
                let cut = StreetGeometry.nearestOn(
                    sign,
                    [
                        StreetGeometry.SnapTarget(
                            id: lane.key, layer: .mark, points: lane.plan, closed: false)
                    ])?.point,
                let atSign = StreetUseEditing.split(
                    lane, at: cut, newKey: down.key, tolerance: tolerance)
            {
                (up, down) = atSign
            }
            var next = edit.marks
            guard let i = next.firstIndex(where: { $0.key == lane.key }) else { continue }
            next[i] = up
            next.insert(down, at: i + 1)
            edit.change(next)
            selectedKey = down.key
            tool = .select
            refresh()
            return
        }
    }

    /// Join lanes: the first click picks a lane (and selects it), the second
    /// joins the lane that continues it, as one undoable change. A refusal
    /// keeps the first lane picked and says why.
    func pickForJoin(_ key: String?) {
        guard let key, let lane = edit.mark(key), lane.kind == .travelLane else {
            joinMessage =
                joinFirst == nil
                ? "Click a travel lane." : "Click the lane that continues the first."
            return
        }
        guard let firstKey = joinFirst, let first = edit.mark(firstKey), firstKey != key else {
            joinFirst = key
            selectedKey = key
            joinMessage = "Now click the lane that continues it."
            return
        }
        switch StreetUseEditing.join(first, lane) {
        case .refused(let why): joinMessage = why
        case .joined(let joined, let removedKey):
            var next = edit.marks
            guard let i = next.firstIndex(where: { $0.key == joined.key }) else { return }
            next[i] = joined
            next.removeAll { $0.key == removedKey }
            edit.change(next)
            joinFirst = nil
            joinMessage = nil
            selectedKey = joined.key
            savedMessage = nil
            refresh()
        }
    }

    /// The checks shown before Save: by mark key, and for the site.
    var limitWarnings: (byKey: [String: [String]], general: [String]) {
        LaneLimits.warnings(marks: edit.marks, base: edit.base)
    }

    /// Sets the selected lane's limit tags at once, as one undoable change;
    /// an empty value clears the tag.
    func setSelectedLimit(_ values: [String: String]) {
        guard let key = selectedKey, selected?.kind == .travelLane else { return }
        edit.update(key) { mark in
            var out = mark
            for (k, v) in values {
                let t = v.trimmingCharacters(in: .whitespaces)
                out.tags[k] = t.isEmpty ? nil : t
            }
            return out
        }
        refresh()
    }

    /// The lanes in the selected lane's direction: same street and bound.
    var selectedDirection: [StreetMark] {
        guard let lane = selected, lane.kind == .travelLane else { return [] }
        let bound = LaneLimits.bound(of: lane)
        let street = lane.tags["street"] ?? ""
        return edit.marks.filter {
            $0.kind == .travelLane && LaneLimits.bound(of: $0) == bound
                && ($0.tags["street"] ?? "") == street
        }
    }

    /// Names the selected lane's direction on every lane of it, as one
    /// undoable change.
    func setDirectionName(_ name: String) {
        let keys = Set(selectedDirection.map(\.key))
        guard !keys.isEmpty else { return }
        let value = name.trimmingCharacters(in: .whitespaces)
        edit.change(
            edit.marks.map { mark in
                guard keys.contains(mark.key) else { return mark }
                var out = mark
                out.tags[LaneLimits.directionName] = value.isEmpty ? nil : value
                return out
            })
        refresh()
    }

    /// Sets a tag on the selected mark, as one undoable change.
    func setSelectedTag(_ key: String, _ value: String) {
        guard let selectedKey, selected?.tags[key] != value else { return }
        edit.update(selectedKey) { StreetUseEditing.settingTag($0, key, value) }
        refresh()
    }

    /// Drops every unsaved change.
    func revert() {
        edit.revert()
        drawing = []
        if edit.mark(selectedKey) == nil { selectedKey = nil }
        refresh()
    }

    /// Selects a mark and, while painting, centres the view on it.
    /// Restore a review bookmark through the same plan camera as pan and zoom.
    func restoreReviewPlan(_ view: PlanView) {
        guard isPainting else { return }
        plan = PlanView(
            centre: view.centre, groundZ: reference.groundZ(at: view.centre),
            halfHeight: view.halfHeight)
        pushCamera()
        refresh()
    }

    func focus(_ mark: StreetMark) {
        selectedKey = mark.key
        guard isPainting, !mark.points.isEmpty else { return }
        let points = mark.plan
        plan?.centre = points.reduce(PlanPoint.zero, +) / Double(points.count)
        pushCamera()
        refresh()
    }

    // MARK: - Pointing

    private var metresPerPoint: Double {
        guard isPainting, let plan else { return Self.defaultMetresPerPoint }
        return plan.metresPerPoint(viewHeight: viewSize.height)
    }

    /// Everything a vertex snaps to: the street layers and the marks, but
    /// not the mark being edited. A travel lane is its centreline, so it
    /// does not snap onto painted lines; it goes between them (laneCentre).
    private func snapTargets(
        excluding key: String?, lane: Bool = false
    ) -> [StreetGeometry.SnapTarget] {
        reference.targets + (lane ? [] : reference.markings)
            + edit.marks.filter {
                $0.key != key && $0.kind != .stopZone && $0.kind != .kerbOverride
            }.map {
                StreetGeometry.SnapTarget(
                    id: $0.key, layer: .mark, points: $0.plan, closed: $0.kind.closed)
            }
    }

    /// Whether a vertex placed now belongs to a travel lane: one being drawn,
    /// or the lane whose vertex is being moved.
    private func placingLane(excluding key: String?) -> Bool {
        if let key { return edit.mark(key)?.kind == .travelLane }
        return tool == .lane
    }

    /// The ground under a point of the view, snapped as Gerardus will snap it.
    /// A travel lane's vertex also goes midway between two painted lines a
    /// lane's width apart, unless it meets another mark's vertex.
    func point(
        atView p: CGPoint, excluding key: String? = nil
    ) -> (point: SIMD3<Double>, snapped: Bool)? {
        guard let plan else { return nil }
        let site = plan.sitePoint(atView: p, size: viewSize)
        if let key, let mark = edit.mark(key), mark.kind.preservesHeight {
            return (SIMD3(site, StreetUseEditing.height(on: mark.points, nearest: site)), false)
        }
        if key.flatMap({ edit.mark($0)?.kind }) == .stopZone
            || key.flatMap({ edit.mark($0)?.kind }) == .stopLine
            || (key == nil && tool == .stopLine)
        {
            return (SIMD3(site, reference.groundZ(at: site)), false)
        }
        let lane = placingLane(excluding: key)
        var snap = StreetGeometry.snap(site, to: snapTargets(excluding: key, lane: lane))
        if lane, snap.on != .vertex,
            let centre = StreetGeometry.laneCentre(site, between: reference.laneLines),
            centre.distance <= StreetGeometry.laneCentreReachM,
            snap.on == .none || centre.distance < snap.distance
        {
            snap = StreetGeometry.Snap(point: centre.point, on: .edge, distance: centre.distance)
        }
        return (SIMD3(snap.point, reference.groundZ(at: snap.point)), snap.snapped)
    }

    /// The mark under a point of the view: a lane, space or driveway within
    /// reach, topmost first, else the smallest surface holding the point.
    func mark(atView p: CGPoint) -> StreetMark? {
        guard let plan else { return nil }
        let site = plan.sitePoint(atView: p, size: viewSize)
        let reach = Self.markHitPoints * metresPerPoint
        for mark in edit.marks.reversed() where mark.kind != .surface {
            var within = reach
            if mark.kind == .driveway { within = max(reach, StreetPaintStyle.drivewayWidthM / 2) }
            if mark.kind == .travelLane, let width = Double(mark.tags[StreetUseTags.widthM] ?? "") {
                within = max(reach, width / 2)
            }
            let d = StreetGeometry.distance(
                from: site, toPolyline: mark.plan, closed: mark.kind.closed)
            if d <= within
                || (mark.kind == .parkingSpace && StreetGeometry.contains(mark.plan, site))
            {
                return mark
            }
        }
        return edit.marks.filter {
            $0.kind == .surface
                && (StreetGeometry.contains($0.plan, site)
                    || StreetGeometry.distance(from: site, toPolyline: $0.plan, closed: true)
                        <= reach)
        }.min { abs(StreetGeometry.signedArea($0.plan)) < abs(StreetGeometry.signedArea($1.plan)) }
    }

    private func vertex(of mark: StreetMark, atView p: CGPoint) -> Int? {
        guard let plan else { return nil }
        let site = plan.sitePoint(atView: p, size: viewSize)
        let reach = Self.vertexHitPoints * metresPerPoint
        let near = mark.plan.enumerated().map { ($0, StreetGeometry.distance($1, site)) }.filter {
            $0.1 <= reach
        }
        return near.min { $0.1 < $1.1 }?.0
    }

    private static func moved(_ a: CGPoint, _ b: CGPoint) -> Bool {
        hypot(a.x - b.x, a.y - b.y) > clickSlopPoints
    }

    func mouseDown(at p: CGPoint) {
        guard isPainting, let plan else { return }
        if tool == .select, lineAction == nil, let mark = selected {
            if let index = vertex(of: mark, atView: p) {
                gesture = .vertex(key: mark.key, index: index, start: p)
                dragPoint = mark.points[index]
                refresh()
                return
            }
            if mark.points.count < mark.kind.maxVertices,
                let at = StreetGeometry.insertion(
                    at: plan.sitePoint(atView: p, size: viewSize), into: mark.plan,
                    closed: mark.kind.closed, tolerance: Self.edgeHitPoints * metresPerPoint)
            {
                gesture = .insert(key: mark.key, index: at.index, start: p)
                dragPoint = SIMD3(at.point, reference.groundZ(at: at.point))
                refresh()
                return
            }
        }
        gesture = .pending(start: p, last: p)
    }

    func mouseDragged(to p: CGPoint) {
        guard isPainting else { return }
        switch gesture {
        case .pending(let start, let last):
            if Self.moved(start, p) {
                gesture = .panning(last: last)
                pan(from: last, to: p)
            } else {
                gesture = .pending(start: start, last: last)
            }
        case .panning(let last): pan(from: last, to: p)
        case .vertex(let key, _, _), .insert(let key, _, _):
            dragPoint = point(atView: p, excluding: key)?.point
            refresh()
        default: break
        }
    }

    func mouseUp(at p: CGPoint, clickCount: Int) {
        guard isPainting else { return }
        let ended = gesture
        gesture = nil
        switch ended {
        case .vertex(let key, let index, let start):
            if Self.moved(start, p), let to = point(atView: p, excluding: key)?.point {
                edit.update(key) { StreetUseEditing.moveVertex($0, index, to: to) }
            }
        case .insert(let key, let index, let start):
            let to = Self.moved(start, p) ? point(atView: p, excluding: key)?.point : dragPoint
            if let to { edit.update(key) { StreetUseEditing.insertVertex($0, at: index, to) } }
        case .pending: click(at: p, clickCount: clickCount)
        default: break
        }
        dragPoint = nil
        refresh()
    }

    private func click(at p: CGPoint, clickCount: Int) {
        if tool == .kerbOverride {
            overrideKerb(at: p)
            return
        }
        if tool == .select {
            if let action = lineAction, let mark = selected, !mark.kind.closed,
                let target = point(atView: p, excluding: mark.key)?.point,
                let first = mark.points.first
            {
                edit.update(mark.key) { original in
                    var next = original
                    switch action {
                    case .moveStart:
                        let dx = target.x - first.x
                        let dy = target.y - first.y
                        next.points = original.points.map {
                            let xy = PlanPoint($0.x + dx, $0.y + dy)
                            return SIMD3(
                                xy, mark.kind.preservesHeight ? $0.z : reference.groundZ(at: xy))
                        }
                    case .extendStart, .extendEnd:
                        guard mark.kind.canExtend, !mark.points.contains(target) else {
                            return original
                        }
                        if action == .extendStart {
                            next.points.insert(target, at: 0)
                        } else {
                            next.points.append(target)
                        }
                    }
                    return next
                }
                lineAction = nil
                return
            }
            selectedKey = mark(atView: p)?.key
            if selectedKey == nil { proposals.selectedID = proposal(atView: p)?.featureID }
            return
        }
        if tool == .split {
            splitLane(atView: p)
            return
        }
        if tool == .join {
            pickForJoin(mark(atView: p)?.key)
            return
        }
        // The second click of a double-click finishes a polygon or a lane;
        // the first already placed its vertex.
        if clickCount >= 2 {
            if !tool.finishesAtTwo { finishDrawing() }
            return
        }
        guard let at = point(atView: p)?.point else { return }
        if let last = drawing.last,
            StreetGeometry.distance(PlanPoint(last.x, last.y), PlanPoint(at.x, at.y)) < 0.01
        {
            return
        }
        drawing.append(at)
        if tool.finishesAtTwo, drawing.count == 2 { finishDrawing() }
        if let kind = tool.kind, drawing.count >= kind.maxVertices, !tool.finishesAtTwo {
            finishDrawing()
        }
    }

    func rightMouseDown(at p: CGPoint) {
        guard isPainting else { return }
        gesture = .rightPending(start: p, last: p)
    }

    func rightMouseDragged(to p: CGPoint) {
        guard isPainting else { return }
        switch gesture {
        case .rightPending(let start, let last):
            if Self.moved(start, p) {
                gesture = .rightPanning(last: last)
                pan(from: last, to: p)
            }
        case .rightPanning(let last): pan(from: last, to: p)
        default: break
        }
    }

    /// A right-click removes the vertex under it from the selected mark, or
    /// the last vertex placed while drawing.
    func rightMouseUp(at p: CGPoint) {
        guard isPainting else { return }
        let ended = gesture
        gesture = nil
        guard case .rightPending = ended else { return }
        if tool.kind != nil {
            if !drawing.isEmpty { drawing.removeLast() }
        } else if let mark = selected, let index = vertex(of: mark, atView: p) {
            edit.update(mark.key) { StreetUseEditing.removeVertex($0, index) }
        }
        refresh()
    }

    func mouseMoved(to p: CGPoint) {
        guard isPainting, tool.kind != nil else { return }
        cursor = point(atView: p)
        refresh()
    }

    func mouseExited() {
        guard cursor != nil else { return }
        cursor = nil
        refresh()
    }

    /// A scroll of `delta` (positive zooms in) about a point of the view.
    func zoom(delta: CGFloat, at p: CGPoint) {
        guard isPainting, var plan else { return }
        plan.zoom(by: exp(-0.1 * Double(delta)), about: p, size: viewSize)
        self.plan = plan
        pushCamera()
        refresh()
    }

    private func pan(from a: CGPoint, to b: CGPoint) {
        guard var plan else { return }
        switch gesture {
        case .rightPending, .rightPanning: gesture = .rightPanning(last: b)
        default: gesture = .panning(last: b)
        }
        plan.pan(byViewDelta: b.x - a.x, b.y - a.y, size: viewSize)
        self.plan = plan
        pushCamera()
    }

    enum Key {
        case finish
        case cancel
        case delete
    }

    /// Return finishes the mark being drawn; Escape cancels it, or clears the
    /// selection; Delete takes back the last vertex placed, or deletes the
    /// selected mark. True when the key was used.
    func key(_ key: Key) -> Bool {
        guard isPainting else { return false }
        switch key {
        case .finish:
            guard !drawing.isEmpty else { return false }
            finishDrawing()
        case .cancel:
            if !drawing.isEmpty {
                cancelDrawing()
            } else if selectedKey != nil {
                selectedKey = nil
            } else {
                return false
            }
        case .delete:
            if !drawing.isEmpty {
                drawing.removeLast()
                refresh()
            } else if selectedKey != nil {
                deleteSelected()
            } else {
                return false
            }
        }
        return true
    }

    // MARK: - Drawing

    private func rowPreview(_ a: SIMD3<Double>, _ b: SIMD3<Double>) -> StreetGeometry.SpaceRow? {
        let pa = PlanPoint(a.x, a.y)
        let pb = PlanPoint(b.x, b.y)
        let side = StreetGeometry.streetSide(pa, pb, centrelines: reference.centrelines)
        return StreetGeometry.rowOfSpaces(
            pa, pb, count: max(1, fields.count), depth: rowDepthM, side: rowFlip ? -side : side)
    }

    /// What the overlay shows now.
    var scene: StreetPaintScene {
        var scene = StreetPaintScene()
        scene.marks = edit.marks
        if let preview = mergePreview {
            scene.marks =
                scene.marks.filter { $0.key != mergeKey && $0.key != preview.key } + [preview]
        }
        if case .vertex(let key, let index, _) = gesture, let dragPoint,
            let i = scene.marks.firstIndex(where: { $0.key == key })
        {
            scene.marks[i] = StreetUseEditing.moveVertex(scene.marks[i], index, to: dragPoint)
            scene.dragKey = key
            scene.dragIndex = index
        }
        if case .insert(let key, let index, _) = gesture, let dragPoint,
            let i = scene.marks.firstIndex(where: { $0.key == key })
        {
            scene.marks[i] = StreetUseEditing.insertVertex(scene.marks[i], at: index, dragPoint)
            scene.dragKey = key
            scene.dragIndex = index
        }
        scene.selectedKey = tool == .select ? selectedKey : nil
        scene.flagged = Set(problemsByID.keys)
        scene.tool = tool
        scene.drawing = drawing
        scene.cursor = cursor?.point
        scene.cursorSnapped = cursor?.snapped ?? false
        if tool == .row, drawing.count == 1, let a = drawing.first, let b = cursor?.point {
            scene.rowPreview = rowPreview(a, b)
            scene.rowPreviewZ = (a.z + b.z) / 2
        }
        scene.painting = isPainting
        scene.metresPerPoint = metresPerPoint
        if proposals.visible {
            scene.proposals = proposals.proposals
            scene.selectedProposalID = proposals.selectedID
        }
        return scene
    }

    /// The traffic layer's triangles, drawn first so the marks lie over it.
    /// Only while painting: outside paint mode the 3D view is unchanged.
    var trafficFills: [Float] {
        guard isPainting, let grid = traffic.shown else { return [] }
        let reference = reference
        return LaneFieldStyle.fills(
            grid, display: traffic.display, pose: alignment.pose,
            groundZ: { reference.groundZ(at: PlanPoint($0.x, $0.y)) })
    }

    /// Rebuilds the overlay and hands it to the renderer.
    func refresh() {
        guard let sink else { return }
        guard isPainting || (showStreetUse && !edit.marks.isEmpty) else {
            sink.setStreetOverlay(nil)
            return
        }
        var vertices = StreetPaintStyle.vertices(scene)
        let field = trafficFills
        if !field.isEmpty { vertices.fills = field + vertices.fills }
        sink.setStreetOverlay(vertices)
    }
}

extension MetalRenderer: StreetPaintSink {}
