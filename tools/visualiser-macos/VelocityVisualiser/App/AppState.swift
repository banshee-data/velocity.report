// AppState.swift
// Global application state for the Velocity Visualiser.
//
// This class manages:
// - Connection state to the gRPC server
// - Playback state (live vs replay, pause/play, rate)
// - Overlay visibility toggles
// - Selected track for labelling

import AppKit
import Combine
import Foundation
import UniformTypeIdentifiers
import os

private let logger = DevLogger(category: "AppState")

/// Global application state, observable by SwiftUI views.
@available(macOS 15.0, *) @MainActor class AppState: ObservableObject {

    let followingReview = FollowingReviewSession()
    var annotationReplayFocus = AnnotationReplayFocus()
    let identityReview = IdentityReviewSession()

    private static let testEnvironmentKeys = [
        "XCTestConfigurationFilePath", "XCTestBundlePath", "XCInjectBundleInto",
    ]

    nonisolated static var isRunningUnderXCTest: Bool {
        testEnvironmentKeys.contains { ProcessInfo.processInfo.environment[$0] != nil }
            || NSClassFromString("XCTestCase") != nil
    }

    nonisolated static var shouldAutoConnectOnStartup: Bool { !isRunningUnderXCTest }

    enum PlaybackMode: String, Equatable {
        case unknown
        case live
        case replayNonSeekable
        case replaySeekable

        var modeLabel: String {
            switch self {
            case .unknown: return "CONNECTING"
            case .live: return "LIVE"
            case .replayNonSeekable: return "REPLAY (PCAP)"
            case .replaySeekable: return "REPLAY (VRLOG)"
            }
        }
    }

    enum PlaybackCommandKind: Equatable {
        case togglePlayPause
        case seek
        case stepForward
        case stepBackward
        case setRate
    }

    /// Display mode for the timeline clock in playback controls.
    enum TimeDisplayMode: String, CaseIterable, Equatable {
        case elapsed  // "0:12 / 1:30"
        case remaining  // "-1:18 / 1:30"
        case frames  // "F120/900"

        /// Returns the next mode in the cycle.
        var next: TimeDisplayMode {
            let all = Self.allCases
            let idx = all.firstIndex(of: self)!
            return all[(idx + 1) % all.count]
        }

        var menuLabel: String {
            switch self {
            case .elapsed: return "Elapsed Time"
            case .remaining: return "Remaining Time"
            case .frames: return "Frame Index"
            }
        }
    }

    // MARK: - Connection State

    @Published var isConnected: Bool = false
    @Published var isConnecting: Bool = false
    /// The frame stream's host:port, from `connection.server`.
    @Published var serverAddress: String = VelocityReportServer.local.streamAddress
    @Published var connectionError: String?
    /// True once the visualiser service has answered: GetCapabilities on the
    /// new client, or the frame stream accepted. `isConnected` turns true as
    /// soon as a transport exists, listening or not.
    @Published private(set) var isStreamOpen: Bool = false
    /// velocity.report's server and connection state, for Settings ▸ Servers
    /// and the status indicator, which must not redraw on every frame.
    let connection: VelocityReportConnection
    /// Where the server is kept; nil under XCTest.
    private let serverDefaults: UserDefaults?

    // MARK: - Connection lifecycle

    /// True from launch (or Reconnect) until `disconnect()`: while it is, a
    /// failed or dropped connection is retried with `reconnectBackoff`.
    private(set) var wantsConnection = false
    /// Failures in a row since a stream last opened, which sets the next wait.
    private(set) var failuresSinceConnected = 0
    /// Every connect() that made a client: what Reconnect and a changed URL
    /// are counted by.
    private(set) var connectionAttempts = 0
    var reconnectBackoff = ReconnectBackoff()
    /// How a retry waits out its delay. Tests replace it with a fake clock.
    var reconnectSleep: @MainActor (Duration) async throws -> Void = {
        try await Task.sleep(for: $0)
    }
    /// Makes the frame stream's client. Tests replace it with one that fails
    /// at once, so nothing dials a real server.
    var makeVisualiserClient: (String) -> VisualiserClient = { VisualiserClient(address: $0) }
    private var retryTask: Task<Void, Never>?
    /// The scheduled retry, while there is one.
    var isRetryScheduled: Bool { retryTask != nil }
    private var connectionStatusSync: AnyCancellable?
    /// True while a return-to-live request is in flight, so the Live toggle can
    /// show progress and reject a second press.
    @Published var isReturningToLive: Bool = false
    /// Non-published twin of `isReturningToLive`, so the re-entrancy guard can
    /// bite synchronously without publishing from inside a view update.
    private var returnToLiveInFlight = false
    /// True while the background grid is still settling. Foreground extraction
    /// produces nothing until it finishes, so the scene is legitimately empty
    /// for about a minute after going live — which otherwise looks like a
    /// sensor that has stopped.
    @Published var isSettling: Bool = false
    /// Seconds spent settling so far. Shown instead of a percentage: settling
    /// can finish on convergence well before its ceiling, so a fraction of an
    /// unknown total says less than the time on the clock.
    @Published var settlingElapsedSeconds: Float = 0
    /// Live input with no packets arriving. Frames keep flowing while a sensor
    /// is silent — they are simply empty — so this cannot be inferred here.
    @Published var sensorSilent: Bool = false

    // MARK: - Playback State

    @Published var isPaused: Bool = false
    @Published var playbackRate: Float = 1.0
    @Published var currentTimestamp: Int64 = 0
    @Published var currentFrameID: UInt64 = 0
    @Published var playbackMode: PlaybackMode = .live
    @Published fileprivate(set) var hasPlaybackMetadata: Bool = false

    // For replay mode
    @Published var logStartTimestamp: Int64 = 0
    @Published var logEndTimestamp: Int64 = 0
    @Published var replayProgress: Double = 0.0
    @Published var isSeekingInProgress: Bool = false  // Prevents progress updates while seeking
    @Published var replayFinished: Bool = false  // True when replay stream reached EOF
    @Published var currentFrameIndex: UInt64 = 0  // 0-based index in log (for stepping)
    @Published var totalFrames: UInt64 = 0
    // True when seek/step is supported, for example .vrlog replay.
    @Published var isSeekable: Bool = false

    /// What the server says is driving the pipeline. Independent of
    /// `isSeekable`, which is a capability: a VRLOG replay happens to be
    /// seekable and a PCAP replay happens not to be, but neither implies the
    /// other. `.unspecified` means there is no source report yet, so nothing is
    /// assumed.
    @Published var sourceMode: SourceMode = .unspecified

    /// True while the server is recording a VRLOG.
    @Published var isRecording: Bool = false
    @Published var timeDisplayMode: TimeDisplayMode = .elapsed  // Clock display mode
    @Published private(set) var inFlightPlaybackCommand: PlaybackCommandKind?
    @Published private(set) var commandStartedAt: Date?
    @Published private(set) var pendingSeekTargetTimestamp: Int64?
    @Published private(set) var pendingSeekTargetFrameIndex: UInt64?

    // MARK: - Overlay Toggles

    @Published var showPoints: Bool = true
    @Published var showBackground: Bool = true  // Background grid points (K toggle)
    @Published var showBoxes: Bool = true
    @Published var showClusters: Bool = true  // M4: Cluster rendering toggle
    @Published var showTrails: Bool = true
    @Published var showVelocity: Bool = true
    @Published var showDebug: Bool = false
    @Published var showGating: Bool = false  // M6: Gating ellipses
    @Published var showAssociation: Bool = false  // M6: Association lines
    @Published var showResiduals: Bool = false  // M6: Residual vectors
    @Published var showGrid: Bool = true  // Ground reference grid
    /// Gerardus's city tiles around a placed site.
    @Published var showCityTiles: Bool = true {
        didSet {
            renderer?.showCityTiles = showCityTiles
            renderer?.view?.needsDisplay = true
        }
    }
    /// The faces (W toggle): the DataSF box walls, from public footprints and
    /// 3DEP, and the site model's wall planes. Off hides both, whatever the
    /// alignment pane's own toggles say.
    @Published var showFaces: Bool = true { didSet { alignment.showFaces = showFaces } }
    @Published var showTrackLabels: Bool = true {
        didSet { if showTrackLabels && !oldValue { reprojectLabels() } }
    }
    @Published var pointSize: Float = 5.0  // Point size for rendering (1-20)

    // MARK: - Labelling State

    @Published var selectedTrackID: String?
    @Published var showLabelPanel: Bool = false
    @Published var showSidePanel: Bool = false
    @Published var showFilterPane: Bool = false  // Separate filter pane on the right

    /// Local cache of user-assigned labels, keyed by track ID.
    /// Provides immediate feedback in the track list before the server round-trips.
    @Published var userLabels: [String: String] = [:]

    /// Local cache of user-assigned quality flags, keyed by track ID.
    /// Provides immediate feedback in the track list before the server round-trips.
    @Published var userQualityFlags: [String: String] = [:]

    /// Ordered track IDs as displayed in the track list.
    /// Updated by TrackListView whenever the list re-sorts so that
    /// up/down keyboard navigation follows the visible ordering.
    var trackListOrder: [String] = []
    // MARK: - Frame Data

    // Note: currentFrame is NOT @Published to avoid SwiftUI update cycles
    // Frames are delivered directly to the renderer via registerRenderer()
    var currentFrame: FrameBundle?
    /// The packet keys of the point frame at `currentTimestamp`, set with it,
    /// so the two always describe one frame. A background frame carries no
    /// points and shares the time of the frame before it, so it leaves them
    /// as they are. Empty when the source sends none. Not published: the
    /// annotation window reads them when `currentTimestamp` moves.
    private(set) var currentPacketKeys: [UInt64] = []
    @Published var frameCount: UInt64 = 0
    @Published var fps: Double = 0.0

    // MARK: - Stats

    @Published var pointCount: Int = 0
    @Published var clusterCount: Int = 0
    @Published var trackCount: Int = 0
    @Published var cacheStatus: String = ""  // M3.5: Background cache status
    // Projected track labels for overlay.
    @Published var trackLabels: [MetalRenderer.TrackScreenLabel] = []
    /// Metal view drawable size — intentionally NOT @Published to avoid
    /// GeometryReader → metalViewSize → objectWillChange → layout → cycle.
    var metalViewSize: CGSize = .zero
    /// Cached data for the currently selected track, updated each frame.
    /// Used by inspector views to avoid reading non-Published currentFrame.
    @Published var selectedTrackData: Track?

    func currentSelectedTrackData() -> Track? { selectedTrackData }

    // MARK: - Track Filters

    // Only show foreground points inside bounding boxes.
    @Published var filterOnlyInBox: Bool = false
    @Published var filterMinHits: Int = 0  // Minimum number of frames (hits) for a track
    @Published var filterMaxHits: Int = 0  // Maximum hits (0 = no limit)
    @Published var filterMinPointsPerFrame: Int = 0  // Minimum observation count per frame
    @Published var filterMaxPointsPerFrame: Int = 0  // Maximum observation count (0 = no limit)

    /// Track IDs that have been admitted by the filter at least once.
    /// Once a track passes the filter criteria, it stays visible for its entire lifetime.
    /// This set is cleared when filter parameters change, forcing re-evaluation.
    private(set) var admittedTrackIDs: Set<String> = []

    /// Evaluate whether a track passes the current filter criteria.
    private func trackPassesFilter(_ track: Track) -> Bool {
        if filterMinHits > 0 && track.hits < filterMinHits { return false }
        if filterMaxHits > 0 && track.hits > filterMaxHits { return false }
        if filterMinPointsPerFrame > 0 && track.observationCount < filterMinPointsPerFrame {
            return false
        }
        if filterMaxPointsPerFrame > 0 && track.observationCount > filterMaxPointsPerFrame {
            return false
        }
        return true
    }

    /// Update admitted tracks based on current frame.
    /// Tracks that pass filters are permanently admitted until filters change.
    func updateAdmittedTracks() {
        guard let trackSet = currentFrame?.tracks else { return }
        for track in trackSet.tracks {
            if trackPassesFilter(track) { admittedTrackIDs.insert(track.trackID) }
        }
    }

    /// Reset admitted tracks — called when filter parameters change.
    func resetAdmittedTracks(reason: String = "unspecified") {
        let previousCount = admittedTrackIDs.count
        admittedTrackIDs.removeAll()
        // Re-evaluate current frame immediately
        updateAdmittedTracks()
        logger.debug(
            "resetAdmittedTracks(reason: \(reason)) previous=\(previousCount) current=\(self.admittedTrackIDs.count) filtersActive=\(self.hasActiveFilters)"
        )
    }

    /// Tracks that have been admitted by filters, drawn from allSeenTracks
    /// so they persist even after leaving the current frame.
    var filteredTracks: [Track] {
        guard hasActiveFilters else { return Array(allSeenTracks.values) }
        return allSeenTracks.values.filter { admittedTrackIDs.contains($0.trackID) }
    }

    /// Set of track IDs that pass the current filters.
    var filteredTrackIDs: Set<String> { Set(filteredTracks.map { $0.trackID }) }

    /// Whether any filter is actively narrowing the track set.
    var hasActiveFilters: Bool {
        filterOnlyInBox || filterMinHits > 0 || filterMaxHits > 0 || filterMinPointsPerFrame > 0
            || filterMaxPointsPerFrame > 0
    }

    // MARK: - Track History (for velocity/heading graphs)

    /// Per-track history of velocity and heading samples.
    struct TrackSample {
        let frameIndex: UInt64
        let speedMps: Float
        let maxSpeedMps: Float
        let headingDeg: Float
    }

    /// The site being shown, which owns its tracks, background, reference
    /// and street marks. Replaced, never reused, by `switchSite`.
    @Published private(set) var siteContext = SiteContext()

    /// Replaces the site context: every holder of per-site state leaves the
    /// old site, and the new context starts empty. The stream itself is the
    /// caller's to restart.
    func enterSite(_ next: SiteContext, alignmentSite: AlignmentSite? = nil) {
        siteRecording = nil
        clearAll()
        prepareForNewReplay()
        currentRunID = nil
        runBrowserState.selectedRunID = nil
        renderer?.leaveSite(for: next)
        alignment.leaveSite(for: next)
        siteContext = next
        city.currentSite = next.site
        if let site = next.site { alignment.enterCitySite(site, clip: alignmentSite) }
        // In city mode the camera flies to the site: its sensor, or for a
        // site not yet placed its marker, so a click always goes somewhere.
        if let renderer, renderer.isCityMode,
            let at = next.site?.sensorCityPosition ?? next.site?.markerCityENU
        {
            renderer.fly(to: at)
        }
    }

    /// City mode on or off: the renderer's world becomes the city's, and the
    /// street painter, which works in the site's plan view, stops. In city
    /// mode the sites around the camera play from their published scenes.
    func cityModeChanged(_ on: Bool) {
        if on { streets.setPainting(false) }
        laneReview.setActive(on, sites: city.sites)
        let centre = city.tileset.map { $0.root.cityCentre }
        renderer?.setCityMode(on, overview: centre)
        reprojectLabels()
        nearbyTimer?.invalidate()
        nearbyTimer = nil
        if on {
            nearbyTimer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) {
                [weak self] _ in Task { @MainActor in await self?.refreshNearbySites() }
            }
        } else {
            nearby.stopAll()
            renderer?.setNearbySites([])
        }
    }

    /// Plays the nearby sites one step: which play follows the camera, and
    /// each shows its own frame on its own clock.
    func refreshNearbySites() async {
        guard let renderer, renderer.isCityMode, !nearbyRefreshing else { return }
        nearbyRefreshing = true
        defer { nearbyRefreshing = false }
        let target = renderer.origin.world(renderer.camera.target)
        nearby.update(sites: city.sites, focusedID: siteContext.site?.id, near: target)
        let frames = await nearby.frames()
        guard renderer.isCityMode else { return }
        renderer.setNearbySites(frames)
        let clocks = Dictionary(
            frames.compactMap { f in f.clock.map { (f.siteID, $0) } },
            uniquingKeysWith: { a, _ in a })
        if clocks != city.live.siteClocks { city.live.siteClocks = clocks }
    }

    /// Where the operator's per-site preferences (live servers) are kept;
    /// nil under XCTest.
    var siteDefaults: UserDefaults? { serverDefaults }
    /// Replaces velocity.report's replay calls, for tests.
    var siteReplayServiceOverride: SiteReplayService?

    /// Ring buffer of recent samples per track (keyed by trackID).
    private(set) var trackHistory: [String: [TrackSample]] {
        get { siteContext.tracks.history }
        _modify { yield &siteContext.tracks.history }
        set { siteContext.tracks.history = newValue }
    }
    /// Persistent all-time max speed per track (survives ring-buffer eviction).
    private(set) var trackMaxSpeed: [String: Float] {
        get { siteContext.tracks.maxSpeed }
        _modify { yield &siteContext.tracks.maxSpeed }
        set { siteContext.tracks.maxSpeed = newValue }
    }
    /// Persistent all-time max hits per track across the current session/replay.
    private(set) var trackMaxHits: [String: Int] {
        get { siteContext.tracks.maxHits }
        _modify { yield &siteContext.tracks.maxHits }
        set { siteContext.tracks.maxHits = newValue }
    }
    private static let maxHistorySamples = 120  // ~12 s at 10 Hz

    /// Accumulated tracks across all frames in the current session/replay.
    /// Tracks persist in this dictionary even after they leave the sensor's field of view,
    /// ensuring the track list does not lose entries when a track goes out of frame.
    /// Cleared on disconnect, new replay, clearAll, or a site switch.
    private(set) var allSeenTracks: [String: Track] {
        get { siteContext.tracks.allSeen }
        _modify { yield &siteContext.tracks.allSeen }
        set { siteContext.tracks.allSeen = newValue }
    }
    /// Track IDs present in the most recent frame (for in-view indicators).
    private(set) var inViewTrackIDs: Set<String> {
        get { siteContext.tracks.inView }
        _modify { yield &siteContext.tracks.inView }
        set { siteContext.tracks.inView = newValue }
    }

    // MARK: - Renderer

    /// Weak reference to the Metal renderer for direct frame delivery
    private(set) weak var renderer: MetalRenderer?

    /// The main view's camera, for a second view that wants to look at the
    /// scene from the same place.
    var mainCamera: Camera? { renderer?.camera }

    /// Register the renderer to receive frame updates directly
    func registerRenderer(_ renderer: MetalRenderer) {
        self.renderer = renderer
        renderer.cityTiles.setTileset(city.tileset, url: city.tilesetURL)
        renderer.showCityTiles = showCityTiles
        renderer.citySites = city.sites
        renderer.onCityOverlay = { [weak self] overlay in
            // Published from the draw: hand it to SwiftUI on the next turn.
            DispatchQueue.main.async { self?.city.live.overlay = overlay }
        }
        alignment.sink = renderer
        road.sink = renderer
        road.referenceSink = renderer
        drive.sink = renderer
        drive.frames = renderer
        drive.drawCalls = { [weak renderer] in renderer?.roadDrawCalls ?? 0 }
        let drive = drive
        renderer.frameTimingSink = { interval, encode, gpu in
            DispatchQueue.main.async {
                drive.noteFrame(interval: interval, encodeMs: encode, gpuMs: gpu)
            }
        }
        streets.sink = renderer
        camera.sink = renderer
        runComparison.publishGeometry = { [weak renderer] geometry, baseline in
            renderer?.setComparisonGeometry(geometry, for: baseline)
        }
        logger.info("Renderer registered")
    }

    /// Reproject track labels after camera movement (orbit/pan/zoom).
    func reprojectLabels() {
        guard showTrackLabels, let r = renderer, metalViewSize.width > 0 else { return }
        trackLabels = r.projectTrackLabels(viewSize: metalViewSize).map { label in
            var patched = label
            patched.userLabel = userLabels[label.id] ?? ""
            return patched
        }
    }

    /// Update the cached Metal view size and skip redundant writes to reduce SwiftUI churn.
    func updateMetalViewSize(_ newSize: CGSize, source: String) {
        guard metalViewSize != newSize else { return }
        let formattedSize = String(format: "%.1fx%.1f", newSize.width, newSize.height)
        logger.debug("metalViewSize <- \(formattedSize) source=\(source)")
        metalViewSize = newSize
        streets.viewSize = newSize
        reprojectLabels()
    }

    // MARK: - Internal

    private var grpcClient: VisualiserClient?
    var playbackCommandClientOverride: PlaybackRPCClient?
    private var lastFrameTime: Date = Date()
    /// Clock for throttling @Published UI updates when the side panel is
    /// open.  Metal rendering runs at full speed regardless.
    private var lastUIUpdateClock = ContinuousClock.now
    private var clientDelegate: ClientDelegateAdapter?
    private let labelClient = LabelAPIClient()  // M6: REST API client for labels
    private let defaultRunTrackLabelClient = RunTrackLabelAPIClient()  // Run-track labels
    /// Substitute run-track API client, for tests. Without it a test that
    /// exercises returnToLive() posts to whatever server is actually listening
    /// on the default port and switches its source out from under the operator.
    var runTrackLabelClientOverride: RunTrackLabelAPIClient?
    private var runTrackLabelClient: RunTrackLabelAPIClient {
        runTrackLabelClientOverride ?? defaultRunTrackLabelClient
    }
    let runBrowserState: RunBrowserState
    private var queuedSeekProgress: Double?
    private var seekWaitFrameCount: Int = 0  // Frames since seek RPC completed; safety valve
    private var playbackStateGeneration: UInt64 = 0
    private var lastSeenReplayEpoch: UInt64 = 0

    // MARK: - Run State

    @Published var currentRunID: String? {  // Current run being replayed
        didSet {
            if currentRunID != oldValue {
                followingReview.recordingChanged(to: currentRunID)
                identityReview.runChanged(currentRunID)
                highlightIdentityPin(nil)
            }
        }
    }
    @Published var showRunBrowser: Bool = false  // Show run browser sheet
    @Published private(set) var showComparisonBrowser = false
    let runComparison = RunComparison()

    func toggleComparisonBrowser() {
        showComparisonBrowser.toggle()
        runComparison.setVisible(showComparisonBrowser)
    }
    @Published var reviewContextMessage: String?
    @Published private(set) var isResolvingReviewRun = false

    func identityReviewRun(_ runID: String) async throws -> Run {
        try await runTrackLabelClient.getRun(runID)
    }

    func highlightIdentityPin(_ id: String?) { renderer?.setIdentityPin(id) }

    /// Leave drawing mode without discarding marks, giving track picking and
    /// the review controls the viewport and one inspector column.
    func openTrackReview() {
        streets.setPainting(false)
        showRoadPane = false
        showAlignmentPane = false
        showCameraPane = false
        showSidePanel = true
    }

    func openFollowingReview(_ runID: String) async {
        if currentRunID != runID { await openRun(runID) }
        guard currentRunID == runID else { return }
        openTrackReview()
        showSidePanel = false
        await followingReview.openRecording(runID: runID, at: currentTimestamp)
        refreshFollowingOverlay()
    }

    /// Attach a late-joining client to the replay's run without seeking,
    /// reloading the recording or restarting the stream.
    func useCurrentReplayForReview(status: (() async throws -> PlaybackStatus)? = nil) async {
        guard !isResolvingReviewRun, currentRunID == nil, sourceMode == .vrlog else { return }
        isResolvingReviewRun = true
        reviewContextMessage = nil
        defer { isResolvingReviewRun = false }
        let generation = playbackStateGeneration
        let readStatus = status ?? { try await self.runTrackLabelClient.getPlaybackStatus() }
        do {
            let before = try await readStatus()
            if runBrowserState.runs.isEmpty { await runBrowserState.fetchRuns() }
            let after = try await readStatus()
            guard generation == playbackStateGeneration, currentRunID == nil, sourceMode == .vrlog,
                before.mode == "vrlog", after.mode == "vrlog", before.vrlogPath == after.vrlogPath,
                let id = LaneSteps.replayRun(
                    vrlogPath: after.vrlogPath,
                    runs: runBrowserState.runs.map { ($0.runId, $0.vrlogPath) }),
                let run = runBrowserState.runs.first(where: { $0.runId == id })
            else {
                reviewContextMessage =
                    "The replay changed or has no unique run. Choose its recording in Runs."
                return
            }
            let clip = run.clipId?.trimmingCharacters(in: .whitespaces) ?? ""
            alignment.noteLoadedRun(
                fullFrames: run.holdsFullFrames, captureRef: clip.isEmpty ? id : clip, runID: id)
            currentRunID = id
            runBrowserState.selectedRunID = id
        } catch {
            reviewContextMessage = "Could not identify the replay: \(error.localizedDescription)"
        }
    }

    /// The run whose recording the server is replaying, when no run is open
    /// here: a replay started from the web, or before the app restarted.
    /// Matched by the replayed path against the latest runs.
    func runOfCurrentReplay() async -> String? {
        guard currentRunID == nil, sourceMode == .vrlog,
            let status = try? await runTrackLabelClient.getPlaybackStatus()
        else { return nil }
        if runBrowserState.runs.isEmpty { await runBrowserState.fetchRuns() }
        return LaneSteps.replayRun(
            vrlogPath: status.vrlogPath, runs: runBrowserState.runs.map { ($0.runId, $0.vrlogPath) }
        )
    }

    /// Opens a run as the run browser does: loads its recording for replay
    /// and makes it the current run.
    func openRun(_ runID: String) async {
        await loadRunForReplayAndUpdateAppState(
            runID: runID, appState: self, runBrowserState: runBrowserState
        ) { await self.runBrowserState.loadRunForReplay(runID) }
    }

    // MARK: - Links (velocityreport://)

    /// What the last link left to say, shown until dismissed: why it was
    /// refused, or a notice about how it opened. Nil when there is nothing.
    @Published var linkAlert: LinkAlert?

    struct LinkAlert: Equatable {
        enum Kind: Equatable {
            /// The link opened nothing.
            case refused
            /// The link opened its run, not quite as asked.
            case notice
        }
        let kind: Kind
        let message: String

        static func refused(_ message: String) -> LinkAlert {
            .init(kind: .refused, message: message)
        }
        static func notice(_ message: String) -> LinkAlert {
            .init(kind: .notice, message: message)
        }

        var title: String { kind == .refused ? "Cannot open link" : "Link opened" }
    }

    /// A frame a link asked for, waiting for the replay its own load started.
    /// `generation` is the playback generation that load's stream restart
    /// began, so frames from the replay that was playing before the link, or
    /// from one opened after it, never apply it.
    struct PendingLinkFrame: Equatable {
        let runID: String
        let frame: UInt64
        let generation: UInt64
    }

    private(set) var pendingLinkFrame: PendingLinkFrame?

    /// The run a link is loading, with the frame the latest link for that
    /// run asked for: a second link to the same run while it loads replaces
    /// the frame rather than failing.
    private struct LinkLoad {
        let runID: String
        var frame: UInt64?
    }

    private var linkLoad: LinkLoad?

    /// Open a velocityreport:// link: load the run it names as the run
    /// browser's Open does, then show the frame it names. A link that cannot
    /// be opened says why in `linkAlert` and changes nothing else.
    func openLink(_ url: URL) async {
        logger.info("Opening link \(url.absoluteString)")
        switch VisualiserURL.parse(url) {
        case .failure(let error): linkAlert = .refused(error.message)
        case .success(.run(let runID, let frame)): await openLinkedRun(runID, frame: frame)
        }
    }

    private func openLinkedRun(_ runID: String, frame: UInt64?) async {
        if let load = linkLoad {
            guard load.runID == runID else {
                linkAlert = .refused(
                    "Run \(load.runID) is still loading from an earlier link. Open this link again once it has."
                )
                return
            }
            // The same run, linked again while it loads: the latest frame wins.
            linkLoad?.frame = frame
            return
        }
        linkLoad = LinkLoad(runID: runID, frame: frame)
        defer { linkLoad = nil }

        let server = VelocityReportServer.saved(in: serverDefaults).urlDescription
        let run: Run
        switch await runBrowserState.findRun(runID) {
        case .success(let found): run = found
        case .failure(.notFound):
            linkAlert = .refused("The server at \(server) has no run \(runID).")
            return
        case .failure(.unreachable(let reason)):
            linkAlert = .refused(
                "Could not ask the server at \(server) for run \(runID): \(reason)")
            return
        }
        guard run.hasVRLog else {
            linkAlert = .refused("Run \(runID) has no recording to replay.")
            return
        }
        // Whatever an earlier list or load left there is not this link's.
        runBrowserState.error = nil
        // Any frame still waiting belongs to a replay this load replaces.
        pendingLinkFrame = nil
        await openRun(runID)
        guard runBrowserState.selectedRunID == runID, currentRunID == runID else {
            linkAlert = .refused(
                runBrowserState.error.map { "Could not open run \(runID): \($0)" }
                    ?? "Could not open run \(runID): another run is still loading.")
            return
        }
        linkAlert = nil
        // After the load, not before: until the load restarts the stream,
        // frames still come from whatever was playing, and its length and
        // position are not this run's. The restart bumped the generation.
        if let wanted = linkLoad?.frame {
            pendingLinkFrame = PendingLinkFrame(
                runID: runID, frame: wanted, generation: playbackStateGeneration)
        }
    }

    /// Show the frame a link asked for, once the replay the link's load
    /// started is seekable and its length known. Called with every frame;
    /// does nothing until then, and nothing once the frame has been asked for.
    func applyPendingLinkFrame() {
        guard let pending = pendingLinkFrame else { return }
        guard pending.generation == playbackStateGeneration, currentRunID == pending.runID else {
            // Another replay started before this one's frames arrived.
            pendingLinkFrame = nil
            return
        }
        guard displayPlaybackMode == .replaySeekable, totalFrames > 0, !playbackControlsBusy else {
            return
        }
        pendingLinkFrame = nil
        let last = totalFrames - 1
        if pending.frame > last {
            linkAlert = .notice(
                "Run \(pending.runID) has \(totalFrames) frames (0 to \(last)); the link asked for frame \(pending.frame), so the last is shown."
            )
        }
        showFrame(min(pending.frame, last))
    }

    var canRequestReviewFrame: Bool { playbackRPCClient != nil && isConnected && isStreamOpen }

    /// Pause on a frame index (from 0), as stepping does.
    func showFrame(_ frame: UInt64) {
        guard displayPlaybackMode == .replaySeekable, totalFrames > 0, !playbackControlsBusy else {
            return
        }
        runStepCommand(kind: .seek, targetFrame: min(frame, totalFrames - 1))
    }

    /// The playback generation, for tests that deliver frames.
    var playbackGenerationForTesting: UInt64 { playbackStateGeneration }

    // MARK: - Alignment (Gerardus)

    /// The optional client for the Gerardus alignment service. Until a server
    /// answers its probe it is unavailable, its pane and toolbar button are
    /// hidden, and nothing else in the app changes.
    let alignment: AlignmentSession
    /// The street painter, over the reference the alignment pane placed.
    let streets: StreetPainterSession
    @Published var showAlignmentPane: Bool = false {
        // Closing the pane stops an accumulation's collection, and with it
        // velocity.report's full frames, and leaves paint mode.
        didSet {
            if oldValue, !showAlignmentPane {
                alignment.paneClosed()
                streets.setPainting(false)
            }
        }
    }

    /// The toolbar's Paint streets switch: opens the alignment pane in
    /// paint mode, or leaves paint mode.
    func toggleStreetPainting() {
        if streets.isPainting {
            streets.setPainting(false)
        } else {
            showAlignmentPane = alignment.isAvailable
            streets.setPainting(true)
        }
    }
    private var alignmentAvailability: AnyCancellable?
    private var alignmentProbing: AnyCancellable?
    /// The connected Gerardus server's tiles, for the city view.
    private var cityServerTiles: AnyCancellable?

    func toggleAlignmentPane() { showAlignmentPane = alignment.isAvailable && !showAlignmentPane }

    // MARK: - Camera pane

    /// The camera pane's orbit, flight and viewpoints.
    let camera: CameraControlSession

    // MARK: - Road surface review

    /// The road surface preview from Gerardus: corridor, evidence toggles,
    /// patch inspector. Needs no sensor and no recording.
    let road: RoadReviewSession
    /// The driving camera over the loaded road surface.
    let drive: RoadDriveSession
    @Published var showRoadPane: Bool = false { didSet { road.paneToggled(open: showRoadPane) } }

    // MARK: - City view

    /// The city site index and the switch between its sites.
    let city: CityViewSession
    /// The sites around the one playing, from their published scenes.
    let nearby = NearbySites()
    /// City mode's Lanes to review list: each placed site's proposals.
    let laneReview: LaneReviewSession
    private var nearbyTimer: Timer?
    private var nearbyRefreshing = false
    /// Closing the pane stops its orbit (putting the camera back) and its
    /// flight.
    @Published var showCameraPane: Bool = false { didSet { camera.isPaneOpen = showCameraPane } }

    // MARK: - Initialisation

    /// `alignment` replaces the session talking to a real Gerardus, for tests.
    /// `serverDefaults` is where velocity.report's server is kept; it is nil
    /// under XCTest, so a test never reads or writes the operator's own.
    init(
        autoConnectOnStartup: Bool? = nil, alignment injected: AlignmentSession? = nil,
        serverDefaults: UserDefaults? = AppState.defaultServerDefaults,
        runBrowserState: RunBrowserState? = nil
    ) {
        // The run browser's state, shared with the sheet; injected by tests
        // so its server can be mocked.
        self.runBrowserState = runBrowserState ?? RunBrowserState()
        // FPS is calculated per-frame using exponential moving average

        self.serverDefaults = serverDefaults
        VelocityReportServer.migrate(in: serverDefaults)
        let server = VelocityReportServer.saved(in: serverDefaults)
        connection = VelocityReportConnection(server: server)
        serverAddress = server.streamAddress

        alignment =
            injected ?? AlignmentSession(defaults: Self.isRunningUnderXCTest ? nil : .standard)
        streets = StreetPainterSession(alignment: alignment)
        camera = CameraControlSession(
            alignment: alignment, painter: streets,
            defaults: Self.isRunningUnderXCTest ? nil : .standard)
        city = CityViewSession(defaults: Self.isRunningUnderXCTest ? nil : .standard)
        laneReview = LaneReviewSession(alignment: alignment)
        road = RoadReviewSession(alignment: alignment)
        drive = RoadDriveSession(review: road)
        alignmentAvailability = alignment.$availability.sink { [weak self] availability in
            if case .available = availability { return }
            self?.showAlignmentPane = false
        }
        // Look for Gerardus while connected to velocity.report (its service
        // has answered, not merely a transport made, which every retry does):
        // at once, then every reprobeInterval until a server answers, so one
        // started later still brings up the pane. Never against a real server
        // under XCTest, so a developer's running Gerardus cannot change what a
        // test sees.
        if injected != nil || !Self.isRunningUnderXCTest {
            alignmentProbing = Publishers.CombineLatest($isConnected, $isStreamOpen).map {
                $0 && $1
            }.removeDuplicates().sink { [weak self] connected in
                if connected {
                    self?.alignment.startProbing()
                } else {
                    self?.alignment.stopProbing()
                }
            }
        }

        city.switcher = { [weak self] site in
            guard let self else { throw CancellationError() }
            return try await self.switchSite(to: site)
        }
        city.currentSiteID = { [weak self] in self?.siteContext.site?.id }
        city.leaver = { [weak self] in self?.leaveCitySite() }
        city.onIndex = { [weak self] index in
            self?.alignment.siteIndex = index
            self?.renderer?.citySites = index?.sites ?? []
            self?.laneReview.sitesChanged(index?.sites ?? [])
        }
        laneReview.opener = { [weak self] site in
            guard let self else { return nil }
            return await self.openLaneReview(site)
        }
        streets.onLanesChanged = { [weak self] cell in self?.laneReview.invalidate(cell: cell) }
        city.onCityMode = { [weak self] on in self?.cityModeChanged(on) }
        nearby.indexURL = { [weak self] in self?.city.indexURL }
        nearby.liveServer = { [weak self] id in
            CityLiveServers.server(for: id, in: self?.siteDefaults)
        }
        city.onTileset = { [weak self] tileset, url in
            self?.renderer?.cityTiles.setTileset(tileset, url: url)
            self?.renderer?.view?.needsDisplay = true
        }
        // The tiles come from whichever Gerardus server answers: read again
        // when it changes or bakes a new epoch. @Published emits before the
        // value is stored, so the emitted info is the one passed on.
        cityServerTiles = alignment.$serverInfo.receive(on: DispatchQueue.main).sink {
            [weak self] info in
            guard let self else { return }
            let address = self.alignment.serviceAddress
            Task { await self.city.useServer(info == nil ? nil : address, info: info) }
        }
        if !Self.isRunningUnderXCTest {
            Task {
                await city.loadIndex()
                await city.loadTileset()
            }
            // velocityreport:// links, from the app delegate. Links that
            // launched the app wait in the inbox until this point.
            VisualiserURLInbox.shared.setHandler { [weak self] url in
                Task { await self?.openLink(url) }
            }
        }

        camera.selectedObjectCentre = { [weak self] in
            guard let track = self?.selectedTrackData else { return nil }
            return SIMD3(track.x, track.y, track.z)
        }
        camera.onCameraMoved = { [weak self] in self?.reprojectLabels() }
        streets.onCameraMoved = { [weak self] in
            self?.reprojectLabels()
            self?.camera.cameraMoved()
        }

        // The indicator's and Settings' view of the connection, set only on a
        // change. @Published emits before the property is stored, so the four
        // values arrive as the new ones.
        connectionStatusSync = Publishers.CombineLatest4(
            $isConnected, $isConnecting, $isStreamOpen, $connectionError
        ).map { connected, connecting, open, error in
            ServerStatus.velocityReport(
                isConnected: connected, isConnecting: connecting, isStreamOpen: open, error: error)
        }.removeDuplicates().sink { [weak self] status in self?.connection.update(status: status) }

        let autoConnectOnStartup = autoConnectOnStartup ?? Self.shouldAutoConnectOnStartup

        guard autoConnectOnStartup else {
            logger.info("Skipping startup auto-connect while running tests")
            return
        }

        // Connect on launch to the saved server, and keep trying while it
        // does not answer: there is no Connect button to press.
        Task {
            try? await Task.sleep(nanoseconds: 500_000_000)  // 500ms delay
            await MainActor.run {
                logger.info("Connecting to \(self.serverAddress) on launch")
                self.startConnection()
            }
        }
    }

    /// The operator's preferences, except under XCTest.
    nonisolated static var defaultServerDefaults: UserDefaults? {
        isRunningUnderXCTest ? nil : .standard
    }

    deinit {
        // Cleanup if needed
    }

    // MARK: - Playback Derived State

    var hasValidTimelineRange: Bool { logEndTimestamp > logStartTimestamp }

    var hasFrameIndexProgress: Bool { totalFrames > 1 }

    var playbackControlsBusy: Bool { inFlightPlaybackCommand != nil }

    var displayPlaybackMode: PlaybackMode {
        if !isConnected && playbackMode == .unknown { return .unknown }
        return playbackMode
    }

    /// Badge text. The source names what is playing; `displayPlaybackMode`
    /// only knows whether it is seekable, which is why a preserved analysis
    /// grid used to be indistinguishable from an ordinary PCAP replay.
    var displayModeLabel: String {
        if !isConnected && playbackMode == .unknown { return PlaybackMode.unknown.modeLabel }
        // Settling outranks the source: an empty scene during warm-up is the
        // thing an operator needs explained, and it resolves on its own.
        // Silence outranks settling. A grid settles on arriving frames, so with
        // the sensor quiet the count cannot advance and reporting progress
        // promises something that will not happen: at the end of a replay with
        // no sensor, the badge sat on "SETTLING 00s" indefinitely.
        if sensorSilent && sourceMode == .live { return "IDLE" }

        // Two digits so the badge does not resize as the count passes 9. The
        // pill is anchored in a corner, and a label that changes width every
        // second draws the eye to the wrong thing.
        if isSettling { return String(format: "SETTLING %02.0fs", settlingElapsedSeconds) }
        switch sourceMode {
        // A live source with nothing arriving is the same wait as a connection
        // with no source, so it reads the same rather than inventing a word.
        case .live: return sensorSilent ? "IDLE" : "LIVE"
        case .pcap: return "REPLAY (PCAP)"
        case .pcapAnalysis: return "PCAP (ANALYSIS)"
        case .vrlog: return "REPLAY (VRLOG)"
        case .unspecified:
            // Connected, with nothing driving the pipeline: no replay loaded
            // and no packets arriving. "Connecting" describes the transport,
            // which is already up, so it says the wrong thing about the wait.
            return isConnected ? "IDLE" : displayPlaybackMode.modeLabel
        }
    }

    var displayReplayProgress: Double {
        if hasValidTimelineRange { return replayProgress }
        guard totalFrames > 1 else { return replayProgress }
        let denom = Double(totalFrames - 1)
        guard denom > 0 else { return replayProgress }
        return max(0, min(1, Double(currentFrameIndex) / denom))
    }

    var canInteractWithSeekSlider: Bool {
        isSeekable && (hasValidTimelineRange || hasFrameIndexProgress) && !playbackControlsBusy
    }

    var shouldShowReplayMetadataUnavailable: Bool {
        displayPlaybackMode == .replayNonSeekable && !hasValidTimelineRange
            && !hasFrameIndexProgress
    }

    // MARK: - Playback Helpers

    private var playbackRPCClient: PlaybackRPCClient? {
        playbackCommandClientOverride ?? grpcClient
    }

    func setPlaybackMode(_ mode: PlaybackMode) {
        playbackMode = mode
        switch mode {
        case .unknown, .live, .replayNonSeekable: isSeekable = false
        case .replaySeekable: isSeekable = true
        }
    }

    /// Playback capability for a reported source. The source decides live vs
    /// replay; `seekable` alone decides whether the replay can be scrubbed.
    private func playbackMode(for source: SourceMode, seekable: Bool) -> PlaybackMode {
        switch source {
        case .live: return .live
        case .pcap, .pcapAnalysis, .vrlog: return seekable ? .replaySeekable : .replayNonSeekable
        case .unspecified: return seekable ? .replaySeekable : .replayNonSeekable
        }
    }

    private func bumpPlaybackGeneration() {
        releaseHeldFrame()
        playbackStateGeneration &+= 1
    }

    fileprivate func resetPlaybackState(mode: PlaybackMode) {
        bumpPlaybackGeneration()
        runComparison.resetBaseline()
        setPlaybackMode(mode)
        hasPlaybackMetadata = false
        isPaused = false
        replayFinished = false
        replayProgress = 0
        isSeekingInProgress = false
        currentPacketKeys = []
        currentTimestamp = 0
        currentFrameID = 0
        logStartTimestamp = 0
        logEndTimestamp = 0
        currentFrameIndex = 0
        totalFrames = 0
        inFlightPlaybackCommand = nil
        commandStartedAt = nil
        pendingSeekTargetTimestamp = nil
        pendingSeekTargetFrameIndex = nil
        queuedSeekProgress = nil
    }

    private func beginPlaybackCommand(_ kind: PlaybackCommandKind) -> Bool {
        guard inFlightPlaybackCommand == nil else { return false }
        inFlightPlaybackCommand = kind
        commandStartedAt = Date()
        return true
    }

    private func finishPlaybackCommand(_ kind: PlaybackCommandKind) {
        if inFlightPlaybackCommand == kind {
            inFlightPlaybackCommand = nil
            commandStartedAt = nil
            if kind != .seek {
                pendingSeekTargetTimestamp = nil
                pendingSeekTargetFrameIndex = nil
            }
        }
        if kind != .seek { isSeekingInProgress = false }
        if let nextSeek = queuedSeekProgress, inFlightPlaybackCommand == nil {
            queuedSeekProgress = nil
            seek(to: nextSeek)
        }
    }

    private func applyPlaybackAck(_ ack: VisualiserPlaybackStatus) {
        isPaused = ack.paused
        playbackRate = ack.rate
        if ack.currentTimestampNs > 0 { currentTimestamp = ack.currentTimestampNs }
        if ack.currentFrameID > 0 { currentFrameID = ack.currentFrameID }
    }

    private func guardPlaybackCommand(
        kind: PlaybackCommandKind, requiresSeekable: Bool = false
    ) -> PlaybackRPCClient? {
        guard isConnected else {
            logger.warning("Ignoring playback command \(String(describing: kind)) — not connected")
            return nil
        }
        guard displayPlaybackMode != .unknown else {
            logger.warning("Ignoring playback command \(String(describing: kind)) — mode unknown")
            return nil
        }
        if requiresSeekable && displayPlaybackMode != .replaySeekable {
            logger.warning(
                "Ignoring playback command \(String(describing: kind)) — replay is not seekable")
            return nil
        }
        guard let client = playbackRPCClient else {
            logger.error(
                "Ignoring playback command \(String(describing: kind)) — gRPC client missing")
            return nil
        }
        return client
    }

    func setPlaybackModeForTesting(_ mode: PlaybackMode) { setPlaybackMode(mode) }

    func canRunPlaybackCommandForTesting(
        _ kind: PlaybackCommandKind, requiresSeekable: Bool = false
    ) -> Bool { guardPlaybackCommand(kind: kind, requiresSeekable: requiresSeekable) != nil }

    // MARK: - Connection

    /// Connects to the saved server and keeps the connection up: a failed
    /// attempt or a dropped stream is retried with backoff until it opens or
    /// `disconnect()` is called. What launch does.
    func startConnection() {
        logger.info("startConnection() — \(self.serverAddress)")
        wantsConnection = true
        failuresSinceConnected = 0
        cancelRetry()
        connect()
    }

    /// Drops whatever connection there is and connects again at once, with
    /// the backoff started afresh: the Reconnect menu item, and a server
    /// changed in Settings.
    func reconnect() {
        logger.info("reconnect() — \(self.serverAddress)")
        wantsConnection = true
        failuresSinceConnected = 0
        cancelRetry()
        tearDownConnection()
        connect()
    }

    /// Points the app at another velocity.report server: saves it, and
    /// reconnects once. The same server again changes nothing and is not a
    /// reconnect; returns whether it changed.
    @discardableResult func useVelocityReportServer(_ server: VelocityReportServer) -> Bool {
        guard server != connection.server else { return false }
        logger.info("velocity.report server is now \(server.urlDescription)")
        server.save(to: serverDefaults)
        connection.update(server: server, lastError: .some(nil))
        serverAddress = server.streamAddress
        reconnect()
        return true
    }

    /// One attempt. Without `startConnection()` or `reconnect()` before it,
    /// a failure is not retried.
    func connect() {
        // Guard: do not start a second connection if one is already
        // in progress or established.
        guard !isConnecting && !isConnected else {
            logger.info("connect() skipped — already connecting or connected")
            return
        }
        vlog("[AppState] 🔌 CONNECTING to \(serverAddress)...")
        logger.info("connect() starting, serverAddress: \(self.serverAddress)")
        connectionAttempts += 1
        isConnecting = true
        isStreamOpen = false
        connectionError = nil
        bumpPlaybackGeneration()
        setPlaybackMode(.unknown)

        let client = makeVisualiserClient(serverAddress)
        client.includeDebug = showDebug  // M6: Request debug data when enabled
        grpcClient = client
        clientDelegate = ClientDelegateAdapter(appState: self, generation: playbackStateGeneration)
        client.delegate = clientDelegate
        logger.debug("Created VisualiserClient and delegate")

        Task {
            do {
                logger.debug("Calling grpcClient.connect()...")
                try await client.connect()
                vlog("[AppState] ✅ CONNECTION SUCCEEDED to \(client.address)")
                logger.info("grpcClient.connect() succeeded!")
                await MainActor.run {
                    guard self.grpcClient === client else { return }
                    self.isConnecting = false
                }
                // The transport exists whether or not anything listens; an
                // answer from the service is what makes it connected. A
                // failure here is left to the stream, which fails too.
                if (try? await client.getCapabilities(timeout: ServerConnectionTest.timeout)) != nil
                {
                    await MainActor.run { self.streamDidOpen(client: client) }
                }
            } catch {
                vlog("[AppState] ❌ CONNECTION FAILED: \(error.localizedDescription)")
                logger.error("Connection error: \(error.localizedDescription)")
                await MainActor.run {
                    // A teardown or a newer attempt has replaced this one.
                    guard self.grpcClient === client else { return }
                    self.connectionError = "Failed: cannot connect to \(client.address)"
                    self.connection.update(lastError: .some(error.localizedDescription))
                    self.isConnected = false
                    self.isConnecting = false
                    self.grpcClient = nil
                    self.clientDelegate = nil
                    self.scheduleRetry()
                }
            }
        }
    }

    /// Disconnects and stops retrying. Nothing in the window calls it any
    /// more; it is kept for callers that need the stream gone.
    func disconnect() {
        wantsConnection = false
        cancelRetry()
        tearDownConnection()
    }

    /// Closes the client and clears what it streamed, leaving the
    /// lifecycle's intent alone.
    private func tearDownConnection() {
        vlog("[AppState] 🔌 DISCONNECTING...")
        logger.info("tearDownConnection() called")
        // Detach first: the client's own disconnect callback would otherwise
        // land after a reconnect has begun and mark the new attempt down.
        grpcClient?.delegate = nil
        grpcClient?.disconnect()
        grpcClient = nil
        clientDelegate = nil
        isConnected = false
        isConnecting = false
        isStreamOpen = false
        currentFrame = nil
        resetPlaybackState(mode: .unknown)
        frameCount = 0
        trackHistory = [:]
        trackMaxSpeed = [:]
        trackMaxHits = [:]
        allSeenTracks = [:]
        inViewTrackIDs = []
        logger.debug("Disconnected")
    }

    /// The server accepted the stream: the connection is up, and the next
    /// failure starts the backoff from its first step.
    func streamDidOpen(client: VisualiserClient?) {
        guard client == nil || client === grpcClient else { return }
        failuresSinceConnected = 0
        cancelRetry()
        if !isStreamOpen { isStreamOpen = true }
        connection.update(lastError: .some(nil))
    }

    /// The client's stream ended with an error, or a live stream ended at
    /// all. Retried while the lifecycle wants a connection.
    func connectionDropped(client: VisualiserClient?, reason: String?) {
        guard client == nil || client === grpcClient else { return }
        isStreamOpen = false
        if let reason { connection.update(lastError: .some(reason)) }
        scheduleRetry()
    }

    /// A replay's stream ran to its end: not a failure, and not retried.
    func streamEnded(client: VisualiserClient?) {
        guard client == nil || client === grpcClient else { return }
        isStreamOpen = false
    }

    private func scheduleRetry() {
        guard wantsConnection else { return }
        retryTask?.cancel()
        failuresSinceConnected += 1
        let delay = reconnectBackoff.delay(afterFailures: failuresSinceConnected)
        logger.info(
            "Retrying \(self.serverAddress) in \(delay) (failure \(self.failuresSinceConnected))")
        connection.update(retryIn: .some(delay))
        let sleep = reconnectSleep
        retryTask = Task { [weak self] in
            do { try await sleep(delay) } catch { return }
            guard let self, !Task.isCancelled, self.wantsConnection else { return }
            self.retryTask = nil
            self.connection.update(retryIn: .some(nil))
            self.tearDownConnection()
            self.connect()
        }
    }

    private func cancelRetry() {
        retryTask?.cancel()
        retryTask = nil
        connection.update(retryIn: .some(nil))
    }

    /// Whether live sensor input is driving the pipeline.
    ///
    /// Drives the toolbar's Live toggle. A recording keeps the pipeline once it
    /// is loaded — including after it plays to its end — so this stays false
    /// until someone turns the toggle back on.
    var isLiveSource: Bool {
        switch sourceMode {
        case .live: return true
        case .pcap, .pcapAnalysis, .vrlog: return false
        case .unspecified: return false  // no frame yet; not live until the server says so
        }
    }

    /// Return the pipeline to live sensor input, ending any loaded recording.
    ///
    /// The server resets the grid and restarts the listener; the cleared grid
    /// arrives as an empty background frame, so there is nothing to clear here
    /// beyond the transient overlays belonging to the replay.
    func returnToLive() {
        // The synchronous guard is separate from the published flag on purpose.
        // A Picker calls this from inside a view update, and publishing there
        // while the same view reads the value through .disabled() is an
        // AttributeGraph cycle. The guard still has to bite immediately, or a
        // double-click sends two requests, so re-entrancy is tracked in plain
        // state and only the observable flag is deferred.
        guard !returnToLiveInFlight else { return }
        returnToLiveInFlight = true
        logger.info("returnToLive() — leaving \(self.sourceMode.rawValue) for live input")

        Task { @MainActor in
            isReturningToLive = true
            defer {
                isReturningToLive = false
                returnToLiveInFlight = false
            }
            do {
                try await runTrackLabelClient.returnToLive()
                clearAll()
                resetPlaybackState(mode: .live)
                sourceMode = .live
                currentRunID = nil
                runBrowserState.selectedRunID = nil
                alignment.captureChanged()

                // Restart the stream, for the same reason loading a replay
                // does: the source changed underneath a stream that is still
                // carrying the old one. A replay that wedged its client leaves
                // that stream blocked on a send it will never finish, so
                // without this the view stays on the replay's last frame and
                // no live data ever arrives.
                restartGRPCStream()
            } catch {
                logger.error("Failed to return to live: \(error.localizedDescription)")
                connectionError = "Could not return to live: \(error.localizedDescription)"
            }
        }
    }

    /// Clear all transient visualisation data while preserving the background grid and connection.
    func clearAll() {
        logger.info("clearAll() called — clearing transient data")
        currentFrame = nil
        currentPacketKeys = []
        selectedTrackID = nil
        trackLabels = []
        pointCount = 0
        clusterCount = 0
        trackCount = 0
        cacheStatus = ""
        trackHistory = [:]
        trackMaxSpeed = [:]
        trackMaxHits = [:]
        allSeenTracks = [:]
        inViewTrackIDs = []
        renderer?.clearTransientData()
    }

    // MARK: - Playback Control

    /// Reset playback state for a new VRLOG replay.
    /// Call before loading a new VRLOG to clear stale state from a previous
    /// replay (finished flag, pause state, progress, timestamps, history).
    /// Note: the gRPC stream restart is handled by the caller AFTER the HTTP
    /// POST so the server already has the VRLOG loaded when frames start.
    func prepareForNewReplay() {
        logger.info(
            "prepareForNewReplay() — resetting playback state (was: mode=\(self.displayPlaybackMode.rawValue) paused=\(self.isPaused) finished=\(self.replayFinished) frame=\(self.currentFrameIndex)/\(self.totalFrames))"
        )
        resetPlaybackState(mode: .unknown)
        frameCount = 0
        trackHistory = [:]
        trackMaxSpeed = [:]
        trackMaxHits = [:]
        allSeenTracks = [:]
        inViewTrackIDs = []
        userLabels = [:]
        userQualityFlags = [:]
        selectTrack(nil)
        reviewContextMessage = nil
        alignment.captureChanged()
    }

    /// Restart the gRPC frame stream.  Call after loading a new VRLOG on
    /// the server so the client reconnects and picks up the new replay.
    func restartGRPCStream() {
        logger.debug(
            "restartGRPCStream() called — generation will bump from \(self.playbackStateGeneration)"
        )
        bumpPlaybackGeneration()
        if grpcClient != nil {
            clientDelegate = ClientDelegateAdapter(
                appState: self, generation: playbackStateGeneration)
            grpcClient?.delegate = clientDelegate
        }
        grpcClient?.restartStream()
    }

    /// Await the pause acknowledgement before a case seek. SwiftUI can
    /// coalesce a fast busy→idle transition, so view observation is not a
    /// reliable command-completion mechanism.
    func pauseForFollowingReview() async -> Bool {
        guard !playbackControlsBusy,
            let client = guardPlaybackCommand(kind: .togglePlayPause, requiresSeekable: true)
        else { return false }
        if isPaused { return true }
        guard beginPlaybackCommand(.togglePlayPause) else { return false }
        let generation = playbackStateGeneration
        defer {
            if generation == playbackStateGeneration { finishPlaybackCommand(.togglePlayPause) }
        }
        do {
            let ack = try await client.pause()
            guard generation == playbackStateGeneration else { return false }
            applyPlaybackAck(ack)
            return ack.paused
        } catch {
            logger.error("Could not pause for following review: \(error.localizedDescription)")
            return false
        }
    }

    func togglePlayPause() {
        logger.debug(
            "togglePlayPause() called — mode=\(self.displayPlaybackMode.rawValue) paused=\(self.isPaused) finished=\(self.replayFinished) busy=\(self.playbackControlsBusy) frame=\(self.currentFrameIndex)/\(self.totalFrames)"
        )
        guard displayPlaybackMode != .live else {
            logger.debug("togglePlayPause() ignored — live mode")
            return
        }
        guard !playbackControlsBusy else {
            logger.debug(
                "togglePlayPause() ignored — playback controls busy (inFlight=\(String(describing: self.inFlightPlaybackCommand)))"
            )
            return
        }

        // When replay has finished, restart from the beginning.
        // The server pauses at EOF (keeps the stream alive), so Seek+Play
        // RPCs work on the existing connection.  Fall back to stream
        // restart if the RPCs fail for any reason.
        if replayFinished {
            logger.info("Replay finished — restarting from beginning")
            isPaused = false
            replayFinished = false
            replayProgress = 0
            currentTimestamp = logStartTimestamp
            currentFrameIndex = 0

            Task { @MainActor [weak self] in
                guard let self else { return }
                if let client = self.playbackRPCClient {
                    do {
                        logger.debug("Restart: trying seek(to: \(self.logStartTimestamp)) + play()")
                        let seekAck = try await client.seek(to: self.logStartTimestamp)
                        self.applyPlaybackAck(seekAck)
                        let playAck = try await client.play()
                        self.applyPlaybackAck(playAck)
                        logger.debug("Restart: seek+play succeeded")
                    } catch {
                        logger.warning(
                            "Restart RPCs failed: \(error.localizedDescription) — falling back to stream restart"
                        )
                        self.restartGRPCStream()
                    }
                } else {
                    logger.debug(
                        "togglePlayPause() restart path — no playbackRPCClient, restarting stream")
                    self.restartGRPCStream()
                }
            }
            return
        }

        guard let client = guardPlaybackCommand(kind: .togglePlayPause) else {
            logger.debug("togglePlayPause() — guardPlaybackCommand returned nil")
            return
        }
        guard beginPlaybackCommand(.togglePlayPause) else {
            logger.debug(
                "togglePlayPause() — beginPlaybackCommand returned false (command already in flight)"
            )
            return
        }

        let previousPaused = isPaused
        let newPaused = !isPaused
        isPaused = newPaused  // Optimistic
        logger.info("Toggle play/pause: newPaused=\(newPaused)")

        Task { @MainActor [weak self] in
            guard let self else { return }
            defer { self.finishPlaybackCommand(.togglePlayPause) }
            do {
                let ack: VisualiserPlaybackStatus
                if newPaused {
                    ack = try await client.pause()
                } else {
                    ack = try await client.play()
                }
                self.applyPlaybackAck(ack)
            } catch {
                self.isPaused = previousPaused
                logger.error("Failed to toggle playback: \(error.localizedDescription)")
            }
        }
    }

    func stepForward() { stepForward(by: 1) }

    func stepForward(by frameCount: UInt64) {
        logger.debug(
            "stepForward(by: \(frameCount)) called — mode=\(self.displayPlaybackMode.rawValue) frame=\(self.currentFrameIndex)/\(self.totalFrames) busy=\(self.playbackControlsBusy)"
        )
        guard frameCount > 0 else {
            logger.debug("stepForward() ignored — requested frameCount was 0")
            return
        }
        guard displayPlaybackMode == .replaySeekable else {
            logger.debug(
                "stepForward() ignored — not seekable (mode=\(self.displayPlaybackMode.rawValue))")
            return
        }
        guard totalFrames > 0 else {
            logger.debug("stepForward() ignored — totalFrames is 0")
            return
        }
        let lastFrameIndex = totalFrames - 1
        guard currentFrameIndex < lastFrameIndex else {
            logger.debug(
                "stepForward() ignored — at end (frame \(self.currentFrameIndex + 1) >= total \(self.totalFrames))"
            )
            return
        }
        guard !playbackControlsBusy else {
            logger.debug("stepForward() ignored — busy")
            return
        }
        let actualFrameCount = min(frameCount, lastFrameIndex - currentFrameIndex)
        let targetFrame = currentFrameIndex + actualFrameCount
        runStepCommand(kind: .stepForward, targetFrame: targetFrame)
    }

    func stepBackward() { stepBackward(by: 1) }

    func stepBackward(by frameCount: UInt64) {
        logger.debug(
            "stepBackward(by: \(frameCount)) called — mode=\(self.displayPlaybackMode.rawValue) frame=\(self.currentFrameIndex) busy=\(self.playbackControlsBusy)"
        )
        guard frameCount > 0 else {
            logger.debug("stepBackward() ignored — requested frameCount was 0")
            return
        }
        guard displayPlaybackMode == .replaySeekable, currentFrameIndex > 0 else {
            logger.debug("stepBackward() ignored — not seekable or already at frame 0")
            return
        }
        guard !playbackControlsBusy else {
            logger.debug("stepBackward() ignored — busy")
            return
        }
        let actualFrameCount = min(frameCount, currentFrameIndex)
        let targetFrame = currentFrameIndex - actualFrameCount
        runStepCommand(kind: .stepBackward, targetFrame: targetFrame)
    }

    private func runStepCommand(kind: PlaybackCommandKind, targetFrame: UInt64) {
        logger.debug("runStepCommand(\(String(describing: kind)), targetFrame=\(targetFrame))")
        guard let client = guardPlaybackCommand(kind: kind, requiresSeekable: true) else {
            logger.debug("runStepCommand() — guardPlaybackCommand returned nil")
            return
        }
        guard beginPlaybackCommand(kind) else {
            logger.debug("runStepCommand() — beginPlaybackCommand returned false")
            return
        }

        let wasFinished = replayFinished
        let previousPaused = isPaused
        isSeekingInProgress = true
        pendingSeekTargetFrameIndex = targetFrame
        let generation = playbackStateGeneration

        Task { @MainActor [weak self] in
            guard let self else { return }
            defer { self.finishPlaybackCommand(kind) }
            do {
                // Auto-pause so the next frame doesn't immediately overwrite the seek.
                if !self.isPaused {
                    self.isPaused = true
                    let pauseAck = try await client.pause()
                    self.applyPlaybackAck(pauseAck)
                }
                let seekAck = try await client.seek(toFrame: targetFrame)
                self.applyPlaybackAck(seekAck)
                // A paused seek may deliver its only frame before the RPC replies.
                if kind == .seek, self.playbackStateGeneration == generation,
                    self.currentFrameIndex == targetFrame
                {
                    self.clearFrameSeek()
                }
                if wasFinished {
                    // The server pauses at EOF and stays alive, so a seek is
                    // enough — the streaming loop already picked up the seek
                    // and delivered the stepped frame through the existing
                    // stream.  No stream restart needed.
                    self.replayFinished = false
                }
            } catch {
                if kind == .seek, self.playbackStateGeneration == generation {
                    self.clearFrameSeek()
                }
                self.isPaused = previousPaused
                logger.error("Failed step command: \(error.localizedDescription)")
            }
        }
    }

    private func clearFrameSeek() {
        isSeekingInProgress = false
        pendingSeekTargetTimestamp = nil
        pendingSeekTargetFrameIndex = nil
        seekWaitFrameCount = 0
    }

    // Available playback rates: 0.5x, 1x, 2x, 4x, 8x, 16x, 32x, 64x
    private static let availableRates: [Float] = [0.5, 1.0, 2.0, 4.0, 8.0, 16.0, 32.0, 64.0]

    func increaseRate() {
        guard displayPlaybackMode != .live else { return }
        let currentIndex = Self.availableRates.firstIndex { $0 >= playbackRate } ?? 0
        let newIndex = min(currentIndex + 1, Self.availableRates.count - 1)
        runRateChange(to: Self.availableRates[newIndex], logPrefix: "Increasing")
    }

    func decreaseRate() {
        guard displayPlaybackMode != .live else { return }
        let currentIndex =
            Self.availableRates.lastIndex { $0 <= playbackRate } ?? (Self.availableRates.count - 1)
        let newIndex = max(currentIndex - 1, 0)
        runRateChange(to: Self.availableRates[newIndex], logPrefix: "Decreasing")
    }

    func resetRate() {
        guard displayPlaybackMode != .live else { return }
        runRateChange(to: 1.0, logPrefix: "Resetting")
    }

    /// Cycles the clock display mode: elapsed → remaining → frames → elapsed.
    func cycleTimeDisplayMode() {
        timeDisplayMode = timeDisplayMode.next
        logger.debug("Time display mode: \(self.timeDisplayMode.rawValue)")
    }

    private func runRateChange(to newRate: Float, logPrefix: String) {
        guard !playbackControlsBusy else { return }
        guard let client = guardPlaybackCommand(kind: .setRate) else { return }
        guard beginPlaybackCommand(.setRate) else { return }

        let previousRate = playbackRate
        logger.info("\(logPrefix) rate from \(self.playbackRate) to \(newRate)")
        playbackRate = newRate  // Optimistic

        Task { @MainActor [weak self] in
            guard let self else { return }
            defer { self.finishPlaybackCommand(.setRate) }
            do {
                let ack = try await client.setRate(newRate)
                self.applyPlaybackAck(ack)
            } catch {
                self.playbackRate = previousRate
                logger.error("Failed to change rate: \(error.localizedDescription)")
            }
        }
    }

    /// Seek to an exact nanosecond timestamp.
    ///
    /// Computes progress for the UI and passes the raw timestamp through
    /// to the gRPC seek RPC — avoiding the lossy nanos→progress→nanos
    /// round-trip that `seek(to: progress)` would perform.
    func seekToTimestamp(_ timestampNanos: Int64, onSeekAccepted: ((UInt64) -> Void)? = nil) {
        guard hasValidTimelineRange, logEndTimestamp > logStartTimestamp else { return }
        let clamped = max(logStartTimestamp, min(logEndTimestamp, timestampNanos))
        let progress =
            Double(clamped - logStartTimestamp) / Double(logEndTimestamp - logStartTimestamp)
        logger.info(
            "seekToTimestamp(\(timestampNanos)) — clamped=\(clamped) progress=\(String(format: "%.4f", progress)) logRange=[\(self.logStartTimestamp)…\(self.logEndTimestamp)]"
        )
        seek(to: progress, rawTimestamp: clamped, onSeekAccepted: onSeekAccepted)
    }

    func seek(
        to progress: Double, rawTimestamp: Int64? = nil, onSeekAccepted: ((UInt64) -> Void)? = nil
    ) {
        logger.debug(
            "seek(to: \(progress)) called — mode=\(self.displayPlaybackMode.rawValue) seekable=\(self.isSeekable) hasValidRange=\(self.hasValidTimelineRange) hasFrameProgress=\(self.hasFrameIndexProgress) busy=\(self.playbackControlsBusy) inFlight=\(String(describing: self.inFlightPlaybackCommand))"
        )
        guard displayPlaybackMode == .replaySeekable else {
            logger.debug("seek() ignored — not seekable")
            return
        }
        guard hasValidTimelineRange || hasFrameIndexProgress else {
            logger.debug(
                "seek() ignored — no valid timeline range or frame progress (start=\(self.logStartTimestamp) end=\(self.logEndTimestamp) totalFrames=\(self.totalFrames))"
            )
            return
        }

        let clampedProgress = max(0, min(1, progress))
        // Prefer frame-index seek when available — matches the frame-index
        // progress computation and avoids lossy timestamp interpolation.
        // Explicit rawTimestamp (e.g. seekToTimestamp) always uses timestamp.
        let useTimestampSeek: Bool
        if rawTimestamp != nil {
            useTimestampSeek = true
        } else if hasFrameIndexProgress {
            useTimestampSeek = false
        } else {
            useTimestampSeek = hasValidTimelineRange
        }
        let targetTimestamp: Int64 =
            rawTimestamp
            ?? (useTimestampSeek
                ? logStartTimestamp
                    + Int64(Double(logEndTimestamp - logStartTimestamp) * clampedProgress)
                : currentTimestamp)
        let targetFrame: UInt64 =
            !useTimestampSeek && totalFrames > 1
            ? UInt64(Double(totalFrames - 1) * clampedProgress) : 0

        if inFlightPlaybackCommand == .seek {
            queuedSeekProgress = clampedProgress
            replayProgress = clampedProgress
            if useTimestampSeek { currentTimestamp = targetTimestamp }
            pendingSeekTargetTimestamp = useTimestampSeek ? targetTimestamp : nil
            pendingSeekTargetFrameIndex = !useTimestampSeek ? targetFrame : nil
            return
        }
        guard !playbackControlsBusy else { return }
        guard let client = guardPlaybackCommand(kind: .seek, requiresSeekable: true) else { return }
        guard beginPlaybackCommand(.seek) else { return }
        let previousProgress = replayProgress
        let previousTimestamp = currentTimestamp
        let previousPaused = isPaused
        let wasFinished = replayFinished

        replayProgress = clampedProgress  // Optimistic
        if useTimestampSeek { currentTimestamp = targetTimestamp }
        isSeekingInProgress = true
        pendingSeekTargetTimestamp = useTimestampSeek ? targetTimestamp : nil
        pendingSeekTargetFrameIndex = !useTimestampSeek ? targetFrame : nil
        logger.info(
            "Seeking to progress \(clampedProgress) (timestamp \(targetTimestamp), frame \(targetFrame), useTimestamp=\(useTimestampSeek)), wasFinished=\(wasFinished)"
        )

        Task { @MainActor [weak self] in
            guard let self else { return }
            defer { self.finishPlaybackCommand(.seek) }
            do {
                let seekAck: VisualiserPlaybackStatus
                if useTimestampSeek {
                    seekAck = try await client.seek(to: targetTimestamp)
                } else {
                    seekAck = try await client.seek(toFrame: targetFrame)
                }
                self.applyPlaybackAck(seekAck)
                onSeekAccepted?(seekAck.currentFrameID)

                if wasFinished {
                    // The server pauses at EOF and stays alive, so a seek +
                    // play is enough — the existing stream resumes from the
                    // new position.  No stream restart needed.
                    logger.info("Replay was finished — sending play after seek")
                    self.replayFinished = false
                    self.isPaused = false
                    let playAck = try await client.play()
                    self.applyPlaybackAck(playAck)
                }
            } catch {
                self.replayProgress = previousProgress
                self.currentTimestamp = previousTimestamp
                self.isPaused = previousPaused
                self.isSeekingInProgress = false
                self.pendingSeekTargetTimestamp = nil
                self.pendingSeekTargetFrameIndex = nil
                logger.error("Failed to seek: \(error.localizedDescription)")
            }
            // On success, isSeekingInProgress stays true until the first
            // post-seek frame arrives in applyFrameStateUpdate.  This prevents
            // stale buffered frames from flickering the seek bar back to the
            // pre-seek position.
            self.seekWaitFrameCount = 0
        }
    }

    /// Called when slider editing state changes
    func setSliderEditing(_ editing: Bool) {
        logger.debug(
            "setSliderEditing(\(editing)) — busy=\(self.playbackControlsBusy) inFlight=\(String(describing: self.inFlightPlaybackCommand))"
        )
        if playbackControlsBusy && inFlightPlaybackCommand == .seek { return }
        isSeekingInProgress = editing
    }

    // MARK: - Track Navigation

    /// Select the next track in the track list order. Wraps to the first track at the end.
    func selectNextTrack() {
        let ids = trackListOrder
        guard !ids.isEmpty else { return }
        if let current = selectedTrackID, let idx = ids.firstIndex(of: current) {
            let next = ids[(idx + 1) % ids.count]
            selectTrackQuietly(next)
        } else {
            selectTrackQuietly(ids[0])
        }
    }

    /// Select the previous track in the track list order. Wraps to the last track at the start.
    func selectPreviousTrack() {
        let ids = trackListOrder
        guard !ids.isEmpty else { return }
        if let current = selectedTrackID, let idx = ids.firstIndex(of: current) {
            let prev = ids[(idx - 1 + ids.count) % ids.count]
            selectTrackQuietly(prev)
        } else {
            selectTrackQuietly(ids.last!)
        }
    }

    /// Select a track without popping open the side panel if it isn't already visible.
    private func selectTrackQuietly(_ trackID: String) {
        selectedTrackID = trackID
        selectedTrackData = allSeenTracks[trackID]
        renderer?.selectedTrackID = trackID
        reprojectLabels()
    }

    // MARK: - Labelling

    func selectTrack(_ trackID: String?, showInspector: Bool = true) {
        selectedTrackID = trackID
        selectedTrackData = trackID.flatMap { allSeenTracks[$0] }
        renderer?.selectedTrackID = trackID
        if trackID != nil && showInspector {
            showLabelPanel = true
            showSidePanel = true
        }
        // Reproject labels so the overlay highlights the newly selected track
        reprojectLabels()
        // An orbit preview round the selected object moves with it.
        if camera.settings.orbit.centre == .selectedObject { camera.refreshPreview() }
    }

    func assignLabel(_ label: String) {
        guard let trackID = selectedTrackID else { return }
        logger.info("Assigning label '\(label)' to track \(trackID)")
        userLabels[trackID] = label  // Immediate local feedback

        Task {
            do {
                // Use run-track label API when in run replay mode
                if let runID = currentRunID {
                    _ = try await runTrackLabelClient.updateLabel(
                        runID: runID, trackID: trackID, userLabel: label)
                    runBrowserState.applySuccessfulLabelUpdate(
                        runID: runID, trackID: trackID, userLabel: label)
                    logger.info(
                        "Run-track label '\(label)' saved for track \(trackID) in run \(runID)")
                } else {
                    logger.warning(
                        "Skipping backend save for live label '\(label)' on track \(trackID); replay-owned free-form annotations now require clip_id"
                    )
                }
            } catch { logger.error("Failed to save label: \(error.localizedDescription)") }
        }
    }

    /// Assign a label to all tracks that pass the current filters.
    func assignLabelToAllVisible(_ label: String) {
        let tracks = filteredTracks
        guard !tracks.isEmpty else { return }
        logger.info("Assigning label '\(label)' to \(tracks.count) visible tracks")
        for track in tracks { userLabels[track.trackID] = label }  // Immediate local feedback

        Task {
            var succeeded = 0
            var failed = 0
            for track in tracks {
                do {
                    if let runID = currentRunID {
                        _ = try await runTrackLabelClient.updateLabel(
                            runID: runID, trackID: track.trackID, userLabel: label)
                        runBrowserState.applySuccessfulLabelUpdate(
                            runID: runID, trackID: track.trackID, userLabel: label)
                    } else {
                        failed += 1
                        logger.warning(
                            "Skipping backend save for live bulk label '\(label)' on track \(track.trackID); replay-owned free-form annotations now require clip_id"
                        )
                        continue
                    }
                    succeeded += 1
                } catch {
                    failed += 1
                    logger.error(
                        "Failed to label track \(track.trackID): \(error.localizedDescription)")
                }
            }
            logger.info(
                "Bulk label complete: \(succeeded) succeeded, \(failed) failed out of \(tracks.count)"
            )
        }
    }

    /// Assign quality rating to the selected track.
    func assignQuality(_ quality: String) {
        guard let trackID = selectedTrackID, let runID = currentRunID else { return }
        logger.info("Assigning quality '\(quality)' to track \(trackID)")
        userQualityFlags[trackID] = quality  // Immediate local feedback

        Task {
            do {
                _ = try await runTrackLabelClient.updateLabel(
                    runID: runID, trackID: trackID, qualityLabel: quality)
                runBrowserState.applySuccessfulLabelUpdate(
                    runID: runID, trackID: trackID, qualityLabel: quality)
                logger.info("Quality '\(quality)' saved for track \(trackID)")
            } catch { logger.error("Failed to save quality: \(error.localizedDescription)") }
        }
    }

    /// Mark track as split.
    /// Note: split/merge flags require additional API support in the backend.
    func markAsSplit(_ isSplit: Bool) {
        guard let trackID = selectedTrackID, let _ = currentRunID else { return }
        logger.info("Marking track \(trackID) as split=\(isSplit) (requires backend support)")
        // TODO: Add split flag support to backend API when needed
    }

    /// Mark track as merge.
    /// Note: split/merge flags require additional API support in the backend.
    func markAsMerge(_ isMerge: Bool) {
        guard let trackID = selectedTrackID, let _ = currentRunID else { return }
        logger.info("Marking track \(trackID) as merge=\(isMerge) (requires backend support)")
        // TODO: Add merge flag support to backend API when needed
    }

    /// Send overlay mode preferences to the server via gRPC.
    func sendOverlayPreferences() {
        Task {
            do {
                try await grpcClient?.setOverlayModes(
                    showPoints: showPoints, showClusters: showClusters, showTracks: showBoxes,
                    showTrails: showTrails, showVelocity: showVelocity, showGating: showGating,
                    showAssociation: showAssociation, showResiduals: showResiduals)
            } catch {
                logger.error("Failed to send overlay preferences: \(error.localizedDescription)")
            }
        }
    }

    /// Toggle debug mode — also toggles includeDebug on the stream.
    func toggleDebug() {
        showDebug.toggle()

        // When debug is enabled, also enable sub-toggles as defaults
        if showDebug {
            showGating = true
            showAssociation = true
            showResiduals = true
        }

        // Update client stream to include/exclude debug data
        grpcClient?.includeDebug = showDebug
        sendOverlayPreferences()
    }

    // MARK: - Frame Handling

    // The server can load a VRLOG without going through our run browser, even
    // on an open stream. Keep the last known identifiers across reconnects.
    // A seek, epoch change or omitted field alone doesn't identify a new file.
    private var siteRecording: PlaybackInfo?
    var reviewRecordingHeader: String? { siteRecording?.recordingHeaderSHA256 }
    private var heldFrame: FrameBundle?
    @Published private(set) var holdingRecording = false

    var hasUnfinishedReview: Bool {
        streets.edit.isDirty || !streets.drawing.isEmpty || streets.isSaving
            || streets.hasPendingSave || streets.isSendingSnapshot || identityReview.draft != nil
            || (followingReview.isManaged
                && (followingReview.auditUnsaved || followingReview.pendingSave != nil
                    || followingReview.managedDraft != nil || followingReview.savingRecord))
    }

    private func releaseHeldFrame() {
        heldFrame = nil
        if holdingRecording { holdingRecording = false }
    }

    /// A paused server may never send another frame after the reviewer saves.
    func showHeldRecording() {
        guard let frame = heldFrame, !hasUnfinishedReview else { return }
        onFrameReceived(frame)
    }

    /// Resolve the recording before the renderer, alignment or any review
    /// session sees a point. Never associate a server-side load with a run ID
    /// inferred from its path. The reviewer can open that run explicitly.
    private func admitRecording(_ frame: FrameBundle) -> Bool {
        guard var info = frame.playbackInfo, info.sourceMode == .vrlog else {
            return !holdingRecording
        }
        if let old = siteRecording {
            let pathChanged =
                !old.recordingPath.isEmpty && !info.recordingPath.isEmpty
                && old.recordingPath != info.recordingPath
            let headerChanged =
                !old.recordingHeaderSHA256.isEmpty && !info.recordingHeaderSHA256.isEmpty
                && old.recordingHeaderSHA256 != info.recordingHeaderSHA256
            let startChanged =
                old.logStartNs > 0 && info.logStartNs > 0 && old.logStartNs != info.logStartNs
            if pathChanged || headerChanged || startChanged {
                if hasUnfinishedReview {
                    heldFrame = frame
                    if !holdingRecording { holdingRecording = true }
                    return false
                }
                enterSite(SiteContext())
                // The old delegate carries the previous playback generation.
                if grpcClient != nil { restartGRPCStream() }
                isPaused = info.paused
            } else {
                if holdingRecording {
                    // A weak clock match cannot release a hold caused by
                    // a different file with the same capture start.
                    guard old.recordingPath.isEmpty || info.recordingPath == old.recordingPath,
                        old.recordingHeaderSHA256.isEmpty
                            || info.recordingHeaderSHA256 == old.recordingHeaderSHA256,
                        old.logStartNs <= 0 || info.logStartNs == old.logStartNs
                    else { return false }
                    releaseHeldFrame()
                }
                if info.recordingPath.isEmpty { info.recordingPath = old.recordingPath }
                if info.recordingHeaderSHA256.isEmpty {
                    info.recordingHeaderSHA256 = old.recordingHeaderSHA256
                }
                if info.logStartNs == 0 { info.logStartNs = old.logStartNs }
            }
        }
        siteRecording = info
        return true
    }

    func onFrameReceived(_ frame: FrameBundle, generation: UInt64? = nil) {
        let incoming = generation ?? playbackStateGeneration
        guard incoming == playbackStateGeneration else {
            let epoch = frame.playbackInfo?.replayEpoch ?? 0
            logger.debug("Ignoring stale frame for generation \(incoming) (epoch=\(epoch))")
            return
        }
        guard admitRecording(frame) else { return }
        let eventGeneration = playbackStateGeneration
        let perfStart = ContinuousClock.now
        let trace = PerformanceTrace.begin(
            "OnFrameReceived",
            "frame=\(frame.frameID) type=\(frame.frameType.rawValue) gen=\(eventGeneration)")

        // Update non-published frame data immediately (bypasses SwiftUI)
        currentFrame = frame
        identityReview.receive(frame)
        if followingReview.isManaged {
            followingReview.followPlayback(
                at: frame.timestampNanos, selectedTrackID: selectedTrackID)
        }
        refreshFollowingOverlay()
        if alignment.isAvailable {
            if let background = frame.background { alignment.noteBackground(background) }
            // The frame tap for Accumulate frames (Gerardus site model spike
            // §6.3); cheap while no accumulation runs.
            alignment.noteFrame(frame)
            if streets.isPainting, let tracks = frame.tracks?.tracks {
                streets.traffic.noteFrame(tracks)
            }
        }

        // Apply persistent track filters BEFORE rendering so filtered tracks
        // never appear even briefly.
        updateAdmittedTracks()

        // Compute hidden track IDs before forwarding to renderer
        let hiddenTrackIDs: Set<String>
        if hasActiveFilters {
            let allIDs = Set(frame.tracks?.tracks.map { $0.trackID } ?? [])
            hiddenTrackIDs = allIDs.subtracting(filteredTrackIDs)
        } else {
            hiddenTrackIDs = []
        }
        renderer?.hiddenTrackIDs = hiddenTrackIDs

        // Set renderer flags before updateFrame so filtering is applied during rendering
        renderer?.showClusters = showClusters  // M4: Update cluster toggle
        renderer?.showVelocity = showVelocity  // Velocity/heading arrows on tracks
        renderer?.showDebug = showDebug  // M6: Debug overlay master toggle
        renderer?.showGating = showGating  // M6: Gating ellipses
        renderer?.showAssociation = showAssociation  // M6: Association lines
        renderer?.showResiduals = showResiduals  // M6: Residual vectors
        renderer?.selectedTrackID = selectedTrackID  // M6: Track selection highlight
        renderer?.filterOnlyInBox = filterOnlyInBox  // Filter foreground points outside boxes

        // Forward frame to renderer (uses hiddenTrackIDs already set above)
        renderer?.updateFrame(frame)

        // Pre-compute values for deferred UI update
        let now = Date()
        let deltaTime = now.timeIntervalSince(lastFrameTime)
        lastFrameTime = now
        let instantFPS = deltaTime > 0 ? 1.0 / deltaTime : 0
        let newCacheStatus = renderer?.getCacheStatus() ?? ""

        let newLabels: [MetalRenderer.TrackScreenLabel]
        if showTrackLabels, let r = renderer, metalViewSize.width > 0 {
            newLabels = r.projectTrackLabels(viewSize: metalViewSize).map { label in
                var patched = label
                patched.userLabel = self.userLabels[label.id] ?? ""
                return patched
            }
        } else {
            newLabels = []
        }

        // Performance diagnostic: log per-frame processing cost periodically
        let perfElapsed = ContinuousClock.now - perfStart
        let perfMs =
            Double(perfElapsed.components.seconds) * 1000 + Double(
                perfElapsed.components.attoseconds) / 1e15
        if frameCount % 60 == 0 {
            logger.info(
                "[Perf] frame \(self.frameCount) processed in \(String(format: "%.1f", perfMs))ms (fps=\(String(format: "%.1f", self.fps)) type=\(frame.frameType.rawValue) points=\(frame.pointCloud?.pointCount ?? 0) tracks=\(frame.tracks?.tracks.count ?? 0))"
            )
        }

        // Defer @Published state mutations to the next run loop iteration
        // to avoid SwiftUI AttributeGraph cycles during view updates.
        //
        // When the side panel is visible, each @Published mutation triggers
        // a full SwiftUI body re-evaluation of TrackListView (sort),
        // TrackHistoryGraphView (sparkline), etc.  Throttle the deferred
        // update to ~10 fps so the main thread stays available for Metal
        // rendering and gRPC frame delivery.  The renderer.updateFrame()
        // call above is unaffected — 3D visuals stay at full speed.
        let uiNow = ContinuousClock.now
        // The comparison browser takes the inspector's slot without its track list.
        let panelOpen = showSidePanel && !showComparisonBrowser
        let updateComparisonCursor =
            showComparisonBrowser && frame.frameType != .background
            && frame.playbackInfo?.sourceMode == .vrlog
        let minUIInterval: ContinuousClock.Duration =
            panelOpen
            ? .milliseconds(100)  // ~10 fps UI when panel visible
            : .milliseconds(16)  // ~60 fps cap to avoid landing inside layout passes
        if renderer == nil {
            applyFrameStateUpdate(
                frame: frame, instantFPS: instantFPS, newCacheStatus: newCacheStatus,
                newLabels: newLabels, hiddenTrackIDs: hiddenTrackIDs, generation: eventGeneration)
        } else if updateComparisonCursor || frameCount == 0
            || uiNow - lastUIUpdateClock >= minUIInterval
        {
            lastUIUpdateClock = uiNow
            Task { [weak self] in
                guard let self else { return }
                self.applyFrameStateUpdate(
                    frame: frame, instantFPS: instantFPS, newCacheStatus: newCacheStatus,
                    newLabels: newLabels, hiddenTrackIDs: hiddenTrackIDs,
                    generation: eventGeneration)
            }
        }

        trace.end(
            "tracks=\(frame.tracks?.tracks.count ?? 0) labels=\(newLabels.count) cache=\(newCacheStatus)"
        )
    }

    /// Applies @Published state mutations from a received frame.
    /// Called from a deferred Task to avoid AttributeGraph cycles.
    private func applyFrameStateUpdate(
        frame: FrameBundle, instantFPS: Double, newCacheStatus: String,
        newLabels: [MetalRenderer.TrackScreenLabel], hiddenTrackIDs: Set<String>, generation: UInt64
    ) {
        guard generation == playbackStateGeneration else {
            logger.debug("Skipping stale deferred frame update for generation \(generation)")
            return
        }
        let trace = PerformanceTrace.begin(
            "ApplyFrameStateUpdate",
            "frame=\(frame.frameID) gen=\(generation) labels=\(newLabels.count)")
        defer {
            trace.end(
                "fps=\(String(format: "%.1f", fps)) tracks=\(trackCount) progress=\(String(format: "%.3f", replayProgress))"
            )
        }

        currentFrameID = frame.frameID
        // Before the timestamp: whatever follows the timestamp reads these.
        if let cloud = frame.pointCloud { currentPacketKeys = cloud.packetKeys }
        currentTimestamp = frame.timestampNanos
        frameCount += 1

        // Update playback info from frame
        if let playbackInfo = frame.playbackInfo {
            if !hasPlaybackMetadata { hasPlaybackMetadata = true }
            if sourceMode != playbackInfo.sourceMode { sourceMode = playbackInfo.sourceMode }
            if isRecording != playbackInfo.recording { isRecording = playbackInfo.recording }
            if isSettling != playbackInfo.settling { isSettling = playbackInfo.settling }
            if settlingElapsedSeconds != playbackInfo.settlingElapsedSeconds {
                settlingElapsedSeconds = playbackInfo.settlingElapsedSeconds
            }
            if sensorSilent != playbackInfo.sensorSilent {
                sensorSilent = playbackInfo.sensorSilent
            }
            do {
                setPlaybackMode(
                    playbackMode(for: playbackInfo.sourceMode, seekable: playbackInfo.seekable))
                // Seekability is reported, not derived from the mode case.
                if isSeekable != playbackInfo.seekable { isSeekable = playbackInfo.seekable }
            }
            if logStartTimestamp != playbackInfo.logStartNs {
                logStartTimestamp = playbackInfo.logStartNs
            }
            if logEndTimestamp != playbackInfo.logEndNs { logEndTimestamp = playbackInfo.logEndNs }
            if playbackRate != playbackInfo.playbackRate {
                playbackRate = playbackInfo.playbackRate
            }
            currentFrameIndex = playbackInfo.currentFrameIndex
            if totalFrames != playbackInfo.totalFrames { totalFrames = playbackInfo.totalFrames }
            // A link's frame, once its run is seekable.
            applyPendingLinkFrame()
            // The comparison clock also follows a replay advanced by another
            // client. Leave local commands to their acknowledgements.
            if showComparisonBrowser, playbackInfo.sourceMode == .vrlog,
                inFlightPlaybackCommand == nil, isPaused != playbackInfo.paused
            {
                isPaused = playbackInfo.paused
            }

            // Detect replay source change (e.g. VRLOG→PCAP transition).
            // When the epoch advances, clear accumulated track state so stale
            // history from the previous replay doesn't contaminate the new one.
            let epoch = playbackInfo.replayEpoch
            if epoch > 0 && epoch != lastSeenReplayEpoch {
                logger.info(
                    "Replay epoch changed \(lastSeenReplayEpoch) → \(epoch), clearing track state")
                lastSeenReplayEpoch = epoch
                trackHistory.removeAll()
                trackMaxSpeed.removeAll()
                trackMaxHits.removeAll()
                allSeenTracks.removeAll()
                inViewTrackIDs = []
                selectedTrackData = nil
            }

            // Log mode on first frame
            if frameCount == 1 {
                let mode = playbackMode == .live ? "LIVE" : "REPLAY"
                logger.info(
                    "Mode: \(mode), rate: \(playbackInfo.playbackRate), totalFrames: \(playbackInfo.totalFrames)"
                )
            }
        }

        // Apply pre-computed FPS
        fps = fps == 0 ? instantFPS : (0.2 * instantFPS + 0.8 * fps)

        // Update stats
        pointCount = frame.pointCloud?.pointCount ?? 0
        clusterCount = frame.clusters?.clusters.count ?? 0
        trackCount = frame.tracks?.tracks.count ?? 0

        // Accumulate velocity/heading history for each track.
        // When seeking or stepping backwards, trim samples that are ahead of
        // the current frame to avoid invalid (non-monotonic) graphs.
        if let tracks = frame.tracks?.tracks {
            // Update in-view set and accumulate all seen tracks
            inViewTrackIDs = Set(tracks.map { $0.trackID })
            for track in tracks {
                allSeenTracks[track.trackID] = track

                let sample = TrackSample(
                    frameIndex: currentFrameIndex, speedMps: track.speedMps,
                    maxSpeedMps: track.maxSpeedMps, headingDeg: track.headingRad * 180 / .pi)
                var samples = trackHistory[track.trackID] ?? []
                // Remove any samples at or beyond the current frame index
                // (handles backward seeks and steps)
                samples.removeAll { $0.frameIndex >= currentFrameIndex }
                samples.append(sample)
                if samples.count > Self.maxHistorySamples {
                    samples.removeFirst(samples.count - Self.maxHistorySamples)
                }
                trackHistory[track.trackID] = samples

                // Update persistent max speed (survives ring-buffer eviction)
                let prevMax = trackMaxSpeed[track.trackID] ?? 0
                if track.maxSpeedMps > prevMax { trackMaxSpeed[track.trackID] = track.maxSpeedMps }

                // Update persistent max hits so sort/display remains stable after a track leaves frame.
                let prevHitMax = trackMaxHits[track.trackID] ?? 0
                if track.hits > prevHitMax { trackMaxHits[track.trackID] = track.hits }
            }
        } else {
            inViewTrackIDs = []
        }

        // Update cached selected track data for inspector stability
        if let selectedTrackID { selectedTrackData = allSeenTracks[selectedTrackID] }

        // M3.5: Update cache status
        if cacheStatus != newCacheStatus { cacheStatus = newCacheStatus }

        // Update track label overlay positions
        trackLabels = newLabels

        // Log every 100 frames to show activity
        if frameCount % 100 == 1 {
            logger.info(
                "Frame \(self.frameCount): \(self.pointCount) points, \(self.trackCount) tracks, FPS: \(String(format: "%.1f", self.fps))"
            )
        }

        let wasSeekingAtFrameStart = isSeekingInProgress

        // Clear seeking guard when the first post-seek frame arrives.
        // The seek RPC keeps isSeekingInProgress=true so stale buffered
        // frames can't flicker the seek bar.  Once the command finishes
        // (inFlightPlaybackCommand == nil), the next matching frame clears it.
        if isSeekingInProgress && inFlightPlaybackCommand == nil {
            seekWaitFrameCount += 1
            var seekLanded = false
            if let targetFrame = pendingSeekTargetFrameIndex, totalFrames > 1 {
                let diff =
                    currentFrameIndex >= targetFrame
                    ? currentFrameIndex - targetFrame : targetFrame - currentFrameIndex
                seekLanded = diff <= 1
            } else if let targetTs = pendingSeekTargetTimestamp {
                seekLanded = abs(currentTimestamp - targetTs) < 100_000_000  // 100 ms
            } else {
                seekLanded = true  // No target known — clear immediately
            }
            if seekLanded || seekWaitFrameCount > 10 { clearFrameSeek() }
        }

        // Update replay progress (skip if user is interacting with slider).
        // Frame-index progress is preferred — it is robust against non-linear
        // timestamp distribution and background-frame timestamp contamination.
        if playbackMode != .live && !wasSeekingAtFrameStart && !isSeekingInProgress {
            if totalFrames > 1 {
                replayProgress = max(0, min(1, Double(currentFrameIndex) / Double(totalFrames - 1)))
            } else if logEndTimestamp > logStartTimestamp {
                let progress =
                    Double(currentTimestamp - logStartTimestamp)
                    / Double(logEndTimestamp - logStartTimestamp)
                replayProgress = max(0, min(1, progress))
            }
        }

        // Use the very frame that updated the primary cursor. A comparison
        // result must never advance past the time shown on the shared timeline.
        runComparison.receive(frame, hiddenTrackIDs: hiddenTrackIDs)

        // Detect replay completion from frame metadata.  This is more reliable
        // than waiting for gRPC stream termination, which may never propagate
        // in grpc-swift-v2's NIO transport (the `for try await` iterator can
        // hang indefinitely after the server closes the stream with OK status).
        if let playbackInfo = frame.playbackInfo, playbackInfo.sourceMode != .live,
            playbackInfo.totalFrames > 0,
            playbackInfo.currentFrameIndex + 1 >= playbackInfo.totalFrames
        {
            if !replayFinished {
                logger.info(
                    "Replay complete: frame \(playbackInfo.currentFrameIndex + 1)/\(playbackInfo.totalFrames)"
                )
                replayFinished = true
                isPaused = true
                replayProgress = 1.0
                if logEndTimestamp > 0 { currentTimestamp = logEndTimestamp }
            }
        } else if replayFinished, let playbackInfo = frame.playbackInfo,
            playbackInfo.sourceMode != .live, playbackInfo.totalFrames > 0,
            playbackInfo.currentFrameIndex + 1 < playbackInfo.totalFrames
        {
            // User seeked/stepped away from the last frame — clear finished
            // state so that pressing play resumes from the new position
            // instead of restarting from the beginning.
            logger.info(
                "Clearing replay-finished: now at frame \(playbackInfo.currentFrameIndex + 1)/\(playbackInfo.totalFrames)"
            )
            replayFinished = false
        }
    }

    func handleStreamFinished(expectedGeneration: UInt64?) {
        logger.debug(
            "handleStreamFinished(gen=\(String(describing: expectedGeneration))) — currentGen=\(self.playbackStateGeneration) frame=\(self.currentFrameIndex)/\(self.totalFrames)"
        )
        if let expectedGeneration, expectedGeneration != playbackStateGeneration {
            logger.debug("Ignoring stale finish callback for generation \(expectedGeneration)")
            return
        }
        replayFinished = true
        isPaused = true  // Pause at end
        replayProgress = 1.0
        logger.debug("Stream finished — set replayFinished=true, isPaused=true, progress=1.0")
        // Sync currentTimestamp to logEndTimestamp so the time display matches the seek bar.
        if logEndTimestamp > 0 { currentTimestamp = logEndTimestamp }
    }
}

// MARK: - Client Delegate Adapter

private let delegateLogger = Logger(
    subsystem: "report.velocity.visualiser", category: "ClientDelegate")

/// Adapter to bridge VisualiserClientDelegate to AppState.
@available(macOS 15.0, *)
final class ClientDelegateAdapter: VisualiserClientDelegate, @unchecked Sendable {
    private weak var appState: AppState?
    private let generation: UInt64?

    init(appState: AppState, generation: UInt64? = nil) {
        self.appState = appState
        self.generation = generation
    }

    func clientDidConnect(_ client: VisualiserClient) {
        vlog("[ClientDelegate] ✅ CLIENT CONNECTED - Starting frame stream")
        delegateLogger.info("clientDidConnect called")
        Task { @MainActor [weak self] in
            guard let appState = self?.appState else { return }
            appState.isConnected = true
            appState.connectionError = nil
            appState.replayFinished = false
            appState.hasPlaybackMetadata = false
            appState.setPlaybackMode(.unknown)
            // Note: the source is determined from the first frame's PlaybackInfo
            delegateLogger.debug("AppState updated: isConnected=true")
        }
    }

    func clientDidDisconnect(_ client: VisualiserClient, error: Error?) {
        vlog(
            "[ClientDelegate] ❌ CLIENT DISCONNECTED, error: \(error?.localizedDescription ?? "none")"
        )
        delegateLogger.warning(
            "clientDidDisconnect called, error: \(error?.localizedDescription ?? "none")")
        Task { @MainActor [weak self] in
            guard let appState = self?.appState else { return }
            appState.isConnected = false
            appState.currentFrame = nil
            // If the replay had already finished (handleStreamFinished ran
            // synchronously before this Task), preserve the finished state
            // instead of fully resetting — the user should see "play" to
            // restart, not a broken disabled state.
            if appState.replayFinished {
                delegateLogger.info("Preserving replay-finished state after disconnect")
            } else {
                appState.resetPlaybackState(mode: .unknown)
                if let error {
                    appState.connectionError = "Connection lost"
                    appState.connectionDropped(
                        client: client, reason: GerardusClientError.describe(error))
                }
            }
        }
    }

    func client(_ client: VisualiserClient, didReceiveFrame frame: FrameBundle) {
        let generation = self.generation
        // Called from MainActor.run in streamFrames() — call directly
        // to ensure backpressure (gRPC loop waits for processing to complete
        // before reading the next frame, preventing unbounded task queueing).
        MainActor.assumeIsolated { [weak self] in
            self?.appState?.onFrameReceived(frame, generation: generation)
        }
    }

    func clientStreamDidOpen(_ client: VisualiserClient) {
        delegateLogger.info("clientStreamDidOpen called")
        Task { @MainActor [weak self] in self?.appState?.streamDidOpen(client: client) }
    }

    func clientDidFinishStream(_ client: VisualiserClient) {
        vlog("[ClientDelegate] 🏁 REPLAY STREAM FINISHED")
        delegateLogger.info("clientDidFinishStream called - replay reached end")
        let generation = self.generation
        // Call synchronously — we are already on MainActor (called from
        // @MainActor handleStreamTermination).  Using MainActor.assumeIsolated
        // avoids queueing a Task that could be delayed behind hundreds of
        // pending frame-delivery Tasks, or overridden by clientDidDisconnect.
        MainActor.assumeIsolated { [weak self] in
            guard let appState = self?.appState else { return }
            let wasLive = appState.sourceMode == .live
            appState.handleStreamFinished(expectedGeneration: generation)
            // The RPC is over, whatever ended it. No further frames can arrive
            // on this stream, so the connection indicator must stop claiming
            // otherwise — a server that restarts closes the stream this way,
            // and the client went on showing "connected" indefinitely.
            appState.isConnected = false
            // A live stream has no end of its own: the server went away, so
            // reconnect. A replay's end is the replay's, and Play restarts it.
            if wasLive {
                appState.connectionDropped(client: client, reason: "The server closed the stream")
            } else {
                appState.streamEnded(client: client)
            }
        }
    }
}
