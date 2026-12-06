// AnnotationWindow.swift
// The entry point to the point-cloud annotation toolset.
//
// The pieces this composes — pack reading, selection, the label-set store,
// the controls — all landed together and were tested, but nothing presented
// them, so the toolset could not be reached from the running app. This is the
// wiring: a menu item, a pack picker, and a window that puts the lasso overlay
// over a drawn point cloud.
//
// The points are drawn with SwiftUI Canvas rather than through the Metal
// renderer, and that is a correctness decision rather than an expedient one.
// Selection maps screen points to metres through OrthoViewport; if the drawing
// went through a second, independent projection in the renderer, any
// disagreement between them would show as points being selected that the
// operator did not draw around — silently, and only for some camera states.
// One projection, used for both, cannot drift from itself.
//
// The 3D view beside them does go through the Metal renderer, and that is
// consistent with the above: it takes no selection gesture. It is there to be
// moved around in, and nothing reads a point index back out of it.

import AppKit
import Combine
import SwiftUI
import simd

private let annotationLogger = DevLogger(category: "Annotation")

// MARK: - Framing

/// The view-plane bounds of a set of points under one basis.
struct AnnotationExtent: Equatable {
    var centre: simd_float2
    /// Half-height of the content, in metres, before any margin.
    var halfHeight: Float
    var halfWidth: Float
}

/// Measures a sample's extent in the view plane, for framing the camera.
///
/// Returns nil for an empty sample rather than a zero extent, so the caller
/// distinguishes "nothing to show" from "everything at the origin" — the
/// second would otherwise frame an empty view at an arbitrary scale.
func annotationExtent(of points: PackPoints, basis: OrthoViewBasis) -> AnnotationExtent? {
    guard points.count > 0 else { return nil }
    var minX = Float.greatestFiniteMagnitude
    var minY = Float.greatestFiniteMagnitude
    var maxX = -Float.greatestFiniteMagnitude
    var maxY = -Float.greatestFiniteMagnitude
    var seen = false
    for index in 0..<points.count {
        guard let p = points.point(at: index), basis.shows(p) else { continue }
        let v = basis.project(p)
        minX = min(minX, v.x)
        maxX = max(maxX, v.x)
        minY = min(minY, v.y)
        maxY = max(maxY, v.y)
        seen = true
    }
    guard seen else { return nil }
    return AnnotationExtent(
        centre: simd_float2((minX + maxX) / 2, (minY + maxY) / 2),
        halfHeight: max((maxY - minY) / 2, 0), halfWidth: max((maxX - minX) / 2, 0))
}

/// Half-height that frames `extent` in a view of `size`, with a margin.
///
/// Both axes are considered: framing on height alone would cut off a wide,
/// flat sample — which is what a top-down view of a street is — at the sides.
/// The floor stops a single-point or perfectly flat sample from collapsing the
/// view to zero scale, which would divide by zero in the screen mapping.
/// How far a view has to see, in metres either side of its centre.
///
/// `fitsWidth` is what makes the plan view and an elevation frame differently,
/// and they must. A plan is about as wide as it is deep, so fitting both puts
/// the whole scene on screen. An elevation is a street: a hundred metres wide
/// and four high. Fitting its width would set the vertical scale from the
/// horizontal span and leave a car two pixels tall, so an elevation frames its
/// height and is panned to see along the street.
func annotationFramingHalfHeight(
    extent: AnnotationExtent, size: CGSize, margin: Float = 1.15, floor: Float = 1.0,
    fitsWidth: Bool = true
) -> Float {
    let aspect = size.height > 0 ? Float(size.width / size.height) : 1
    let neededForWidth = aspect > 0 ? extent.halfWidth / aspect : extent.halfWidth
    let needed = fitsWidth ? max(extent.halfHeight, neededForWidth) : extent.halfHeight
    return max(needed * margin, floor)
}

// MARK: - Controller

/// Owns the annotation session and the act of opening a pack.
///
/// Separate from AppState: annotation reads packs off disk and never touches
/// the frame stream, so coupling it to the live view's state would only give
/// each a way to break the other. The one link between the two is
/// `MainViewLink`, which keeps them on the same frame and knows nothing of
/// either's points.
@MainActor final class AnnotationController: ObservableObject {
    @Published private(set) var session: AnnotationSession?
    @Published var lastError: String?

    @Published private(set) var isOpening = false
    let windowID = UUID()
    weak var window: NSWindow?

    private let folderAccess: PackFolderAccess
    private let askForFolder: ((URL) async -> URL?)?
    private let askForLabelFolder: ((URL) async -> URL?)?
    private var openingID: UUID?
    /// These grants belong to this window's current session, including its next save.
    private var grant: PackFolderGrant?
    private var labelGrant: PackFolderGrant?

    init(
        folderAccess: PackFolderAccess = PackFolderAccess(),
        askForFolder: ((URL) async -> URL?)? = nil, askForLabelFolder: ((URL) async -> URL?)? = nil
    ) {
        self.folderAccess = folderAccess
        self.askForFolder = askForFolder
        self.askForLabelFolder = askForLabelFolder
    }

    /// Name of the open pack's directory, for the window's title bar.
    var packName: String? { session?.pack.directory.lastPathComponent }

    /// Opens a folder already granted by a user selection.
    func openPack(at directory: URL) async {
        await opening { id in await open(directory, holding: nil, id: id) }
    }

    /// A generated or typed path needs a remembered or explicit folder grant.
    func openGeneratedPack(at directory: URL) async {
        await opening { id in
            if let remembered = folderAccess.beginAccess(for: directory) {
                await open(directory, holding: remembered, id: id)
                return
            }
            let parent = directory.deletingLastPathComponent()
            let selected: URL?
            if let askForFolder {
                selected = await askForFolder(parent)
            } else {
                selected = await chooseFolder(
                    startingAt: parent, prompt: "Grant Access",
                    message: "Grant access to the folder containing this annotation pack.")
            }
            guard openingID == id else { return }
            guard let selected else {
                report("Grant access to the folder containing \(directory.path) to open the pack.")
                return
            }
            guard PackFolderAccess.folder(selected, contains: directory) else {
                report(
                    "\(selected.lastPathComponent) does not contain the pack at \(directory.path).")
                return
            }
            remember(selected)
            await open(directory, holding: folderAccess.beginAccess(for: directory), id: id)
        }
    }

    func choosePack() async {
        await opening { id in
            guard
                let chosen = await chooseFolder(
                    startingAt: session?.pack.directory.deletingLastPathComponent(),
                    prompt: "Open Pack",
                    message: "Choose an annotation pack folder containing manifest.json."),
                openingID == id
            else { return }
            await open(chosen, holding: nil, id: id)
        }
    }

    private func opening(_ action: (UUID) async -> Void) async {
        guard openingID == nil else { return }
        let id = UUID()
        openingID = id
        isOpening = true
        await action(id)
        if openingID == id {
            openingID = nil
            isOpening = false
        }
    }

    // These reads can verify and decode an entire capture or label journal. Run
    // them on the concurrent executor even when called from the main actor.
    #if compiler(>=6.2)
        @concurrent
    #endif

    private nonisolated static func readPack(
        _ directory: URL
    ) async throws -> sending AnnotationPack { try AnnotationPack.open(directory: directory) }

    #if compiler(>=6.2)
        @concurrent
    #endif

    private nonisolated static func prepareMembership(
        _ pack: sending AnnotationPack, readOnlyReason: String?
    ) async throws -> sending AnnotationSession.PreparedMembership {
        try AnnotationSession.PreparedMembership(pack: pack, readOnlyReason: readOnlyReason)
    }

    private func open(_ directory: URL, holding newGrant: PackFolderGrant?, id: UUID) async {
        var committed = false
        var newLabelGrant: PackFolderGrant?
        defer {
            if !committed {
                newGrant?.end()
                newLabelGrant?.end()
            }
        }
        do {
            let pack = try await Self.readPack(directory)
            guard openingID == id else { return }
            let access = await labelFolderAccess(for: pack, packGrant: newGrant, id: id)
            newLabelGrant = access.grant
            guard openingID == id else { return }
            let prepared = try await Self.prepareMembership(pack, readOnlyReason: access.reason)
            guard openingID == id else { return }
            // Menu commands can still edit the previous session while the
            // replacement is loading. Proposal generation can stop when the
            // session closes, so it need not hold up an otherwise clean switch.
            guard session?.navigationGuard(includingProposalGeneration: false) == nil else {
                report(
                    "Save your edits or finish the current operation before opening \(directory.lastPathComponent)."
                )
                return
            }
            let opened = try AnnotationSession(pack: prepared.store.pack, prepared: prepared)
            releaseSession()
            grant = newGrant
            labelGrant = newLabelGrant
            session = opened
            committed = true
            opened.refreshLabelChecks()
            if !ProposalLayerStore(pack: opened.pack).hasLayers {
                Task { await opened.proposeObjects() }
            }
            lastError = nil
            annotationLogger.info("Opened annotation pack \(directory.lastPathComponent)")
        } catch {
            guard openingID == id else { return }
            report("Could not open \(directory.lastPathComponent): \(error)")
            annotationLogger.error("Failed to open annotation pack: \(error)")
        }
    }

    /// Ask about a linked journal before editing so a first save can use it.
    private func labelFolderAccess(
        for pack: AnnotationPack, packGrant: PackFolderGrant?, id: UUID
    ) async -> (reason: String?, grant: PackFolderGrant?) {
        let labelSet = LabelSetMembership(pack: pack).labelSetLocation
        var folder = LabelSetMembership.writeFolder(
            captureDirectory: pack.captureDirectory, labelSet: labelSet)
        while !FileManager.default.fileExists(atPath: folder.path), folder.pathComponents.count > 1
        { folder = folder.deletingLastPathComponent() }
        if let packGrant, PackFolderAccess.folder(packGrant.folder, contains: folder) {
            return (nil, nil)
        }
        if let remembered = folderAccess.beginAccess(for: folder) { return (nil, remembered) }
        if FileManager.default.isWritableFile(atPath: folder.path) { return (nil, nil) }

        let chosen: URL?
        if let askForLabelFolder {
            chosen = await askForLabelFolder(folder)
        } else {
            chosen = await chooseFolder(
                startingAt: folder, prompt: "Grant Access",
                message: "Grant access to the folder holding this pack’s saved labels.")
        }
        guard openingID == id else { return (nil, nil) }
        if let chosen, PackFolderAccess.folder(chosen, contains: folder) {
            remember(chosen)
            if let remembered = folderAccess.beginAccess(for: folder) { return (nil, remembered) }
            if FileManager.default.isWritableFile(atPath: folder.path) { return (nil, nil) }
        }
        return (
            "Read only: this pack’s labels are kept in \(labelSet.path). Reopen the pack and grant access to \(folder.path) to save.",
            nil
        )
    }

    private func remember(_ folder: URL) {
        do { try folderAccess.remember(folder) } catch {
            annotationLogger.error("Could not remember annotation folder \(folder.path): \(error)")
        }
    }

    private func report(_ message: String) {
        if let session { session.report(message) } else { lastError = message }
    }

    private func chooseFolder(
        startingAt directory: URL?, prompt: String, message: String
    ) async -> URL? {
        guard let window, window.isVisible else { return nil }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = false
        panel.canCreateDirectories = false
        panel.directoryURL = directory
        panel.prompt = prompt
        panel.message = message
        let result = await panel.beginSheetModal(for: window)
        return result == .OK ? panel.url : nil
    }

    private func releaseSession() {
        session?.endProposalGeneration()
        session = nil
        grant?.end()
        grant = nil
        labelGrant?.end()
        labelGrant = nil
    }

    func close() {
        openingID = nil
        isOpening = false
        releaseSession()
        lastError = nil
    }

}

// MARK: - Window

/// The annotation window: empty until a pack is opened, then the workspace.
struct AnnotationWindow: View {
    @StateObject private var controller = AnnotationController()
    @State private var showGenerateSheet = false
    @State private var showPathSheet = false
    @State private var pendingPack: URL?
    @EnvironmentObject private var appState: AppState
    /// The clip the open pack's run was made from, read when a pack opens,
    /// with the session it was read for: a slow lookup for one pack is never
    /// shown on the next.
    @State private var packClip: (session: ObjectIdentifier, name: String)?

    private var sessionID: ObjectIdentifier? { controller.session.map(ObjectIdentifier.init) }

    /// The clip's name, when it was read for the pack that is open.
    private var openPackClip: String? {
        guard let packClip, packClip.session == sessionID else { return nil }
        return packClip.name
    }

    /// The run the open pack was cut from.
    private var packRunID: String? {
        controller.session.flatMap {
            AnnotationWindowTitle.runID(ofVRLogPath: $0.pack.manifest.source.vrlogPath)
        }
    }

    var body: some View {
        Group {
            if let session = controller.session {
                AnnotationWorkspace(
                    session: session, controller: controller, showGenerateSheet: $showGenerateSheet,
                    showPathSheet: $showPathSheet)
            } else {
                emptyState
            }
        }.disabled(controller.isOpening).overlay(alignment: .bottom) {
            if controller.isOpening { ProgressView("Opening annotation pack…").padding(12) }
        }.background { AnnotationWindowAttachment(controller: controller, appState: appState) }
            .frame(minWidth: 1180, minHeight: 700).navigationTitle(
                // The pack's window position is not shown: the app does not read
                // the clip job's windows, so it does not know it.
                AnnotationWindowTitle.format(
                    clip: openPackClip, pack: controller.packName, runID: packRunID)
            ).task(id: sessionID) {
                packClip = nil
                guard let session = sessionID, let runID = packRunID else { return }
                let name = await appState.runBrowserState.clipName(forRun: runID)
                // Another pack opened meanwhile: this task was cancelled, and its
                // answer is not that pack's.
                guard !Task.isCancelled, session == sessionID, let name else { return }
                packClip = (session, name)
            }.sheet(isPresented: $showGenerateSheet, onDismiss: openPendingPack) {
                GenerateAnnotationPackSheet { pendingPack = $0 }
            }.sheet(isPresented: $showPathSheet, onDismiss: openPendingPack) {
                AnnotationPackPathSheet { pendingPack = $0 }
            }.onDisappear {
                appState.annotationReplayFocus.remove(controller.windowID)
                controller.close()
            }
    }

    private func openPendingPack() {
        guard let pendingPack else { return }
        self.pendingPack = nil
        Task { await controller.openGeneratedPack(at: pendingPack) }
    }

    private var emptyState: some View {
        VStack(spacing: 14) {
            Image(systemName: "lasso.and.sparkles").font(.system(size: 44)).foregroundStyle(
                .secondary)
            Text("No annotation pack open").font(.headline)
            Text("Generate one from a recorded run, or open a pack already on disk.").font(.caption)
                .foregroundStyle(.secondary)
            HStack {
                // Generate is the primary path: it needs nothing an operator
                // does not already have from having recorded a run. Opening
                // by directory stays available for a pack made elsewhere, or
                // by the CLI export this wraps.
                Button("Generate from Run…") { showGenerateSheet = true }.keyboardShortcut(
                    "g", modifiers: [.command, .shift])
                Button("Open Annotation Pack…") { Task { await controller.choosePack() } }
                    .keyboardShortcut("o", modifiers: .command)
                Button("Open by Path…") { showPathSheet = true }
            }
            if let error = controller.lastError {
                Text(error).font(.caption).foregroundStyle(.red).multilineTextAlignment(.center)
                    .frame(maxWidth: 520).fixedSize(horizontal: false, vertical: true)
            }
        }.padding(40).frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// Gets the window of this particular annotation scene rather than the current key window.
private struct AnnotationWindowAttachment: NSViewRepresentable {
    var controller: AnnotationController
    var appState: AppState

    func makeNSView(context: Context) -> Anchor {
        let view = Anchor()
        view.controller = controller
        view.appState = appState
        return view
    }

    func updateNSView(_ view: Anchor, context: Context) {}

    final class Anchor: NSView {
        weak var controller: AnnotationController?
        weak var appState: AppState?
        private var keyWindowObserver: AnyCancellable?

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            keyWindowObserver = nil
            guard let controller, let appState else { return }
            controller.window = window
            let id = controller.windowID
            appState.annotationReplayFocus.remove(id)
            guard let window else { return }
            if window.isKeyWindow { appState.annotationReplayFocus.activate(id) }
            keyWindowObserver = NotificationCenter.default.publisher(
                for: NSWindow.didBecomeKeyNotification, object: window
            ).sink { [weak appState] _ in appState?.annotationReplayFocus.activate(id) }
        }
    }
}

private struct AnnotationPackPathSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var path = ""
    var onChoose: (URL) -> Void

    private var folder: URL? {
        let expanded = (path.trimmingCharacters(in: .whitespacesAndNewlines) as NSString)
            .expandingTildeInPath
        guard expanded.hasPrefix("/") else { return nil }
        return URL(fileURLWithPath: expanded, isDirectory: true)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Open Annotation Pack by Path").font(.headline)
            TextField("Absolute path to the annotation pack folder", text: $path).textFieldStyle(
                .roundedBorder)
            HStack {
                Spacer()
                Button("Cancel") { dismiss() }.keyboardShortcut(.cancelAction)
                Button("Open Pack") {
                    guard let folder else { return }
                    onChoose(folder)
                    dismiss()
                }.keyboardShortcut(.defaultAction).disabled(folder == nil)
            }
        }.padding(20).frame(width: 540)
    }
}

/// How the middle of the annotation window is shared, as fractions so that it
/// keeps its proportions at any window size.
enum AnnotationLayout {
    /// The 3D view's share of the height above the five selection views: a
    /// quarter, enough to see what is where, while selection gets the room.
    static let sceneFraction = 0.24
    /// The Top view's share of the width, the four elevations taking the rest.
    static let topFraction = 0.38
    static let sceneKey = "annotation.layout.sceneFraction"
    static let topKey = "annotation.layout.topFraction"
}

/// The editing surface: the working view, the confirming view, and the pane.
struct AnnotationWorkspace: View {
    @ObservedObject var session: AnnotationSession
    @ObservedObject var controller: AnnotationController
    @Binding var showGenerateSheet: Bool
    @Binding var showPathSheet: Bool

    /// Set when a guarded action is deferred behind the discard-confirmation
    /// alert, so "Discard and Continue" knows what to do once the operator
    /// has actually chosen to lose the unsaved membership.
    @State private var pendingAction: (() -> Void)?

    @EnvironmentObject private var appState: AppState
    @StateObject private var scene = AnnotationSceneModel()
    /// How the middle of the window is shared, kept between launches.
    @AppStorage(AnnotationLayout.sceneKey) private var sceneFraction = AnnotationLayout
        .sceneFraction
    @AppStorage(AnnotationLayout.topKey) private var topFraction = AnnotationLayout.topFraction

    private var showDiscardPrompt: Binding<Bool> {
        Binding(get: { pendingAction != nil }, set: { if !$0 { pendingAction = nil } })
    }

    // The bracket keys size the active brush, as they do in every paint
    // program an operator has used.
    //
    // Hidden buttons rather than a key handler on the viewport: a shortcut
    // with no modifier is delivered to the window wherever the focus is, so
    // it works without first clicking into the point view, and it gives way
    // to a text field, so typing a bracket into the operator's name types a
    // bracket.
    private var brushSizeKeys: some View {
        Group {
            Button("Smaller brush") {
                session.adjustBrushSize(steps: -1, eventTimestamp: NSApp.currentEvent?.timestamp)
            }.keyboardShortcut("[", modifiers: [])
            Button("Larger brush") {
                session.adjustBrushSize(steps: 1, eventTimestamp: NSApp.currentEvent?.timestamp)
            }.keyboardShortcut("]", modifiers: [])
        }.opacity(0).frame(width: 0, height: 0).accessibilityHidden(true)
    }

    // S saves and X saves and goes to the next frame, in whichever mode is
    // active. Two unmodified keys side by side, bound nowhere else in the
    // app; like the bracket keys they give way to a text field. The buttons
    // that do the same show the letter underlined.
    private var saveKeys: some View {
        Group {
            Button("Save") { saveFromKey(advance: false) }.keyboardShortcut("s", modifiers: [])
            Button("Save and next") { saveFromKey(advance: true) }.keyboardShortcut(
                "x", modifiers: [])
        }.opacity(0).frame(width: 0, height: 0).accessibilityHidden(true)
    }

    private func saveFromKey(advance: Bool) {
        Task {
            // A refusal is explained in the pane; the beep says the key was heard.
            if !(await session.saveCurrent(advance: advance)) { NSSound.beep() }
        }
    }

    // A large 3D view over three small orthographic ones, between two
    // sidebars: what is being labelled on the left, how on the right.
    //
    // It was one editing view beside a 3D view and a check view, with every
    // control in a single column four screens long. The 3D view is where an
    // operator works out what they are looking at, so it gets the room; all
    // three orthographic views are on screen at once, so checking a selection
    // from another angle is a glance and not a change of view; and a column
    // about objects and a column about editing are each short enough to read.
    var body: some View {
        HStack(spacing: 0) {
            VStack(spacing: 0) {
                MainViewLink(
                    session: session, appState: appState, scene: scene,
                    windowID: controller.windowID)
                Divider()
                AnnotationPane(session: session, column: .objects)
            }.frame(width: AnnotationPane.columnWidth)

            Divider()

            VStack(spacing: 0) {
                AnnotationStatusStrip(session: session)
                AnnotationProgressHeader(session: session)
                Divider()
                // Shared by fraction, not by points: see FractionSplit.swift.
                FractionSplit(
                    axis: .vertical, fraction: $sceneFraction, range: 0.1...0.8,
                    reset: AnnotationLayout.sceneFraction
                ) {
                    // The 3D view: the main view's renderer on this sample,
                    // moved the way the main view is moved. It is for looking,
                    // not for selecting.
                    AnnotationSceneView(session: session, model: scene).overlay(
                        alignment: .topLeading
                    ) {
                        Text("3D · drag to orbit, shift-drag to pan, scroll to zoom").font(
                            .caption2
                        ).padding(4).foregroundStyle(.secondary).allowsHitTesting(false)
                    }
                } second: {
                    // The top view large, because that is where a selection is
                    // made, and the four elevations stacked beside it, each the
                    // sensor looking outward. Between them they show every side
                    // of an object without orbiting anything.
                    //
                    // The one being edited in takes strokes; a click in another
                    // makes it the editing view. Review is gated on a second
                    // view, and with all five on screen there is always one to
                    // check in.
                    FractionSplit(
                        axis: .horizontal, fraction: $topFraction, range: 0.2...0.8,
                        reset: AnnotationLayout.topFraction
                    ) {
                        AnnotationViewportView(
                            session: session, standard: .top, editable: session.viewStandard == .top
                        )
                    } second: {
                        VStack(spacing: 1) {
                            ForEach(OrthoViewBasis.Standard.elevations, id: \.self) { standard in
                                AnnotationViewportView(
                                    session: session, standard: standard,
                                    editable: standard == session.viewStandard)
                            }
                        }
                    }
                }
                AnnotationFrameStrip(session: session) { index in
                    if session.step(to: index) != nil {
                        pendingAction = { session.step(to: index) }
                    }
                }
            }.frame(maxWidth: .infinity)

            Divider()

            editingColumn
        }.background { brushSizeKeys }.background { saveKeys }.background {
            AnnotationArrowKeys(session: session)
        }.background {
            WindowCloseGuard(
                blocked: session.navigationGuard(includingProposalGeneration: false) != nil)
        }.focusedSceneValue(\.annotationSession, session).alert(
            "Unsaved changes", isPresented: showDiscardPrompt
        ) {
            Button("Keep Editing", role: .cancel) { pendingAction = nil }
            Button("Discard and Continue", role: .destructive) {
                let action = pendingAction
                pendingAction = nil
                session.discardAllUnsaved()
                action?()
            }
        } message: {
            Text(
                "There are unsaved changes: this sample's membership or the physical-reference "
                    + "draft. Save them, or discard them, before continuing.")
        }
    }

    @State private var showFreezeSheet = false

    // The editing column and the window's own actions beneath it.
    private var editingColumn: some View {
        VStack(spacing: 0) {
            // What a gesture authors, above the controls it chooses between
            // and pinned where it cannot scroll away.
            AnnotationModePicker(session: session).padding(.horizontal, 12).padding(.vertical, 8)
            Divider()
            AnnotationPane(session: session, column: .editing)
            Divider()
            HStack {
                // Freezing writes nothing to this pack, so it is not
                // guarded; the sheet's own preview says what it pins.
                Button("Freeze Split…") { showFreezeSheet = true }.help(
                    "Freeze a reviewed split, with its physical references pinned, through the service"
                )
                Menu("Open Another…") {
                    // Both leave the current pack behind — one for a
                    // different run's pack, one for a directory already
                    // on disk — and both must go through the same
                    // unsaved-membership check AnnotationPane already
                    // applies to stepping and switching objects.
                    // Bypassing it here would lose a lasso selection
                    // silently the moment either is clicked.
                    Button("Generate from Run…") { guardedNavigate { showGenerateSheet = true } }
                    Button("Open Pack…") {
                        guardedNavigate { Task { await controller.choosePack() } }
                    }
                    Button("Open by Path…") { guardedNavigate { showPathSheet = true } }
                }.menuStyle(.borderlessButton).fixedSize()
                Spacer()
                Button("Close") { guardedNavigate { controller.close() } }
            }.padding(8)
        }.frame(width: AnnotationPane.columnWidth).sheet(isPresented: $showFreezeSheet) {
            FreezeSplitSheet(session: session)
        }
    }

    /// Runs `action` immediately if nothing would be lost, or defers it
    /// behind the discard-confirmation alert if the session has an unsaved
    /// stroke or membership. Mirrors AnnotationPane's `handleStep`, which
    /// guards Previous/Next and object-row switching the same way — this is
    /// the same check applied to the window's other three ways to leave the
    /// current pack.
    private func guardedNavigate(_ action: @escaping () -> Void) {
        guard session.navigationGuard(includingProposalGeneration: false) != nil else {
            action()
            return
        }
        pendingAction = action
    }
}

/// One orthographic view of the current sample, with the selection overlay.
struct AnnotationViewportView: View {
    @ObservedObject var session: AnnotationSession
    let standard: OrthoViewBasis.Standard
    let editable: Bool

    var body: some View {
        GeometryReader { geometry in
            let basis = session.basis(standard)
            // The session's framing, not one measured from this sample: see
            // AnnotationViewState.swift.
            let viewport = session.viewport(for: standard, size: geometry.size)
            ZStack(alignment: .topLeading) {
                Color.black
                if let background = session.currentBackground, session.visibility.background {
                    AnnotationBackgroundCanvas(
                        points: session.backgroundPoints, changed: session.backgroundChanged,
                        basis: basis, viewport: viewport,
                        identity: AnnotationBackgroundCanvas.Identity(
                            packDigest: session.pack.manifest.packDigest,
                            backgroundID: background.backgroundID)
                    ).equatable()
                }
                AnnotationPointCanvas(
                    points: session.currentPoints, classes: session.currentClasses, basis: basis,
                    viewport: viewport, visibility: session.effectiveVisibility,
                    labels: session.effectiveLabelSets,
                    identity: AnnotationPointCanvas.Identity(
                        packDigest: session.pack.manifest.packDigest,
                        sampleID: session.currentSample?.sampleID ?? -1),
                    intensity: session.intensityDisplay.enabled
                        ? AnnotationPointCanvas.IntensityColouring(
                            spec: session.intensityDisplay,
                            available: session.intensityAvailability.available) : nil
                ).equatable()
                LassoOverlay(
                    session: session, basisStandard: standard, viewport: viewport,
                    editable: editable)
                if session.workMode == .physical {
                    PhysicalSeedGhostOverlay(
                        session: session, standard: standard, viewport: viewport)
                    PhysicalReferenceOverlay(
                        session: session, standard: standard, viewport: viewport)
                } else if session.workMode == .compare {
                    PhysicalCompareOverlay(session: session, standard: standard, viewport: viewport)
                }
                Text(standard.label + (editable ? " · editing" : " · click to edit here")).font(
                    .caption2
                ).padding(4).foregroundStyle(editable ? Color.accentColor : Color.secondary)
                    .allowsHitTesting(false)
                if editable {
                    AnnotationViewportHeader(session: session).frame(
                        maxWidth: .infinity, alignment: .top
                    ).allowsHitTesting(false)
                }
                scaleBar(viewport).frame(
                    maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading
                ).allowsHitTesting(false)
            }.clipped().overlay {
                // Which of the three takes the next stroke.
                if editable { Rectangle().stroke(Color.accentColor.opacity(0.8), lineWidth: 1.5) }
            }
        }
    }

    // A length the operator can hold a car against. With the framing held
    // still it stays the same from sample to sample, and says what the zoom is.
    private func scaleBar(_ viewport: OrthoViewport) -> some View {
        let metres = AnnotationScaleBar.length(forHalfHeight: viewport.halfHeight)
        let points =
            viewport.size.height > 0
            ? CGFloat(metres / (viewport.halfHeight * 2)) * viewport.size.height : 0
        return VStack(alignment: .leading, spacing: 2) {
            Text(AnnotationScaleBar.label(metres)).font(.caption2.monospacedDigit())
            Rectangle().frame(width: max(points, 1), height: 2)
        }.foregroundStyle(.secondary).padding(6)
    }
}

/// Picks the scale bar's length: the largest of 1, 2 or 5 times a power of ten
/// that is no more than a quarter of the view's height.
enum AnnotationScaleBar {
    static func length(forHalfHeight halfHeight: Float) -> Float {
        let limit = max(halfHeight, 0.01) / 2
        let decade = pow(10, floor(log10(limit)))
        for multiple in [Float(5), 2, 1] where multiple * decade <= limit {
            return multiple * decade
        }
        return decade
    }

    static func label(_ metres: Float) -> String {
        metres >= 1 ? String(format: "%.0f m", metres) : String(format: "%.0f cm", metres * 100)
    }
}

/// Says, over the editing view, which object the next stroke belongs to, and
/// when the settled background behind the frame has just changed.
///
/// Both are things an operator otherwise learns from the far side of the
/// window, after the stroke.
struct AnnotationViewportHeader: View {
    @ObservedObject var session: AnnotationSession

    var body: some View {
        VStack(spacing: 4) {
            HStack(spacing: 6) {
                if let object = session.activeObject {
                    Circle().fill(AnnotationPalette.colour(forClass: object.objectClass)).frame(
                        width: 9, height: 9)
                    Text("Editing \(session.displayName(objectID: object.objectID))").bold()
                    Text("· \(session.selectionCount) points")
                    if session.hasUnsavedWork {
                        Text("· unsaved").foregroundStyle(
                            AnnotationPalette.colour(AnnotationPalette.unsavedIndex))
                    }
                } else {
                    Circle().stroke(Color.secondary).frame(width: 9, height: 9)
                    Text("No object chosen").bold()
                    Text(
                        session.selectionCount > 0
                            ? "· \(session.selectionCount) points belong to nothing yet"
                            : "· a selection will belong to nothing until one is")
                }
            }.font(.caption).padding(.horizontal, 8).padding(.vertical, 4).background(
                .black.opacity(0.7), in: Capsule())

            if session.backgroundUpdatedHere, let background = session.currentBackground {
                Label(
                    "Settled background updated at this frame · \(session.backgroundChanged.count)"
                        + " of \(background.pointCount) points changed, shown in white",
                    systemImage: "square.stack.3d.down.forward"
                ).font(.caption.bold()).foregroundStyle(.black).padding(.horizontal, 8).padding(
                    .vertical, 4
                ).background(.yellow, in: Capsule())
            }
        }.padding(.top, 6)
    }
}

/// Draws the settled background behind the frame's own points.
///
/// A snapshot is about seventy thousand returns and changes every fifteen
/// seconds or so, so it is its own canvas: stepping through the frames between
/// two snapshots redraws the few thousand foreground returns and leaves this
/// alone.
struct AnnotationBackgroundCanvas: View, Equatable {
    struct Identity: Equatable {
        var packDigest: String
        var backgroundID: Int
    }

    let points: BackgroundPoints
    /// Indices the snapshot added or moved, drawn in white over the rest.
    let changed: [Int]
    let basis: OrthoViewBasis
    let viewport: OrthoViewport
    let identity: Identity

    static func == (lhs: AnnotationBackgroundCanvas, rhs: AnnotationBackgroundCanvas) -> Bool {
        lhs.identity == rhs.identity && lhs.basis == rhs.basis && lhs.viewport == rhs.viewport
    }

    var body: some View {
        Canvas { context, size in
            let visible = CGRect(origin: .zero, size: size).insetBy(dx: -2, dy: -2)
            func path(_ indices: some Sequence<Int>, side: CGFloat) -> Path {
                var path = Path()
                for index in indices {
                    let p = simd_float3(points.x[index], points.y[index], points.z[index])
                    guard basis.shows(p) else { continue }
                    let screen = viewport.screenPoint(from: basis.project(p))
                    guard visible.contains(screen) else { continue }
                    path.addRect(
                        CGRect(
                            x: screen.x - side / 2, y: screen.y - side / 2, width: side,
                            height: side))
                }
                return path
            }
            context.fill(
                path(0..<points.count, side: 1.2),
                with: .color(AnnotationPointCanvas.backgroundColour.opacity(0.45)))
            context.fill(
                path(changed.lazy.filter { $0 < points.count }, side: 2),
                with: .color(AnnotationPalette.colour(AnnotationPalette.backgroundChangedIndex)))
        }.allowsHitTesting(false)
    }
}

/// One tick per frame of the pack: how much of each is labelled, where the
/// settled background changes, and where the operator is. Click to go there.
struct AnnotationFrameStrip: View {
    @ObservedObject var session: AnnotationSession
    /// Asked to step. Returns false when the step was refused.
    let go: (Int) -> Void

    static let agreedColour = Color(red: 0.25, green: 0.8, blue: 0.35)
    static let inQuestionColour = Color(red: 1.0, green: 0.7, blue: 0.15)

    var body: some View {
        let progress = session.frameProgress
        let current = session.sampleIndex
        return GeometryReader { geometry in
            Canvas { context, size in
                guard !progress.isEmpty else { return }
                let width = size.width / CGFloat(progress.count)
                let barTop: CGFloat = 7
                let barHeight = size.height - barTop
                for (index, frame) in progress.enumerated() {
                    let x = CGFloat(index) * width
                    let slot = CGRect(
                        x: x, y: barTop, width: max(width - 0.5, 0.5), height: barHeight)
                    context.fill(Path(slot), with: .color(.white.opacity(0.08)))
                    let agreed = barHeight * CGFloat(frame.fractionAgreed)
                    let questioned = barHeight * CGFloat(frame.fractionInQuestion)
                    context.fill(
                        Path(
                            CGRect(x: x, y: size.height - agreed, width: slot.width, height: agreed)
                        ), with: .color(Self.agreedColour))
                    context.fill(
                        Path(
                            CGRect(
                                x: x, y: size.height - agreed - questioned, width: slot.width,
                                height: questioned)), with: .color(Self.inQuestionColour))
                    if frame.backgroundUpdated {
                        var marker = Path()
                        marker.move(to: CGPoint(x: x - 3, y: 0))
                        marker.addLine(to: CGPoint(x: x + 3, y: 0))
                        marker.addLine(to: CGPoint(x: x, y: 6))
                        marker.closeSubpath()
                        context.fill(marker, with: .color(.yellow))
                    }
                }
                let here = CGRect(
                    x: CGFloat(current) * width - 0.5, y: barTop - 1, width: max(width, 2) + 1,
                    height: barHeight + 1)
                context.stroke(Path(here), with: .color(.white), lineWidth: 1.5)
            }.contentShape(Rectangle()).gesture(
                DragGesture(minimumDistance: 0).onEnded { value in
                    guard !progress.isEmpty, geometry.size.width > 0 else { return }
                    let index = Int(
                        value.location.x / geometry.size.width * CGFloat(progress.count))
                    go(min(max(index, 0), progress.count - 1))
                })
        }.frame(height: 26).padding(.horizontal, 8).padding(.vertical, 4).background(Color.black)
            .help(
                "One bar per frame. Green is agreed, amber is in question. A yellow marker is a "
                    + "settled-background update. Click to go to a frame.")
    }
}

/// Draws the sample's points, coloured by class as the main view colours them.
///
/// Each class goes into one Path and is filled once. A full-coverage sample
/// is a whole revolution — tens of thousands of points — and a fill per point
/// makes stepping through samples visibly slow.
struct AnnotationPointCanvas: View, Equatable {
    /// Which points these are, without comparing them.
    struct Identity: Equatable {
        var packDigest: String
        var sampleID: Int
    }

    let points: PackPoints
    /// Display classes: see `PointClass.displayClasses`.
    let classes: [UInt8]
    let basis: OrthoViewBasis
    let viewport: OrthoViewport
    let visibility: PointVisibility?
    /// Which returns are agreed and which in question, when the filter needs
    /// them. Compared by revision, not by contents.
    let labels: PointLabelSets?
    let identity: Identity
    /// Colour by raw intensity instead of by class, from the table the 3D
    /// view uses too. Nil draws the class palette with no intensity in it.
    var intensity: IntensityColouring? = nil

    struct IntensityColouring: Equatable {
        var spec: IntensityDisplaySpec
        var available: Bool
    }

    // Points are immutable under a pack digest and sample, so two canvases
    // with the same identity draw the same points. Comparing that instead of
    // the arrays is what lets the session publish during a drag, for the
    // candidate count, without every publish redrawing the whole cloud.
    static func == (lhs: AnnotationPointCanvas, rhs: AnnotationPointCanvas) -> Bool {
        lhs.identity == rhs.identity && lhs.basis == rhs.basis && lhs.viewport == rhs.viewport
            && lhs.visibility == rhs.visibility && lhs.labels == rhs.labels
            && lhs.intensity == rhs.intensity
    }

    static let backgroundColour = Color(red: 0.55, green: 0.55, blue: 0.62)
    static let foregroundColour = Color(red: 0.35, green: 0.95, blue: 0.4)
    static let groundColour = Color(red: 0.68, green: 0.57, blue: 0.38)

    var body: some View { if let intensity { intensityBody(intensity) } else { classBody } }

    // One path per raw code in use, each filled once from the shared table.
    private func intensityBody(_ colouring: IntensityColouring) -> some View {
        let table = colouring.spec.table(available: colouring.available)
        return Canvas { context, size in
            var paths = [Path](repeating: Path(), count: table.count)
            var used = [Bool](repeating: false, count: table.count)
            let visible = CGRect(origin: .zero, size: size).insetBy(dx: -2, dy: -2)
            for index in 0..<points.count {
                guard
                    PointVisibility.isVisible(
                        index, classes: classes, under: visibility, labels: labels)
                else { continue }
                let p = simd_float3(points.x[index], points.y[index], points.z[index])
                guard basis.shows(p) else { continue }
                let screen = viewport.screenPoint(from: basis.project(p))
                guard visible.contains(screen) else { continue }
                let code = index < points.intensity.count ? Int(points.intensity[index]) : 0
                paths[code].addRect(
                    CGRect(x: screen.x - 0.9, y: screen.y - 0.9, width: 1.8, height: 1.8))
                used[code] = true
            }
            for (code, path) in paths.enumerated() where used[code] {
                let c = table[code]
                context.fill(
                    path,
                    with: .color(Color(red: Double(c.x), green: Double(c.y), blue: Double(c.z))))
            }
        }.allowsHitTesting(false)
    }

    private var classBody: some View {
        Canvas { context, size in
            var background = Path()
            var foreground = Path()
            var ground = Path()
            var unclassified = Path()
            // Generous, so a return on the edge is drawn rather than popping
            // in a frame late while panning.
            let visible = CGRect(origin: .zero, size: size).insetBy(dx: -2, dy: -2)
            for index in 0..<points.count {
                guard
                    PointVisibility.isVisible(
                        index, classes: classes, under: visibility, labels: labels)
                else { continue }
                let p = simd_float3(points.x[index], points.y[index], points.z[index])
                guard basis.shows(p) else { continue }
                let screen = viewport.screenPoint(from: basis.project(p))
                // Zoomed in, most of the sample is off screen, and a path of
                // tens of thousands of rectangles nobody can see is most of
                // the cost of a redraw.
                guard visible.contains(screen) else { continue }
                let rect = CGRect(x: screen.x - 0.75, y: screen.y - 0.75, width: 1.5, height: 1.5)
                switch index < classes.count ? classes[index] : PointClass.unclassified {
                case PointClass.foreground: foreground.addRect(rect)
                case PointClass.ground: ground.addRect(rect)
                case PointClass.background: background.addRect(rect)
                default: unclassified.addRect(rect)
                }
            }
            context.fill(background, with: .color(Self.backgroundColour.opacity(0.6)))
            context.fill(ground, with: .color(Self.groundColour.opacity(0.7)))
            context.fill(unclassified, with: .color(.white.opacity(0.65)))
            context.fill(foreground, with: .color(Self.foregroundColour.opacity(0.9)))
        }.allowsHitTesting(false)
    }
}

// MARK: - Close guard

/// Holds the window open while anything is unsaved.
///
/// Disabling the close button is what AppKit itself honours: the red button
/// does nothing and ⌘W beeps rather than closing. Replacing the window's
/// delegate to intercept the close would fight SwiftUI, which owns it.
struct WindowCloseGuard: NSViewRepresentable {
    var blocked: Bool

    func makeNSView(context: Context) -> NSView { NSView() }

    func updateNSView(_ view: NSView, context: Context) {
        let blocked = blocked
        // The view is attached to its window after the first update.
        DispatchQueue.main.async {
            view.window?.standardWindowButton(.closeButton)?.isEnabled = !blocked
        }
    }

    static func dismantleNSView(_ view: NSView, coordinator: ()) {
        view.window?.standardWindowButton(.closeButton)?.isEnabled = true
    }
}

// MARK: - Shortcut labels

/// A title split around the first occurrence of a shortcut's letter, either
/// case, or nil when the title does not contain it.
func shortcutSplit(
    _ title: String, key: Character
) -> (before: String, letter: String, after: String)? {
    guard let i = title.firstIndex(where: { $0.lowercased() == key.lowercased() }) else {
        return nil
    }
    return (String(title[..<i]), String(title[i]), String(title[title.index(after: i)...]))
}

/// A title with its single-key shortcut underlined, as menus once showed
/// them. A title without that letter is returned plain.
func shortcutLabel(_ title: String, key: Character) -> Text {
    guard let part = shortcutSplit(title, key: key) else { return Text(title) }
    return Text(part.before) + Text(part.letter).underline() + Text(part.after)
}
