import Foundation
import MetalKit
import Testing
import simd

@testable import VelocityVisualiser

@MainActor struct SurveyReviewTests {
    private func review() async throws -> AppState {
        let service = FakeAlignmentService()
        service.availableLayers += [.boxes, .cityStreets, .cityIntersections, .kerbs, .streetUse]
        let session = AlignmentSession(makeClient: { _ in service }, lookup: nil, defaults: nil)
        let app = AppState(autoConnectOnStartup: false, alignment: session)
        app.isConnected = true
        app.streamDidOpen(client: nil)
        app.currentRunID = "test-run"
        session.noteLoadedRun(fullFrames: false, captureRef: "clip", runID: "test-run")
        var frame = FrameBundle()
        frame.timestampNanos = 1_800_000_000_000_000_001
        frame.playbackInfo = PlaybackInfo(
            recordingHeaderSHA256: "header", logStartNs: frame.timestampNanos - 2,
            logEndNs: frame.timestampNanos + 7, paused: true, currentFrameIndex: 2, totalFrames: 10,
            seekable: true, sourceMode: .vrlog)
        app.onFrameReceived(frame)
        for _ in 0..<100 where !app.hasPlaybackMetadata {
            try await Task.sleep(for: .milliseconds(5))
        }
        await session.probe()
        session.choose(
            AlignmentSite(
                clipID: "clip", l16Token: "808580f47", l13Token: "808580f4",
                description: "Test site", sensorID: "sensor", latitude: 37.7978,
                longitude: -122.4065))
        session.northAzimuthText = "35"
        await session.placeFromHint()
        await app.streets.pendingLoad?.value
        try #require(SurveyReview.blocker(app) == nil)
        return app
    }

    @Test func navigationAndPersistence() async throws {
        let app = try await review()
        SurveyReview.preset(.crossing, in: app)
        let view = try #require(SurveyReview.snapshot(app))
        let scope = try #require(SurveyReview.scope(app))
        let suite = UUID().uuidString
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        var queue = SurveyReviewQueue()
        #expect(queue.next == nil)
        let blank = queue.add("  ", view: view)
        #expect(!blank)
        let north = queue.add(" North ", view: view)
        #expect(north)
        let duplicate = queue.add("north", view: view)
        #expect(!duplicate)
        let island = queue.add("Centre island", view: view)
        #expect(island)
        queue.update(status: .blocked)
        let south = queue.add("South", view: view)
        #expect(south)
        #expect(queue.next?.name == "North")
        queue.selected = queue.next?.id
        queue.update(status: .inspected)
        #expect(queue.next?.name == "South")
        queue.selected = queue.next?.id
        queue.update(status: .inspected)
        #expect(queue.next == nil)
        queue.update(view: view)
        #expect(queue.next?.name == "South")
        try queue.save(scope, defaults: defaults)
        #expect(try SurveyReviewQueue.load(scope, defaults: defaults) == queue)
        app.logStartTimestamp += 1
        let changed = try #require(SurveyReview.scope(app))
        #expect(try SurveyReviewQueue.load(changed, defaults: defaults).items.isEmpty)
        defaults.set(Data("broken".utf8), forKey: changed.key)
        #expect(throws: DecodingError.self) {
            try SurveyReviewQueue.load(changed, defaults: defaults)
        }
        #expect(try SurveyReviewQueue.load(scope, defaults: defaults) == queue)
    }

    @Test func seedOnlySavedCrossingsAndPreserveDrafts() async throws {
        let app = try await review()
        SurveyReview.preset(.crossing, in: app)
        let view = try #require(SurveyReview.snapshot(app))
        let crossing = StreetMark(
            key: "key", featureID: "crossing", kind: .surface,
            points: [SIMD3(0, 0, 0), SIMD3(2, 0, 0), SIMD3(2, 4, 0), SIMD3(0, 4, 0)],
            tags: [StreetUseTags.surface: "crossing"], rowID: "row")
        var draft = crossing
        draft.rowID = ""
        var other = crossing
        other.tags[StreetUseTags.surface] = "sidewalk"
        var queue = SurveyReviewQueue()
        #expect(queue.addCrossings([draft, other, crossing], from: view) == 1)
        #expect(queue.addCrossings([crossing], from: view) == 0)
        guard case .plan(let plan) = queue.current?.view.camera else {
            Issue.record("Expected a plan camera")
            return
        }
        #expect(plan.centre == PlanPoint(1, 2))
        app.streets.tool = .surface
        app.streets.mouseDown(at: .zero)
        app.streets.mouseUp(at: .zero, clickCount: 1)
        #expect(!app.streets.drawing.isEmpty)
        SurveyReview.preset(.registration, in: app)
        #expect(app.streets.isPainting && !app.streets.drawing.isEmpty)
        #expect(SurveyReview.snapshot(app) == nil)
    }

    @Test func readinessAndContext() async throws {
        let app = try await review()
        app.runBrowserState.runs = [
            Run(
                runId: "test-run", createdAt: Date(), sourceType: "pcap",
                sourcePath: "/private/input", sensorId: "sensor", durationSecs: 1, totalFrames: 10,
                totalClusters: 1, totalTracks: 1, confirmedTracks: 1, status: "completed",
                errorMessage: nil, vrlogPath: "/private/log", notes: "private notes",
                sourceName: nil)
        ]
        let json = try SurveyReview.context(app, queue: SurveyReviewQueue())
        let value = try #require(
            JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any])
        #expect(value["timestampNS"] as? String == "1800000000000000001")
        #expect(value["frameMode"] as? String == "foreground")
        #expect(!json.contains("private"))
        #expect(json.contains("header"))
        app.runBrowserState.isLoadingReplay = true
        #expect(SurveyReview.blocker(app) == "Opening recording…")
        app.runBrowserState.isLoadingReplay = false
        app.isSeekingInProgress = true
        #expect(SurveyReview.snapshot(app) == nil)
        app.isSeekingInProgress = false
        app.currentRunID = "different"
        #expect(SurveyReview.scope(app) == nil)
        SurveyReview.preset(.crossing, in: app)
        #expect(!app.streets.isPainting)
    }

    @Test func failedOrAlreadyDeliveredSeekDoesNotStrandTheChecklist() async throws {
        let app = try await review()
        let rpc = FakePlaybackRPCClient()
        app.playbackCommandClientOverride = rpc
        rpc.seekFrameError = FakePlaybackRPCClient.ForcedError.testFailure
        app.showFrame(5)
        for _ in 0..<100 where app.playbackControlsBusy {
            try await Task.sleep(for: .milliseconds(5))
        }
        #expect(!app.isSeekingInProgress && app.pendingSeekTargetFrameIndex == nil)
        rpc.seekFrameError = nil
        app.showFrame(2)
        for _ in 0..<100 where app.playbackControlsBusy {
            try await Task.sleep(for: .milliseconds(5))
        }
        #expect(!app.isSeekingInProgress && rpc.seekFrameCalls == [2])
    }

    @Test func crossingAndRegistrationPresets() async throws {
        let app = try await review()
        let before = SurveyReview.layers(app)
        SurveyReview.preset(.crossing, in: app)
        #expect(app.streets.isPainting)
        #expect(!app.streets.traffic.visible)
        #expect(!app.streets.proposals.visible)
        #expect(app.alignment.showLaneMarkings && app.alignment.showKerbs)
        let view = try #require(SurveyReview.snapshot(app))
        #expect(view.frame == 2)
        var other = try #require(app.alignment.pose)
        other.translation.x += 0.1
        #expect(!view.matches(other))
        SurveyReview.preset(.registration, in: app)
        #expect(!app.streets.isPainting && app.alignment.showGroundMesh && app.showFaces)
        SurveyReview.apply(before, to: app)
        #expect(SurveyReview.layers(app) == before)
        #expect(!app.streets.edit.isDirty)
    }

    @Test func restoreUsesPlanAndSeeksOnlyTheMatchingRecording() async throws {
        let app = try await review()
        guard MTLCreateSystemDefaultDevice() != nil else { return }
        let metalView = MTKView()
        let renderer = try #require(MetalRenderer(metalView: metalView))
        app.registerRenderer(renderer)
        let rpc = FakePlaybackRPCClient()
        app.playbackCommandClientOverride = rpc
        let scope = try #require(SurveyReview.scope(app))
        SurveyReview.preset(.crossing, in: app)
        app.streets.zoom(delta: 1, at: .zero)
        let plan = app.streets.plan
        let saved = try #require(SurveyReview.snapshot(app))
        app.streets.zoom(delta: 3, at: .zero)
        SurveyReview.preset(.registration, in: app)
        app.currentFrameIndex = 6
        app.logStartTimestamp += 1
        #expect(!SurveyReview.restore(saved, scope: scope, in: app))
        #expect(!app.streets.isPainting && rpc.seekFrameCalls.isEmpty)
        app.logStartTimestamp -= 1
        #expect(SurveyReview.restore(saved, scope: scope, in: app))
        #expect(app.streets.plan?.centre == plan?.centre)
        #expect(app.streets.plan?.halfHeight == plan?.halfHeight)
        #expect(SurveyReview.layers(app) == saved.layers)
        for _ in 0..<100 where rpc.seekFrameCalls.isEmpty {
            try await Task.sleep(for: .milliseconds(5))
        }
        #expect(rpc.seekFrameCalls == [2])
    }
}
