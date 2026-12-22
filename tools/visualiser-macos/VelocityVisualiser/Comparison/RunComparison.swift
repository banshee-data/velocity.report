import Combine
import Foundation

@MainActor final class RunComparison: ObservableObject {
    struct Result {
        let rotation: ComparisonRotation
        let status: String
        let exactRotation: Bool
        let trackCount: Int?
        let trailCount: Int?
        let change: ComparisonChange?
    }

    enum Run: Sendable { case a, b }

    enum EvidenceState {
        case loading
        case ready(ComparisonEvidence)
        case unavailable(String)

        var label: String {
            switch self {
            case .loading: return "Reading filter sidecar…"
            case .ready(let file):
                return
                    "\(file.flaggedReports.formatted()) reports · \(file.flaggedTimes.count.formatted()) flagged timestamps"
            case .unavailable(let reason): return reason
            }
        }

        var file: ComparisonEvidence? {
            if case .ready(let file) = self { return file }
            return nil
        }
    }

    @Published private(set) var mode: ComparisonMode = .overlap
    @Published private(set) var variable: ComparisonVariable = .cross
    @Published private(set) var deltaPrimaryID: String?
    @Published private(set) var deltaPair: ComparisonDeltaPair?
    @Published private(set) var deltaWindow: ComparisonDeltaWindow?
    @Published private(set) var deltaReversed = false
    @Published private(set) var isLoadingDelta = false
    @Published private(set) var deltaError: String?

    @Published private(set) var evidence: [Run: EvidenceState] = [:]
    @Published private(set) var events: [ComparisonEvent] = []

    @Published private(set) var baselineName: String?
    @Published private(set) var baselineRotation: ComparisonRotation?
    @Published private(set) var recording: ComparisonRecordingInfo?
    @Published private(set) var result: Result?
    @Published private(set) var loadError: String?
    @Published private(set) var isOpening = false

    var publishGeometry: ((ComparisonOverlay?, ComparisonSourceFrame?) -> Void)? {
        didSet { if publishGeometry != nil { fetchLatest() } }
    }

    @Published private(set) var splitScan: SplitScan?
    @Published private(set) var splitSelection: SplitCase?
    @Published private(set) var splitDetail: SplitDetail?
    @Published private(set) var splitError: String?
    @Published private(set) var loadingSplits = false
    private var splitTask: Task<Void, Never>?
    @Published private(set) var splitDrops: Set<String>?
    private var witnesses: [Int64: [SplitWitness]] = [:]
    @Published private(set) var splitB: SplitScan?
    @Published private(set) var loadingSplitB = false
    private var splitBTask: Task<Void, Never>?
    var splitCandidateFingerprint: String? { reader?.sceneFingerprint }

    private var isVisible = false
    private var baseline: ComparisonSourceFrame?
    private var baselineTracks: TrackSet?
    private var baselineHiddenTrackIDs: Set<String> = []
    private var baselinePath = ""
    private var deltaCandidateAnchors: ComparisonAnchorSet?
    private var deltaLoad: Task<Void, Never>?
    private var baselineFolder: URL?
    private var evidenceTasks: [Run: Task<Void, Never>] = [:]
    private var reader: ComparisonRecording?
    private var worker: Task<Void, Never>?
    private var opening: Task<Void, Never>?
    private var revision = 0
    private var openRevision = 0

    func setVisible(_ visible: Bool) {
        guard isVisible != visible else { return }
        isVisible = visible
        invalidateSample()
        if visible {
            baselineRotation = baseline?.rotation
            loadActiveEvidenceIfNeeded()
            fetchLatest()
        }
    }

    func receive(_ frame: FrameBundle, hiddenTrackIDs: Set<String> = []) {
        if frame.frameType == .background {
            if let baseline, let playback = frame.playbackInfo,
                playback.sourceMode != .vrlog
                    || playback.recordingHeaderSHA256 != baseline.recordingHeaderSHA
            {
                resetBaseline()
            }
            return
        }
        guard let target = ComparisonSourceFrame(frame) else {
            if baseline != nil { resetBaseline() }
            return
        }
        guard baseline != target || baselineHiddenTrackIDs != hiddenTrackIDs else { return }
        if baseline?.recordingHeaderSHA != target.recordingHeaderSHA {
            clearEvidence(.a)
            resetSplits()
            baselineFolder = nil
            selectDeltaTrack(nil)
        }
        if let baseline,
            target.recordingHeaderSHA != baseline.recordingHeaderSHA
                || target.rotation == baseline.rotation
        {
            invalidateSample()
        }
        baseline = target
        baselineTracks = frame.tracks
        baselineHiddenTrackIDs = hiddenTrackIDs
        let path = frame.playbackInfo?.recordingPath ?? ""
        baselinePath = path
        let name = path.isEmpty ? "Active replay" : URL(fileURLWithPath: path).lastPathComponent
        if baselineName != name { baselineName = name }
        guard isVisible else { return }
        baselineRotation = target.rotation
        loadActiveEvidenceIfNeeded()
        fetchLatest()
    }

    func resetBaseline() {
        baseline = nil
        baselineTracks = nil
        baselineHiddenTrackIDs = []
        baselinePath = ""
        clearEvidence(.a)
        resetSplits()
        baselineFolder = nil
        selectDeltaTrack(nil)
        baselineName = nil
        baselineRotation = nil
        invalidateSample()
    }

    func open(_ directory: URL) {
        openRevision &+= 1
        let version = openRevision
        opening?.cancel()
        isOpening = true
        loadError = nil
        opening = Task { [weak self] in
            // Construct the file index off the UI thread as it can contain
            // many rotations. Opening B leaves the active A replay alone.
            let load = Task.detached(priority: .userInitiated) {
                try ComparisonRecording(directory: directory)
            }
            let opened = await withTaskCancellationHandler {
                await load.result
            } onCancel: {
                load.cancel()
            }
            guard let self, !Task.isCancelled, self.openRevision == version else { return }
            self.opening = nil
            self.isOpening = false
            switch opened {
            case .success(let source):
                self.clearDeltaPair()
                self.clearSplitB()
                self.reader = source
                self.refreshSplit()
                self.recording = source.info
                self.loadEvidence(.b, directory: directory, matching: source.headerSHA)
                self.invalidateSample()
                self.fetchLatest()
            case .failure(let error): self.loadError = error.localizedDescription
            }
        }
    }

    func reportOpeningError(_ error: Error) { loadError = error.localizedDescription }

    func removeRecording() {
        openRevision &+= 1
        opening?.cancel()
        opening = nil
        isOpening = false
        loadError = nil
        reader = nil
        clearSplitB()
        refreshSplit()
        recording = nil
        clearDeltaPair()
        clearEvidence(.b)
        invalidateSample()
    }

    func setMode(_ mode: ComparisonMode) {
        guard self.mode != mode else { return }
        self.mode = mode
        invalidateSample()
        fetchLatest()
    }

    func openBaselineEvidence(_ directory: URL) {
        guard let baseline else { return }
        resetSplits()
        baselineFolder = directory
        loadEvidence(.a, directory: directory, matching: baseline.recordingHeaderSHA)
        if deltaPair != nil && deltaWindow == nil { centreDeltaWindow() }
    }

    func reportBaselineEvidenceError(_ error: Error) {
        clearEvidence(.a)
        evidence[.a] = .unavailable(error.localizedDescription)
    }

    private func loadActiveEvidenceIfNeeded() {
        guard evidence[.a] == nil, !baselinePath.isEmpty, let baseline else { return }
        loadEvidence(
            .a, directory: URL(fileURLWithPath: baselinePath, isDirectory: true),
            matching: baseline.recordingHeaderSHA)
    }

    private func clearEvidence(_ run: Run) {
        evidenceTasks.removeValue(forKey: run)?.cancel()
        if evidence.removeValue(forKey: run) != nil { refreshEvents() }
    }

    private func loadEvidence(_ run: Run, directory: URL, matching headerSHA: String) {
        clearEvidence(run)
        evidence[run] = .loading
        evidenceTasks[run] = Task { [weak self] in
            let load = Task.detached(priority: .utility) {
                try ComparisonEvidence.read(directory: directory, matching: headerSHA)
            }
            let result = await withTaskCancellationHandler {
                await load.result
            } onCancel: {
                load.cancel()
            }
            guard let self, !Task.isCancelled else { return }
            self.evidenceTasks[run] = nil
            switch result {
            case .success(let evidence): self.evidence[run] = .ready(evidence)
            case .failure(let error): self.evidence[run] = .unavailable(error.localizedDescription)
            }
            self.refreshEvents()
        }
    }

    private func refreshEvents() {
        events = ComparisonEvent.timeline(a: evidence[.a]?.file, b: evidence[.b]?.file)
    }

    private func invalidateSample() {
        revision &+= 1
        worker?.cancel()
        worker = nil
        result = nil
        deltaCandidateAnchors = nil
        publishGeometry?(nil, nil)
    }

    private func fetchLatest() {
        guard isVisible, worker == nil, let reader, let target = baseline else { return }
        let version = revision
        let mode = mode
        let tracks = mode == .diff ? baselineTracks : nil
        let hiddenTrackIDs = baselineHiddenTrackIDs
        // Coalesce superseded seeks before reading another frame from disk.
        worker = Task { [weak self] in
            let presentation: ComparisonRecording.Presentation
            do {
                presentation = try await reader.presentation(
                    for: target, baselineTracks: tracks, mode: mode, hiddenTrackIDs: hiddenTrackIDs)
            } catch {
                presentation = ComparisonRecording.Presentation(status: error.localizedDescription)
            }
            guard let self, !Task.isCancelled, self.revision == version else { return }
            self.worker = nil
            if self.baseline != target {
                self.fetchLatest()
                return
            }
            self.deltaCandidateAnchors = presentation.anchors
            self.result = Result(
                rotation: target.rotation, status: presentation.status,
                exactRotation: presentation.exactRotation, trackCount: presentation.trackCount,
                trailCount: presentation.trailCount, change: presentation.change)
            if mode == .delta {
                self.renderDelta()
            } else {
                self.publishGeometry?(
                    presentation.overlay, presentation.overlay == nil ? nil : target)
            }
        }
    }

    var deltaPrimaryOptions: [String] {
        guard let baselineRotation else { return [] }
        let anchors = ComparisonAnchorSet(baselineTracks, at: baselineRotation.timestampNanos)
        return anchors.points.keys.filter { !baselineHiddenTrackIDs.contains($0) }.sorted()
    }

    var deltaCandidates: [ComparisonAnchorSet.Candidate] {
        guard let id = deltaPrimaryID, let rotation = baselineRotation, let result,
            result.exactRotation, result.rotation == rotation, !baselineHiddenTrackIDs.contains(id),
            let a = ComparisonAnchorSet(baselineTracks, at: rotation.timestampNanos).points[id]
        else { return [] }
        return deltaCandidateAnchors?.candidates(near: a) ?? []
    }

    var deltaCursor: ComparisonDeltaRow? { deltaWindow?.row(at: baselineRotation) }

    func selectDeltaTrack(_ id: String?) {
        guard deltaPrimaryID != id else { return }
        deltaPrimaryID = id
        clearDeltaPair()
    }

    func acceptDeltaCandidate(_ id: String) {
        guard let a = deltaPrimaryID, deltaCandidates.contains(where: { $0.id == id }) else {
            return
        }
        deltaPair = ComparisonDeltaPair(a: a, b: id)
        centreDeltaWindow()
    }

    func clearDeltaPair() {
        deltaLoad?.cancel()
        deltaLoad = nil
        deltaPair = nil
        deltaWindow = nil
        isLoadingDelta = false
        deltaError = nil
        if mode == .delta { renderDelta() }
    }

    func setVariable(_ variable: ComparisonVariable) {
        guard self.variable != variable else { return }
        self.variable = variable
        renderDelta()
    }

    func reverseDelta() {
        deltaReversed.toggle()
        renderDelta()
    }

    func centreDeltaWindow() {
        guard let deltaPair, let baseline, let reader else { return }
        deltaLoad?.cancel()
        deltaLoad = nil
        deltaWindow = nil
        isLoadingDelta = false
        deltaError = nil
        renderDelta()
        guard
            let directory = baselineFolder
                ?? (baselinePath.isEmpty
                    ? nil : URL(fileURLWithPath: baselinePath, isDirectory: true))
        else {
            deltaError = "Open the local A VRLOG folder to read exact neighbouring samples."
            return
        }

        isLoadingDelta = true
        deltaLoad = Task { [weak self] in
            let load = Task.detached(priority: .userInitiated) {
                let local = try ComparisonRecording(directory: directory)
                let inputs = try await local.deltaInputs(
                    around: baseline, pair: deltaPair, comparedTo: reader)
                return ComparisonDeltaWindow(centre: baseline.rotation, inputs: inputs)
            }
            let value = await withTaskCancellationHandler {
                await load.result
            } onCancel: {
                load.cancel()
            }
            guard let self, !Task.isCancelled else { return }
            self.deltaLoad = nil
            self.isLoadingDelta = false
            switch value {
            case .success(let window): self.deltaWindow = window
            case .failure(let error): self.deltaError = error.localizedDescription
            }
            self.renderDelta()
        }
    }

    private func renderDelta() {
        guard isVisible, mode == .delta, let baseline else { return }
        let overlay: ComparisonOverlay?
        if let result, result.exactRotation, result.rotation == baseline.rotation, let deltaWindow,
            let row = deltaWindow.row(at: baseline.rotation), let deltaPair,
            !baselineHiddenTrackIDs.contains(deltaPair.a)
        {
            overlay = deltaWindow.overlay(for: row, variable: variable, reversed: deltaReversed)
        } else {
            overlay = nil
        }
        publishGeometry?(overlay, overlay == nil ? nil : baseline)
    }
}

extension RunComparison {
    private func clearSplitB() {
        splitBTask?.cancel()
        splitBTask = nil
        splitB = nil
        loadingSplitB = false
    }

    func loadSplitB(_ url: URL) {
        guard let reader else { return }
        clearSplitB()
        splitError = nil
        loadingSplitB = true
        splitBTask = Task { [weak self] in
            let work = Task.detached(priority: .userInitiated) {
                try SplitScan.read(
                    directory: reader.directory, headerSHA: reader.headerSHA, report: url)
            }
            let result = await withTaskCancellationHandler {
                await work.result
            } onCancel: {
                work.cancel()
            }
            guard let self, !Task.isCancelled else { return }
            self.loadingSplitB = false
            switch result {
            case .success(let scan): self.splitB = scan
            case .failure(let error): self.splitError = error.localizedDescription
            }
        }
    }

    private func resetSplits() {
        clearSplitB()
        splitTask?.cancel()
        splitTask = nil
        splitScan = nil
        splitSelection = nil
        splitDetail = nil
        witnesses = [:]
        splitDrops = nil
        splitError = nil
        loadingSplits = false
    }

    func scanSplits(report: URL? = nil) {
        resetSplits()
        guard let sha = baseline?.recordingHeaderSHA,
            let directory = baselineFolder
                ?? (baselinePath.isEmpty ? nil : URL(fileURLWithPath: baselinePath))
        else {
            splitError = "Open A Evidence to select the matching local recording."
            return
        }
        loadingSplits = true
        splitTask = Task { [weak self] in
            let work = Task.detached(priority: .userInitiated) {
                try SplitScan.read(directory: directory, headerSHA: sha, report: report)
            }
            let result = await withTaskCancellationHandler {
                await work.result
            } onCancel: {
                work.cancel()
            }
            guard let self, !Task.isCancelled else { return }
            self.loadingSplits = false
            switch result {
            case .success(let scan): self.splitScan = scan
            case .failure(let error): self.splitError = error.localizedDescription
            }
        }
    }

    func loadSplitWitnesses(_ url: URL) {
        guard let scan = splitScan else { return }
        splitTask?.cancel()
        splitDetail = nil
        splitError = nil
        witnesses = [:]
        splitDrops = nil
        loadingSplits = true
        splitTask = Task { [weak self] in
            let work = Task.detached(priority: .userInitiated) {
                let counts = try SplitWitness.read(url)
                var drops = Set<String>()
                for item in scan.cases {
                    try Task.checkCancellation()
                    guard item.before.tail.count == 4, item.after.head.count == 6,
                        (item.before.tail + item.after.head).allSatisfy({ counts[$0.time] != nil })
                    else { continue }
                    let detail = try await scan.recording.splitDetail(
                        item, comparedTo: nil, witnesses: counts)
                    if detail.showsReturnDrop { drops.insert(item.id) }
                }
                return (counts, drops)
            }
            let result = await withTaskCancellationHandler {
                await work.result
            } onCancel: {
                work.cancel()
            }
            guard let self, !Task.isCancelled else { return }
            self.loadingSplits = false
            switch result {
            case .success(let (rows, drops)):
                self.witnesses = rows
                self.splitDrops = drops
                self.refreshSplit()
            case .failure(let error): self.splitError = error.localizedDescription
            }
        }
    }

    private func refreshSplit() {
        if !loadingSplits, let item = splitSelection { inspectSplit(item) }
    }

    func inspectSplit(_ item: SplitCase?) {
        guard let scan = splitScan, !loadingSplits else { return }
        splitTask?.cancel()
        splitSelection = item
        splitError = nil
        splitDetail = nil
        guard let item else { return }
        let candidate = reader
        let counts = witnesses
        splitTask = Task { [weak self] in
            do {
                let detail = try await scan.recording.splitDetail(
                    item, comparedTo: candidate, witnesses: counts)
                guard !Task.isCancelled else { return }
                self?.splitDetail = detail
            } catch {
                guard !Task.isCancelled else { return }
                self?.splitError = error.localizedDescription
            }
        }
    }
}
