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

    private var isVisible = false
    private var baseline: ComparisonSourceFrame?
    private var baselineTracks: TrackSet?
    private var baselineHiddenTrackIDs: Set<String> = []
    private var baselinePath = ""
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
        if baseline?.recordingHeaderSHA != target.recordingHeaderSHA { clearEvidence(.a) }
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
                self.reader = source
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
        recording = nil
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
        loadEvidence(.a, directory: directory, matching: baseline.recordingHeaderSHA)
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
            self.publishGeometry?(presentation.overlay, presentation.overlay == nil ? nil : target)
            self.result = Result(
                rotation: target.rotation, status: presentation.status,
                exactRotation: presentation.exactRotation, trackCount: presentation.trackCount,
                trailCount: presentation.trailCount, change: presentation.change)
        }
    }
}
