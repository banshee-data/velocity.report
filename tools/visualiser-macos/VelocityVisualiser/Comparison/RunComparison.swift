import Combine
import Foundation

@MainActor final class RunComparison: ObservableObject {
    struct Result {
        let rotation: ComparisonRotation
        let status: String
        let trackCount: Int?
        let trailCount: Int?
    }

    @Published private(set) var baselineName: String?
    @Published private(set) var baselineRotation: ComparisonRotation?
    @Published private(set) var recording: ComparisonRecordingInfo?
    @Published private(set) var result: Result?
    @Published private(set) var loadError: String?
    @Published private(set) var isOpening = false

    var publishGeometry: ((ComparisonGeometry?, ComparisonSourceFrame?) -> Void)? {
        didSet { if publishGeometry != nil { fetchLatest() } }
    }

    private var isVisible = false
    private var baseline: ComparisonSourceFrame?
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
            fetchLatest()
        }
    }

    func receive(_ frame: FrameBundle) {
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
        guard baseline != target else { return }
        if let baseline,
            target.recordingHeaderSHA != baseline.recordingHeaderSHA
                || target.rotation == baseline.rotation
        {
            invalidateSample()
        }
        baseline = target
        let path = frame.playbackInfo?.recordingPath ?? ""
        let name = path.isEmpty ? "Active replay" : URL(fileURLWithPath: path).lastPathComponent
        if baselineName != name { baselineName = name }
        guard isVisible else { return }
        baselineRotation = target.rotation
        fetchLatest()
    }

    func resetBaseline() {
        baseline = nil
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
        invalidateSample()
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
        // Only one read runs at a time. During fast playback or a scrub,
        // skip superseded frames instead of queueing their work.
        worker = Task { [weak self] in
            let data: Swift.Result<ComparisonSample, Error>
            do { data = .success(try await reader.sample(for: target)) } catch {
                data = .failure(error)
            }
            guard let self, !Task.isCancelled, self.revision == version else { return }
            self.worker = nil
            if self.baseline != target {
                self.fetchLatest()
                return
            }
            self.apply(data, to: target)
        }
    }

    private func apply(
        _ data: Swift.Result<ComparisonSample, Error>, to target: ComparisonSourceFrame
    ) {
        switch data {
        case .success(.matched(let geometry)):
            publishGeometry?(geometry, target)
            result = Result(
                rotation: target.rotation, status: ComparisonSample.matched(geometry).label,
                trackCount: geometry.trackCount, trailCount: geometry.trailCount)
        case .success(let sample):
            publishGeometry?(nil, nil)
            result = Result(
                rotation: target.rotation, status: sample.label, trackCount: nil, trailCount: nil)
        case .failure(let error):
            publishGeometry?(nil, nil)
            result = Result(
                rotation: target.rotation, status: error.localizedDescription, trackCount: nil,
                trailCount: nil)
        }
    }
}
