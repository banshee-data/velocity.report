import XCTest

@testable import VelocityVisualiser

/// Covers reading the playback source mode from the server instead of inferring
/// it from `isLive` and `seekable`.
///
/// The inference could not distinguish a preserved analysis grid from an
/// ordinary PCAP replay, and treated "seekable" as a synonym for "VRLOG". Mode
/// and seekability are independent axes: the source says what is playing, and
/// `seekable` says whether it can be scrubbed.
@available(macOS 15.0, *) @MainActor final class PlaybackSourceModeTests: XCTestCase {

    private func frame(
        sourceMode: SourceMode, seekable: Bool, recording: Bool = false, sensorSilent: Bool = false
    ) -> FrameBundle {
        var f = FrameBundle(frameID: 1, timestampNanos: 0, sensorID: "test")
        f.playbackInfo = PlaybackInfo(
            sensorSilent: sensorSilent, logStartNs: 0, logEndNs: 1_000_000_000, playbackRate: 1.0,
            paused: false, currentFrameIndex: 0, totalFrames: 100, seekable: seekable,
            replayEpoch: 1, sourceMode: sourceMode, recording: recording)
        return f
    }

    private func recording(_ path: String, _ header: String = "", start: Int64 = 0) -> FrameBundle {
        var f = frame(sourceMode: .vrlog, seekable: true)
        f.playbackInfo?.recordingPath = path
        f.playbackInfo?.recordingHeaderSHA256 = header
        f.playbackInfo?.logStartNs = start
        return f
    }

    private let site = AlignmentSite(
        clipID: "old", l16Token: "808580f47", l13Token: "", description: "Columbus",
        sensorID: "test", latitude: 37.8, longitude: -122.4)

    func testExternalRecordingChangeLeavesSiteBeforeAdmittingFrame() {
        let state = AppState()
        let generation = state.playbackGenerationForTesting
        state.onFrameReceived(recording("a"), generation: generation)
        state.alignment.choose(site)
        state.currentRunID = "previous"
        state.runBrowserState.selectedRunID = "previous"
        var next = recording("b")
        next.playbackInfo?.paused = true
        state.onFrameReceived(next, generation: generation)

        XCTAssertNil(state.alignment.site)
        XCTAssertNil(state.currentRunID)
        XCTAssertNil(state.runBrowserState.selectedRunID)
        XCTAssertEqual(state.currentFrame?.playbackInfo?.recordingPath, "b")
        XCTAssertTrue(state.isPaused)
        XCTAssertNotEqual(state.playbackGenerationForTesting, generation)
        state.onFrameReceived(recording("a"), generation: generation)
        XCTAssertEqual(state.currentFrame?.playbackInfo?.recordingPath, "b")
        state.alignment.choose(site)
        state.onFrameReceived(next)
        XCTAssertEqual(state.alignment.site, site)
    }

    func testChangedHeaderAtSamePathAndLegacyClockChangeClearPlacement() {
        let state = AppState()
        state.onFrameReceived(recording("a", "first"))
        state.alignment.choose(site)
        state.onFrameReceived(recording("a"))
        XCTAssertEqual(state.alignment.site, site)
        state.onFrameReceived(recording("a", "second"))
        XCTAssertNil(state.alignment.site)

        state.enterSite(SiteContext())
        state.onFrameReceived(recording("", start: 100))
        state.alignment.choose(site)
        state.onFrameReceived(recording("", start: 200))
        XCTAssertNil(state.alignment.site)
    }

    func testHeldFrameCannotLeakAcrossAnotherConnectionOrSelection() {
        let state = AppState()
        state.onFrameReceived(recording("a", "first", start: 100))
        state.alignment.choose(site)
        state.currentRunID = "original"
        state.followingReview.managedRunID = "original"
        state.followingReview.auditUnsaved = true
        state.onFrameReceived(recording("b", "second", start: 100))
        XCTAssertTrue(state.holdingRecording)
        state.onFrameReceived(recording("", start: 100))
        XCTAssertTrue(state.holdingRecording)
        XCTAssertEqual(state.currentFrame?.playbackInfo?.recordingPath, "a")
        state.onFrameReceived(recording("a", "first", start: 100))
        XCTAssertFalse(state.holdingRecording)
        XCTAssertEqual(state.currentRunID, "original")
        state.onFrameReceived(recording("b", "second"))
        XCTAssertTrue(state.holdingRecording)
        state.restartGRPCStream()
        state.followingReview.auditUnsaved = false
        state.showHeldRecording()
        XCTAssertFalse(state.holdingRecording)
        XCTAssertEqual(state.currentFrame?.playbackInfo?.recordingPath, "a")
        state.onFrameReceived(recording("b", "second"))
        XCTAssertNil(state.alignment.site)
    }

    func testSameRecordingSeekAndFirstFrameAfterDeliberateSelectionKeepSite() {
        let state = AppState()
        var f = recording("a", "first", start: 100)
        state.onFrameReceived(f)
        state.alignment.choose(site)
        f.playbackInfo?.currentFrameIndex = 45
        f.playbackInfo?.replayEpoch = 2
        state.onFrameReceived(f)
        XCTAssertEqual(state.alignment.site, site)
        state.enterSite(SiteContext())
        state.alignment.choose(site)
        state.currentRunID = "new"
        state.onFrameReceived(recording("b", "second", start: 200))
        XCTAssertEqual(state.currentRunID, "new")
        XCTAssertEqual(state.alignment.site, site)
    }

    func testVRLogSourceModeIsReadFromTheFrame() throws {
        let state = AppState()
        state.isConnected = true
        state.onFrameReceived(frame(sourceMode: .vrlog, seekable: true))

        XCTAssertEqual(state.sourceMode, .vrlog)
        XCTAssertEqual(state.displayModeLabel, "REPLAY (VRLOG)")
        XCTAssertTrue(state.isSeekable)
    }

    /// The case the inference could not express: a finished analysis replay
    /// with the grid retained looked identical to an ordinary PCAP replay.
    func testAnalysisModeIsDistinguishableFromPlainPCAP() throws {
        let analysis = AppState()
        analysis.isConnected = true
        analysis.onFrameReceived(frame(sourceMode: .pcapAnalysis, seekable: false))

        let plain = AppState()
        plain.isConnected = true
        plain.onFrameReceived(frame(sourceMode: .pcap, seekable: false))

        XCTAssertEqual(analysis.displayModeLabel, "PCAP (ANALYSIS)")
        XCTAssertEqual(plain.displayModeLabel, "REPLAY (PCAP)")
        XCTAssertNotEqual(analysis.displayModeLabel, plain.displayModeLabel)
    }

    func testRecordingIsReadFromTheFrame() throws {
        let state = AppState()
        state.isConnected = true
        state.onFrameReceived(frame(sourceMode: .pcap, seekable: false, recording: true))

        XCTAssertTrue(state.isRecording)
    }

    /// Regression guard for the decoupling: seek controls must stay available
    /// on a seekable replay now that the mode no longer implies seekability.
    func testSeekSliderStaysEnabledOnVRLogReplay() throws {
        let state = AppState()
        state.isConnected = true
        state.onFrameReceived(frame(sourceMode: .vrlog, seekable: true))

        XCTAssertTrue(state.isSeekable)
        XCTAssertTrue(state.hasFrameIndexProgress)
        XCTAssertTrue(
            state.canInteractWithSeekSlider,
            "Seek controls must remain available on a seekable VRLOG replay")
    }

    /// A non-seekable source must not gain seek controls just because the
    /// server named a replay mode.
    func testSeekSliderDisabledOnNonSeekablePCAPReplay() throws {
        let state = AppState()
        state.isConnected = true
        state.onFrameReceived(frame(sourceMode: .pcap, seekable: false))

        XCTAssertFalse(state.isSeekable)
        XCTAssertFalse(state.canInteractWithSeekSlider)
    }

    /// Seekability is an independent axis, so an unspecified source stays
    /// unspecified rather than being reconstructed from it. The inference this
    /// replaced read a seekable stream as VRLOG and a non-seekable one as PCAP,
    /// which is what could not tell a preserved analysis grid from a replay.
    func testUnspecifiedSourceModeIsNotInferredFromSeekability() throws {
        let seekable = AppState()
        seekable.isConnected = true
        seekable.onFrameReceived(frame(sourceMode: .unspecified, seekable: true))

        XCTAssertEqual(seekable.sourceMode, .unspecified)
        XCTAssertTrue(seekable.isSeekable, "seekability is still reported directly")
        XCTAssertFalse(seekable.isLiveSource)
    }

    func testLiveSourceModeReportsLive() throws {
        let state = AppState()
        state.isConnected = true
        state.onFrameReceived(frame(sourceMode: .live, seekable: false))

        XCTAssertEqual(state.sourceMode, .live)
        XCTAssertEqual(state.displayModeLabel, "LIVE")
        XCTAssertEqual(state.displayPlaybackMode, .live)
    }

    func testSensorSilenceIsReadAndClearedFromLiveFrames() throws {
        let state = AppState()
        state.isConnected = true

        state.onFrameReceived(frame(sourceMode: .live, seekable: false, sensorSilent: true))
        XCTAssertTrue(state.sensorSilent)
        XCTAssertEqual(state.displayModeLabel, "IDLE")

        state.onFrameReceived(frame(sourceMode: .live, seekable: false, sensorSilent: false))
        XCTAssertFalse(state.sensorSilent)
        XCTAssertEqual(state.displayModeLabel, "LIVE")
    }
}
