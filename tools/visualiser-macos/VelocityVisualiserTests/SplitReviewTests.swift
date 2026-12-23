import XCTest

@testable import VelocityVisualiser

final class SplitReviewTests: XCTestCase {
    private func fragment(_ id: String, _ start: Int, _ x: Double) -> SplitFragment {
        var track = SplitFragment(id: id)
        for i in 0..<6 {
            track.append(
                .init(
                    time: Int64(start + i) * 100_000_000, x: x + Double(i), y: 0, vx: 10, vy: 0,
                    cluster: 1, meanX: x + Double(i), meanY: 0))
        }
        return track
    }

    private func audit(_ decision: String?) -> SplitAudit {
        .init(
            method: "intersection_v1", intersection: .init(x: 0, y: 0, radius: 13),
            header: .init(
                startNs: "0", sourceVrlogSha256: "a", frameStride: 1,
                trailEstimator: "cv_kf_v1/online"),
            raw: [
                .init(
                    ids: ["1"], startS: 0, endS: 0.5, cohort: "car", movement: "unknown",
                    signedDegrees: nil),
                .init(
                    ids: ["2"], startS: 0.7, endS: 1.2, cohort: "car", movement: "unknown",
                    signedDegrees: nil),
            ], passages: [],
            candidates: decision.map {
                [.init(from: "1", to: "2", decision: $0, atS: 0.7, gapS: 0.2, distanceM: 2)]
            } ?? [])
    }

    func testTurnControlUsesSceneMicroseconds() throws {
        let json = """
            {"ID":"test-id","Arm":"body","From":{"T":10.123456,"X":1.5,"Y":2.5},"To":{"T":10.223456,"X":1.8,"Y":2.8}}
            """
        let c = try JSONDecoder().decode(
            ComparisonRecording.TurnControl.self, from: Data(json.utf8))
        XCTAssertEqual(c.from.micros, 10_123_456)
        XCTAssertEqual(c.to.micros, 10_223_456)
        XCTAssertEqual(c.id, "test-id")
        XCTAssertEqual(c.arm, "body")
    }

    func testStudyRequiresMatchingSourceAndUnchangedBaseline() throws {
        var base = audit("direction")
        base.arm = "baseline"
        var other = audit("direction")
        other.arm = "curve"
        try base.validateStudyArm(other, named: "curve")
        XCTAssertThrowsError(try base.validateStudyArm(other, named: "body"))
        var changed = audit("linked")
        changed.arm = "curve"
        XCTAssertThrowsError(try base.validateStudyArm(changed, named: "curve"))
        let rows = try changed.studyRows(bound: [["1", "2"]])
        XCTAssertEqual(rows.first?.bound, true)
        XCTAssertEqual(rows.first?.linked, true)
        XCTAssertTrue(try other.studyRows(bound: []).isEmpty)
        XCTAssertThrowsError(try audit(nil).studyRows(bound: []))
        let text = """
            {"from":"1","to":"2","at_s":0.7,"gap_s":0.2,"distance_m":2,"decision":"direction",
            "shadow":{"method":"curve","reason":"would_link","original_error_m":0.2,
            "reverse_error_m":0.25,"radius_m":5.2,"bend_deg":-47}}
            """
        let decision = try JSONDecoder().decode(SplitAudit.Decision.self, from: Data(text.utf8))
        let projected = SplitAudit(
            method: other.method, intersection: other.intersection, header: other.header,
            raw: other.raw, passages: [], candidates: [decision], arm: "curve")
        try base.validateStudyArm(projected, named: "curve")
        let row = try XCTUnwrap(projected.studyRows(bound: []).first)
        XCTAssertEqual(row.shadow?.bend, -47)
        XCTAssertEqual(row.shadow?.radius, 5.2)
        XCTAssertEqual(row.shadow?.reverse, 0.25)
        XCTAssertFalse(row.bound)
        XCTAssertTrue(row.linked)
    }

    func testVisibleSpanNeedsCompleteMembershipAndTravel() throws {
        let a = SplitObservation(time: 0, x: 1, y: 2, vx: 0, vy: 1, cluster: 1, meanX: 0, meanY: 0)
        let b = SplitObservation(time: 1, x: 1, y: 5, vx: 0, vy: 1, cluster: 1, meanX: 0, meanY: 0)
        var w = SplitWitness(
            timeNs: 0, rotation: 1, clusterId: 1, count: 21, matchesObservation: true,
            reconstructedMean: [0, 0])
        XCTAssertNil(w.span(from: a, to: b))
        w.members = (0...20).map { .init(xyz: [0, Double($0) + 2, 0]) }
        let span = try XCTUnwrap(w.span(from: a, to: b))
        XCTAssertEqual(span.rear, 1)
        XCTAssertEqual(span.front, 19)
        XCTAssertEqual(span.side, 1)
        XCTAssertNil(w.span(from: a, to: a))
        w.members?[0] = .init(xyz: [0])
        XCTAssertNil(w.span(from: a, to: b))
        w.members?.removeLast()
        XCTAssertNil(w.span(from: a, to: b))
        let data = Data(
            #"{"method":"partial","reason":"nearby_track","original_error_m":1.51,"visibility":{"nearest":2.91,"neighbour":"28c","step_m":0.82,"follow_m":2.1}}"#
                .utf8)
        let shadow = try JSONDecoder().decode(SplitAudit.Shadow.self, from: data)
        XCTAssertEqual(shadow.visibility?.neighbour, "28c")
        XCTAssertEqual(shadow.visibility?.nearest, 2.91)
        XCTAssertEqual(shadow.visibility?.step, 0.82)
        XCTAssertEqual(shadow.visibility?.follow, 2.1)
    }

    func testDelayedErrorsKeepTheBirthComparison() throws {
        let data = Data(
            #"{"method":"delayed","reason":"delayed_motion","original_error_m":2.2,"visibility":{"step_m":1.7},"delay":{"wait_rotations":2,"elapsed_s":0.2,"forward_m":[1.6,1.2],"reverse_m":[1.5,1.1],"follow_m":0.4}}"#
                .utf8)
        let shadow = try JSONDecoder().decode(SplitAudit.Shadow.self, from: data)
        XCTAssertEqual(shadow.visibility?.step, 1.7)
        XCTAssertEqual(shadow.delay?.wait, 2)
        XCTAssertEqual(shadow.delay?.elapsed, 0.2)
        XCTAssertEqual(shadow.delay?.forward, [1.6, 1.2])
        XCTAssertEqual(shadow.delay?.reverse, [1.5, 1.1])
        XCTAssertEqual(shadow.delay?.follow, 0.4)
        XCTAssertNil(shadow.surface)
    }

    func testSurfacePreservesOriginalDelayAndMissingMeasurements() throws {
        let text = """
            {"method":"surface","reason":"surface_support","original_error_m":2.2,
             "delay":{"wait_rotations":1,"elapsed_s":0.1,"forward_m":[1,2],"reverse_m":[3,4],"follow_m":0.5},
             "surface":{"end":"front","min_abs_cosine":0.109,"end_counts":[19,12,7,10,13,11],
             "min_width_m":0.35,"min_height_m":0.3}}
            """
        let decoder = JSONDecoder()
        let shadow = try decoder.decode(SplitAudit.Shadow.self, from: Data(text.utf8))
        let encoded = try JSONEncoder().encode(shadow)
        let row = try decoder.decode(SplitAudit.Shadow.self, from: encoded)
        XCTAssertEqual(row.delay?.reverse, [3, 4])
        let surface = try XCTUnwrap(row.surface)
        XCTAssertEqual(surface.end, "front")
        XCTAssertEqual(surface.counts, [19, 12, 7, 10, 13, 11])
        XCTAssertEqual(surface.cosine, 0.109)
        XCTAssertEqual(surface.width, 0.35)
        XCTAssertEqual(surface.height, 0.3)
        XCTAssertNil(surface.drift)
        XCTAssertNil(surface.errors)
    }

    func testFaceErrorsRetainOriginalMotionFailure() throws {
        let text = """
            {"method":"face","reason":"would_link","original_error_m":1.55,"reverse_error_m":1.35,
            "face":{"side":"trailing","forward_m":0.19,"reverse_m":0.22,"drift_m":0.08}}
            """
        let shadow = try JSONDecoder().decode(SplitAudit.Shadow.self, from: Data(text.utf8))
        XCTAssertEqual(shadow.original, 1.55)
        XCTAssertEqual(shadow.reverse, 1.35)
        XCTAssertEqual(shadow.face?.side, "trailing")
        XCTAssertEqual(shadow.face?.forward, 0.19)
        XCTAssertEqual(shadow.face?.reverse, 0.22)
        XCTAssertEqual(shadow.face?.drift, 0.08)
    }

    func testCompetitorWithholdsProposalAndPreservesOriginalDecision() throws {
        let json = """
            {"from":"1","to":"2","at_s":0.7,"gap_s":0.2,"distance_m":2,"decision":"too_far",
             "shadow":{"reason":"would_link","original_error_m":4.3},
             "competitor":{"id":"3","side":"approach","min_separation_m":3,"original_error_m":4.3,"alternative_error_m":0.5}}
            """
        let decision = try JSONDecoder().decode(SplitAudit.Decision.self, from: Data(json.utf8))
        var row = try XCTUnwrap(
            SplitScan.candidates(
                [fragment("a", 0, 0), fragment("b", 7, 7)], start: 0, audit: audit("linked")
            ).rows.first)
        XCTAssertFalse(SplitFilter.competitors.includes(row))
        row.decision = decision
        XCTAssertTrue(SplitFilter.competitors.includes(row))
        XCTAssertFalse(SplitFilter.proposed.includes(row))
        XCTAssertEqual(row.reason, "too_far")
        XCTAssertEqual(row.decision?.competitor?.id, "3")
        XCTAssertEqual(row.decision?.competitor?.alternative, 0.5)
    }

    func testShadowPreservesBaselineDecision() throws {
        let json = """
            {"from":"1","to":"2","at_s":0.7,"gap_s":0.2,"distance_m":2,"decision":"too_far",
             "shadow":{"reason":"would_link","original_error_m":4.3,"settled_error_m":1.2,"lateral_error_m":0.5,"birth_area_fraction":0.2,"early_progress_ratio":-0.1}}
            """
        let decision = try JSONDecoder().decode(SplitAudit.Decision.self, from: Data(json.utf8))
        var row = try XCTUnwrap(
            SplitScan.candidates(
                [fragment("a", 0, 0), fragment("b", 7, 7)], start: 0, audit: audit("too_far")
            ).rows.first)
        XCTAssertFalse(SplitFilter.proposed.includes(row))
        row.decision = decision
        XCTAssertEqual(row.decision?.shadow?.settled, 1.2)
        XCTAssertEqual(row.decision?.shadow?.area, 0.2)
        XCTAssertEqual(row.decision?.shadow?.progress, -0.1)
        XCTAssertTrue(SplitFilter.proposed.includes(row))
        XCTAssertTrue(SplitFilter.refused.includes(row))
        XCTAssertFalse(SplitFilter.linked.includes(row))
        let base = audit(nil)
        let report = SplitAudit(
            method: base.method, intersection: base.intersection, header: base.header,
            raw: base.raw, passages: [], candidates: [decision],
            projections: [
                .init(
                    ids: ["0", "1", "2"], startS: 0, endS: 1.2, cohort: "car", movement: "straight",
                    signedDegrees: 3)
            ])
        let projected = try SplitScan.candidates(
            [fragment("a", 0, 0), fragment("b", 7, 7)], start: 0, audit: report)
        XCTAssertTrue(projected.rows.first?.projection?.contains("0 → 1 → 2") == true)
    }

    func testEmptyGoAuditStillRequiresCandidateKey() throws {
        let json = """
            {"method":"intersection_v1","intersection":{"X":0,"Y":0,"Radius":13},
            "header":{"start_ns":"0","source_vrlog_sha256":"a","frame_stride":1,
            "trail_estimator":"cv_kf_v1/online"},"raw":null,"passages":null,"candidates":null}
            """
        let decoder = JSONDecoder()
        let audit = try decoder.decode(SplitAudit.self, from: Data(json.utf8))
        XCTAssertTrue(audit.raw.isEmpty && audit.passages.isEmpty && audit.candidates.isEmpty)
        let missing = json.replacingOccurrences(of: "candidates", with: "other")
        XCTAssertThrowsError(try decoder.decode(SplitAudit.self, from: Data(missing.utf8)))
    }

    func testNativeHandoffPreservesObservedGapAndSeparatesAuditDecisions() throws {
        var a = fragment("a", 0, 0)
        a.end = 900_000_000
        let b = fragment("b", 7, 7)
        func row(_ report: SplitAudit?) throws -> SplitCase {
            try XCTUnwrap(
                SplitScan.candidates([b, a], start: 0, audit: report).rows.first {
                    $0.before.id == "a"
                })
        }
        let raw = try row(nil)
        XCTAssertEqual(raw.reason, "no_report")
        XCTAssertTrue(SplitFilter.priority.includes(raw))
        XCTAssertEqual(raw.gap, 0.2, accuracy: 0.00001)
        XCTAssertEqual(raw.residual, 0, accuracy: 0.00001)
        XCTAssertEqual(raw.cosines, [1, 1, 1])
        XCTAssertEqual(raw.before.tail.count, 4)
        XCTAssertEqual(raw.after.head.count, 6)
        XCTAssertTrue(try SplitFilter.missed.includes(row(audit(nil))))
        XCTAssertTrue(try SplitFilter.refused.includes(row(audit("too_far"))))
        XCTAssertTrue(try SplitFilter.linked.includes(row(audit("linked"))))
        let collision = try SplitScan.candidates(
            [a, b, fragment("c", 7, 7)], start: 0, audit: audit("linked"))
        XCTAssertEqual(collision.unbound, 1)
        XCTAssertEqual(
            collision.rows.filter { $0.before.id == "a" }.map(\.reason),
            ["ambiguous_binding", "ambiguous_binding"])
        let requests = try SplitWitness.requests(for: [raw, raw])
        let objects = try JSONSerialization.jsonObject(with: Data(requests.utf8)) as? [Any]
        XCTAssertEqual(objects?.count, 10)
    }

    func testDirectionChecksAndWindows() throws {
        let end = fragment("a", 0, 0)
        let result = try SplitScan.candidates(
            [
                end, fragment("behind", 6, 3), fragment("late", 36, 6), fragment("far", 7, 20),
                fragment("overlap", 4, 3),
            ], start: 0, audit: nil)
        let rows = result.rows.filter { $0.before.id == "a" }
        XCTAssertEqual(rows.map(\.after.id), ["overlap", "behind", "far"])
        XCTAssertEqual(rows.last?.reason, "no_report")
        XCTAssertFalse(SplitFilter.priority.includes(rows[0]))
        XCTAssertFalse(SplitFilter.priority.includes(rows[2]))
        XCTAssertEqual(rows[1].cosines, [-1, -1, 1])
        var interrupted = fragment("missed", 0, 0)
        interrupted.append(
            .init(
                time: 2_000_000_000, x: 20, y: 0, vx: 10, vy: 0, cluster: nil, meanX: nil,
                meanY: nil))
        XCTAssertNil(interrupted.exitChord)
    }

    func testNoWitnessForAmbiguousClusterDifferentRotationOrWrongCentre() throws {
        let point = try XCTUnwrap(fragment("a", 0, 0).head.first)
        func check(_ mean: Double = 0, _ matched: Bool = true) -> SplitWitness {
            .init(
                timeNs: 0, rotation: 1, clusterId: 1, count: 62, matchesObservation: matched,
                reconstructedMean: [mean, 0])
        }
        XCTAssertEqual(SplitWitness.count([check()], at: point, rotation: 1), 62)
        for rows in [[], [check(), check()], [check(1)], [check(0, false)]] {
            XCTAssertNil(SplitWitness.count(rows, at: point, rotation: 1))
        }
        XCTAssertNil(SplitWitness.count([check()], at: point, rotation: 2))
    }

    func testCandidateRequiresUniqueObservedSamplesOnBothSides() {
        func detail(_ ids: [String?]) -> SplitDetail {
            .init(
                samples: ids.map { id in
                    .init(
                        source: "A", rotation: 1, time: 0, cluster: nil, returns: nil,
                        reconstructed: false, nis: nil, length: 3, width: 2, height: 1, x: 0, y: 0,
                        vx: 1, vy: 0, bID: id, issue: nil)
                }, boundary: 2, compared: true)
        }
        XCTAssertTrue(detail(["a", "a", "b", "b"]).outcome.contains("two nearby"))
        XCTAssertTrue(detail(["a", "a", "a", "a"]).outcome.contains("one nearby"))
        for ids in [["a", "b", "b", "b"], ["a", nil, "a", "a"], ["a", "a", "a"]] {
            XCTAssertTrue(detail(ids).outcome.contains("unresolved"))
        }
    }

    func testFullMarinaHandoffs() async throws {
        let env = ProcessInfo.processInfo.environment
        guard let a = env["VV_MARINA_A"], let b = env["VV_MARINA_B"],
            let dir = env["VV_MARINA_REPORTS"]
        else {
            throw XCTSkip("Requires the two retained full-rate Marina recordings and local reports")
        }
        func scan(_ path: String, _ file: String) throws -> SplitScan {
            let url = URL(fileURLWithPath: path)
            let recording = try ComparisonRecording(directory: url)
            return try SplitScan.read(
                directory: url, headerSHA: recording.headerSHA,
                report: URL(fileURLWithPath: dir + "/" + file))
        }
        XCTAssertThrowsError(try scan(a, "shadow.json"))
        let base = try scan(a, "bumper.json")
        let other = try scan(b, "shadow.json")
        XCTAssertEqual(base.unbound, 4)
        let queue = base.cases.filter(SplitFilter.priority.includes)
        XCTAssertEqual(queue.count, 26)
        XCTAssertEqual(queue.filter(SplitFilter.linked.includes).count, 8)
        let counts = try SplitWitness.read(URL(fileURLWithPath: dir + "/vv-priority.ndjson"))
        var drops = 0
        var pairs = Set<String>()
        for item in queue {
            let detail = try await base.recording.splitDetail(
                item, comparedTo: other.recording, witnesses: counts)
            XCTAssertTrue(detail.samples.allSatisfy { $0.reconstructed && $0.returns != nil })
            if detail.showsReturnDrop { drops += 1 }
            XCTAssertTrue(detail.outcome.contains("two nearby"))
            if item.reason == "not_screened" {
                XCTAssertGreaterThan(try XCTUnwrap(item.centreDistance), 26)
            }
            XCTAssertEqual(item.reason, detail.decision(in: other))
            if let decision = item.decision {
                let pair = decision.from + "-" + decision.to
                pairs.insert(pair)
                if pair == "10-1s" || pair == "55-5n" {
                    let expected: [Int32?] =
                        pair == "10-1s" ? [563, 417, 195, 22] : [232, 214, 165, 68]
                    XCTAssertEqual(detail.samples.prefix(4).map(\.returns), expected)
                    let bare = try await base.recording.splitDetail(item, comparedTo: nil)
                    XCTAssertNil(bare.returnLoss)
                    XCTAssertGreaterThan(try XCTUnwrap(detail.returnLoss), 0.7)
                    XCTAssertGreaterThan(try XCTUnwrap(detail.recovery), 3)
                    XCTAssertNil(bare.samples[3].returns)
                    XCTAssertNil(bare.samples[3].bID)
                }
            }
        }
        XCTAssertEqual(drops, 13)
        XCTAssertTrue(
            pairs.isSuperset(of: ["10-1s", "55-5n", "47-4u", "pk-pn", "nm-o8", "nm-o9", "17b-17u"]))
    }

    @MainActor func testBrowserLoadsAndClearsReviewOnReplayChange() async throws {
        let browser = RunComparison()
        browser.scanSplits()
        XCTAssertNotNil(browser.splitError)
        let env = ProcessInfo.processInfo.environment
        guard let path = env["VV_MARINA_A"], let dir = env["VV_MARINA_REPORTS"] else {
            throw XCTSkip("Requires retained Marina reports")
        }
        let source = try ComparisonRecording(directory: URL(fileURLWithPath: path))
        let info = PlaybackInfo(
            recordingPath: path, recordingHeaderSHA256: source.headerSHA, sourceMode: .vrlog)
        browser.receive(FrameBundle(playbackInfo: info))
        browser.scanSplits(report: URL(fileURLWithPath: dir + "/bumper.json"))
        for _ in 0..<1200 where browser.loadingSplits {
            try await Task.sleep(for: .milliseconds(50))
        }
        let item = try XCTUnwrap(
            browser.splitScan?.cases.first { $0.decision?.from == "10" && $0.decision?.to == "1s" })
        browser.inspectSplit(item)
        browser.loadSplitWitnesses(URL(fileURLWithPath: dir + "/vv-priority.ndjson"))
        for _ in 0..<1200 where browser.splitDetail == nil && browser.splitError == nil {
            try await Task.sleep(for: .milliseconds(50))
        }
        XCTAssertNil(browser.splitError)
        XCTAssertTrue(browser.splitDrops?.contains(item.id) == true)
        XCTAssertTrue(browser.splitDetail?.showsReturnDrop == true)
        browser.scanSplits()
        browser.receive(FrameBundle())
        XCTAssertNil(browser.splitScan)
        XCTAssertNil(browser.splitSelection)
        XCTAssertNil(browser.splitDetail)
        XCTAssertNil(browser.splitDrops)
        XCTAssertFalse(browser.loadingSplits)
    }
}
