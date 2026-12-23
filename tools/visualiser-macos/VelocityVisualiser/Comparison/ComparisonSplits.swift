import Foundation

// Compact display keys are local to a scene. Resolve them from the observed
// lifetime and handoff distance only after checking the source fingerprint.
struct SplitAudit: Decodable, Sendable {
    struct Header: Decodable, Equatable, Sendable {
        private enum CodingKeys: String, CodingKey {
            case startNs = "start_ns"
            case sourceVrlogSha256 = "source_vrlog_sha256"
            case frameStride = "frame_stride"
            case trailEstimator = "trail_estimator"
        }

        let startNs: String
        let sourceVrlogSha256: String
        let frameStride: Int
        let trailEstimator: String
    }
    struct Shadow: Codable, Sendable {
        struct Face: Codable, Sendable {
            private enum CodingKeys: String, CodingKey {
                case side
                case drift = "drift_m"
                case forward = "forward_m"
                case reverse = "reverse_m"
            }
            let side: String
            let drift, forward, reverse: Double
        }
        var face: Face? = nil
        struct Visibility: Codable, Sendable {
            private enum CodingKeys: String, CodingKey {
                case neighbour, nearest, loss
                case growth = "growth_m"
                case lateral = "lateral_m"
                case step = "step_m"
                case forward = "forward_m"
                case reverse = "reverse_m"
                case follow = "follow_m"
            }
            let neighbour: String?
            let nearest, loss, growth, lateral, step, forward, reverse, follow: Double?
        }
        var visibility: Visibility? = nil
        struct Delay: Codable, Sendable {
            private enum CodingKeys: String, CodingKey {
                case wait = "wait_rotations"
                case elapsed = "elapsed_s"
                case forward = "forward_m"
                case reverse = "reverse_m"
                case follow = "follow_m"
            }
            let wait: Int
            let elapsed, follow: Double
            let forward, reverse: [Double]
        }
        var delay: Delay? = nil
        struct Surface: Codable, Sendable {
            private enum CodingKeys: String, CodingKey {
                case end, errors
                case cosine = "min_abs_cosine"
                case counts = "end_counts"
                case width = "min_width_m"
                case height = "min_height_m"
                case drift = "lateral_drift_m"
            }
            let end: String
            let cosine: Double
            let counts: [Int]
            let width, height, drift: Double?
            let errors: Delay?
        }
        var surface: Surface? = nil
        private enum CodingKeys: String, CodingKey {
            case reason, method, face, visibility, delay, surface
            case reverse = "reverse_error_m"
            case bend = "bend_deg"
            case radius = "radius_m"
            case original = "original_error_m"
            case settled = "settled_error_m"
            case lateral = "lateral_error_m"
            case area = "birth_area_fraction"
            case progress = "early_progress_ratio"
        }
        let reason: String
        let method: String?
        let reverse, bend, radius: Double?
        let original: Double
        let settled, lateral, area, progress: Double?
    }
    struct Competitor: Codable, Sendable {
        private enum CodingKeys: String, CodingKey {
            case id, side
            case separation = "min_separation_m"
            case original = "original_error_m"
            case alternative = "alternative_error_m"
        }
        let id, side: String
        let separation, original, alternative: Double
    }
    struct Decision: Decodable, Sendable {
        private enum CodingKeys: String, CodingKey {
            case from, to, decision, shadow, competitor
            case atS = "at_s"
            case gapS = "gap_s"
            case distanceM = "distance_m"
        }

        let from, to, decision: String
        let atS, gapS, distanceM: Double
        var shadow: Shadow? = nil
        var competitor: Competitor? = nil
    }
    struct Raw: Decodable, Sendable, Equatable {
        private enum CodingKeys: String, CodingKey {
            case ids
            case startS = "start_s"
            case endS = "end_s"
            case cohort, movement
            case signedDegrees = "signed_degrees"
        }

        let ids: [String]
        let startS, endS: Double
        let cohort, movement: String
        let signedDegrees: Double?
        var label: String {
            cohort + " · " + movement + (signedDegrees.map { String(format: " %+.1f°", $0) } ?? "")
        }
    }
    struct Junction: Decodable, Sendable, Equatable {
        private enum CodingKeys: String, CodingKey {
            case x = "X"
            case y = "Y"
            case radius = "Radius"
        }
        let x, y, radius: Double
    }
    let method: String
    let intersection: Junction
    let header: Header
    let raw, passages: [Raw]
    let candidates: [Decision]
    var projections: [Raw] = []
    var arm: String? = nil

    static func open(_ url: URL, recording: ComparisonRecording) throws -> Self {
        let scope = url.startAccessingSecurityScopedResource()
        defer { if scope { url.stopAccessingSecurityScopedResource() } }
        let values = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
        guard values.isRegularFile == true, let size = values.fileSize, size <= 32 << 20 else {
            throw ComparisonRecording.ReadError.invalidFile
        }
        let report = try JSONDecoder().decode(Self.self, from: Data(contentsOf: url))
        guard report.intersection.radius > 0, report.method == "intersection_v1",
            report.header.frameStride == 1, report.header.trailEstimator == "cv_kf_v1/online",
            report.header.sourceVrlogSha256 == recording.sceneFingerprint,
            report.header.startNs == String(recording.info.startNanos)
        else { throw SplitIssue.wrongAudit }
        return report
    }
}

extension SplitAudit {
    // Go emits null for empty slices. Require the keys so a truncated
    // report cannot turn missing decisions into apparent rejections.
    private enum Keys: String, CodingKey {
        case arm, method, intersection, header, raw, passages, candidates
        case projections = "shadow_passages"
    }
    init(from decoder: Decoder) throws {
        let box = try decoder.container(keyedBy: Keys.self)
        method = try box.decode(String.self, forKey: .method)
        arm = try box.decodeIfPresent(String.self, forKey: .arm)
        intersection = try box.decode(Junction.self, forKey: .intersection)
        header = try box.decode(Header.self, forKey: .header)
        raw = try box.decode([Raw]?.self, forKey: .raw) ?? []
        passages = try box.decode([Raw]?.self, forKey: .passages) ?? []
        projections = try box.decodeIfPresent([Raw].self, forKey: .projections) ?? []
        candidates = try box.decode([Decision]?.self, forKey: .candidates) ?? []
    }
}

enum SplitIssue: LocalizedError {
    case wrongAudit, noEvidence, mismatchedState
    var errorDescription: String? {
        switch self {
        case .wrongAudit: return "Choose a full-rate online movement report for this VRLOG."
        case .noEvidence:
            return
                "No observed filter states found. Open the local A recording with its filter sidecar."
        case .mismatchedState: return "The filter observations do not match the indexed recording."
        }
    }
}

struct SplitObservation: Sendable {
    let time: Int64
    let x, y, vx, vy: Double
    let cluster: Int64?
    let meanX, meanY: Double?
    var nis: Double? = nil

    func distance(to b: Self) -> Double { hypot(b.x - x, b.y - y) }
}

struct SplitFragment: Sendable {
    let id: String
    var head: [SplitObservation] = []
    var tail: [SplitObservation] = []
    var end: Int64 = 0
    var observations = 0

    // Keep a bounded history for the directional gate. A missing chord is
    // unknown, including when a stopped object exceeds this history.
    private(set) var entryChord: SplitObservation?
    private var history: [SplitObservation] = []

    init(id: String) { self.id = id }
    var exitChord: SplitObservation? {
        guard let last = tail.last else { return nil }
        return history.reversed().first { $0.distance(to: last) >= 3 }
    }

    mutating func append(_ point: SplitObservation) {
        if let last = tail.last, point.time - last.time > 850_000_000 { history.removeAll() }
        if entryChord == nil, history.count == observations, let first = head.first,
            first.distance(to: point) >= 3
        {
            entryChord = point
        }
        history.append(point)
        if history.count > 64 { history.removeFirst() }
        if head.count < 6 { head.append(point) }
        tail.append(point)
        if tail.count > 4 { tail.removeFirst() }
        observations += 1
        end = point.time
    }
}

struct SplitCase: Identifiable, Sendable {
    let before, after: SplitFragment
    let last, first: SplitObservation
    var decision: SplitAudit.Decision?
    var movement: String?
    var projection: String?
    var junction: SplitAudit.Junction?
    var centreDistance: Double? { junction.map { hypot($0.x - last.x, $0.y - last.y) } }
    // Order matches passageDecision in L5. Compute on native states,
    // independently of the audit (which uses rounded scene coordinates).
    var cosines: [Double?] {
        func cosine(
            _ p: SplitObservation?, _ q: SplitObservation, _ r: SplitObservation,
            _ s: SplitObservation?
        ) -> Double? {
            guard let p, let s else { return nil }
            let norm = p.distance(to: q) * r.distance(to: s)
            guard norm > 0 else { return nil }
            return ((q.x - p.x) * (s.x - r.x) + (q.y - p.y) * (s.y - r.y)) / norm
        }
        return [
            cosine(before.exitChord, last, last, first),
            cosine(last, first, first, after.entryChord),
            cosine(before.exitChord, last, first, after.entryChord),
        ]
    }
    var unresolved = false
    var audited = false
    var id: String { before.id + "→" + after.id }
    var gap: Double { Double(first.time - last.time) / 1e9 }
    var separation: Double { last.distance(to: first) }
    var residual: Double {
        hypot(first.x - last.x - last.vx * gap, first.y - last.y - last.vy * gap)
    }
    var substantive: Bool {
        guard let a = before.head.first, let b = after.tail.last else { return false }
        return before.observations >= 6 && after.observations >= 6 && a.distance(to: last) >= 3
            && first.distance(to: b) >= 3
    }
    var reason: String {
        decision?.decision
            ?? (!audited ? "no_report" : unresolved ? "ambiguous_binding" : "not_screened")
    }
    var explanation: String {
        switch reason {
        case "not_screened":
            if let centreDistance, let junction, centreDistance > 2 * junction.radius {
                return String(
                    format: "Ending %.1f m from centre, beyond the %.1f m search radius.",
                    centreDistance, 2 * junction.radius)
            }
            return "No offline decision. Check the search envelope and both observed legs."
        case "no_report": return "Load the movement report to see the offline decision."
        case "linked": return "Offline link only. Check both identities against the returns."
        case "too_far":
            return "Prediction misses by more than one body length. Inspect visible-face changes."
        case "weak_body":
            return "Check for six observations and car-sized median dimensions on each side."
        case "different_body": return "Compare length, width and height before and after the break."
        case "direction":
            return "Check the 3 m path chords against each other and the gap direction."
        case "ambiguous":
            return "Multiple eligible neighbours. Inspect the other births and endings."
        case "outside_coast": return "The gap exceeds 0.8 s or the old identity has expired."
        case "observed_overlap":
            return "Both fragments have overlapping observation spans. Inspect duplicate boxes."
        case "ambiguous_binding":
            return "Report keys cannot be tied uniquely to these native observations."
        default: return "Check the junction boundary and search envelope in the movement audit."
        }
    }
}

struct SplitScan: Sendable {
    let recording: ComparisonRecording
    let cases: [SplitCase]
    let hasAudit: Bool
    let unbound: Int

    private struct Row: Decodable {
        struct Step: Decodable {
            struct Measurement: Decodable {
                let c: Int64?
                let x, y, nis: Double?
            }
            let id: String
            let ob: Bool?
            let po: [Double]?
            let o: Measurement?
        }
        let t: Int64
        let s: [Step]?
    }

    static func read(directory: URL, headerSHA: String, report: URL?) throws -> Self {
        let recording = try ComparisonRecording(directory: directory)
        guard recording.headerSHA == headerSHA else {
            throw ComparisonEvidence.ReadError.wrongRecording
        }
        let audit = try report.map { try SplitAudit.open($0, recording: recording) }
        var tracks: [String: SplitFragment] = [:]
        var previous: Int64 = 0
        let decoder = JSONDecoder()
        _ = try ComparisonEvidence.read(directory: directory, matching: headerSHA) { data in
            let row = try decoder.decode(Row.self, from: data)
            guard row.t > previous else { throw ComparisonEvidence.ReadError.invalidSidecar }
            previous = row.t
            for step in row.s ?? [] {
                guard !step.id.isEmpty, tracks[step.id]?.end != row.t else {
                    throw ComparisonEvidence.ReadError.invalidSidecar
                }
                guard step.ob == true else {
                    tracks[step.id]?.end = row.t
                    continue
                }
                guard let p = step.po, p.count >= 4, p.prefix(4).allSatisfy(\.isFinite) else {
                    throw ComparisonEvidence.ReadError.invalidSidecar
                }
                tracks[step.id, default: SplitFragment(id: step.id)].append(
                    SplitObservation(
                        time: row.t, x: p[0], y: p[1], vx: p[2], vy: p[3], cluster: step.o?.c,
                        meanX: step.o?.x, meanY: step.o?.y, nis: step.o?.nis))
                guard tracks.count <= 100_000 else {
                    throw ComparisonEvidence.ReadError.invalidSidecar
                }
            }
        }
        guard !tracks.isEmpty else { throw SplitIssue.noEvidence }
        let result = try candidates(
            Array(tracks.values), start: recording.info.startNanos, audit: audit)
        return Self(
            recording: recording, cases: result.rows, hasAudit: audit != nil,
            unbound: result.unbound)
    }

    static func candidates(
        _ tracks: [SplitFragment], start: Int64, audit: SplitAudit?
    ) throws -> (rows: [SplitCase], unbound: Int) {
        guard start >= 0 else { throw SplitIssue.mismatchedState }
        func key(_ time: Int64) -> Int64 { (time - start) / 1000 }
        let order = tracks.filter { !$0.head.isEmpty && !$0.tail.isEmpty }.sorted {
            ($0.head[0].time, $0.id) < ($1.head[0].time, $1.id)
        }
        let endings = order.sorted { ($0.tail.last!.time, $0.id) < ($1.tail.last!.time, $1.id) }
        // Exact microsecond bins follow the scene exporter's truncation.
        struct Lifetime: Hashable { let birth, end: Int64 }
        var ids: [Lifetime: [String]] = [:]
        var decisions: [String: [SplitAudit.Decision]] = [:]
        var movements: [String: String] = [:]
        var projections: [String: String] = [:]
        var raw: [String: String] = [:]
        if let audit {
            for r in audit.raw {
                guard r.ids.count == 1, let a = Int64(exactly: (r.startS * 1e6).rounded()),
                    let b = Int64(exactly: (r.endS * 1e6).rounded())
                else { throw SplitIssue.wrongAudit }
                ids[Lifetime(birth: a, end: b), default: []].append(r.ids[0])
                raw[r.ids[0]] = r.label
            }
            for passage in audit.passages {
                for (from, to) in zip(passage.ids, passage.ids.dropFirst()) {
                    movements[from + "→" + to] = passage.label
                }
            }
            for m in audit.projections {
                for (from, to) in zip(m.ids, m.ids.dropFirst()) {
                    projections[from + "→" + to] = m.ids.joined(separator: " → ") + " · " + m.label
                }
            }
            decisions = Dictionary(grouping: audit.candidates, by: \.from)
        }
        func keys(_ track: SplitFragment) -> [String] {
            ids[Lifetime(birth: key(track.head[0].time), end: key(track.tail.last!.time))] ?? []
        }
        var rows: [SplitCase] = []
        var firstIndex = 0
        var examined = 0
        var bindings: [String: [Int]] = [:]
        for a in endings {
            try Task.checkCancellation()
            let last = a.tail.last!
            while firstIndex < order.count
                && order[firstIndex].head[0].time - last.time < -1_000_001_000
            { firstIndex += 1 }
            let options = keys(a).flatMap { decisions[$0] ?? [] }
            for b in order[firstIndex...] {
                let first = b.head[0]
                if first.time - last.time > 3_000_001_000 { break }
                examined += 1
                guard examined <= 5_000_000 else {
                    throw ComparisonEvidence.ReadError.invalidSidecar
                }
                guard a.id != b.id else { continue }
                var item = SplitCase(
                    before: a, after: b, last: last, first: first, junction: audit?.intersection,
                    audited: audit != nil)
                // Include paths outside the offline classifier's centre, size and direction gates.
                let possible = item.separation <= 6.1 + hypot(last.vx, last.vy) * abs(item.gap)
                guard possible || (item.substantive && item.separation <= 15) else { continue }
                if audit != nil {
                    let destinations = keys(b)
                    let matches = options.filter {
                        destinations.contains($0.to) && abs($0.distanceM - item.separation) <= 0.015
                            && abs($0.atS * 1e6 - Double(key(first.time))) < 0.5
                            && abs($0.gapS * 1e6 - Double(key(first.time) - key(last.time))) < 0.5
                    }
                    if matches.count == 1, let match = matches.first {
                        item.decision = match
                        if match.competitor == nil, match.shadow?.reason == "would_link" {
                            item.projection = projections[match.from + "→" + match.to]
                        }
                        item.movement =
                            movements[match.from + "→" + match.to]
                            ?? [raw[match.from], raw[match.to]].compactMap { $0 }.joined(
                                separator: " → ")
                        bindings[match.from + "→" + match.to, default: []].append(rows.count)
                    } else if !matches.isEmpty || destinations.count != 1 || keys(a).count != 1
                        || options.contains(where: { destinations.contains($0.to) })
                    {
                        item.unresolved = true
                    }
                }
                guard rows.count < 100_000 else {
                    throw ComparisonEvidence.ReadError.invalidSidecar
                }
                rows.append(item)
            }
        }
        for indices in bindings.values where indices.count > 1 {
            for i in indices {
                rows[i].decision = nil
                rows[i].movement = nil
                rows[i].projection = nil
                rows[i].unresolved = true
            }
        }
        let unbound = (audit?.candidates.count ?? 0) - rows.filter { $0.decision != nil }.count
        return (rows.sorted { ($0.first.time, $0.id) < ($1.first.time, $1.id) }, unbound)
    }
}

struct SplitWitness: Decodable, Sendable {
    struct Member: Decodable, Sendable { let xyz: [Double] }
    var members: [Member]? = nil
    struct Span: Encodable, Sendable { let rear, front, side: Double }

    // Use one axis for the whole ten-scan window. The moving cluster mean
    // is not a fixed point on the body. Keep the actual support separate.
    func span(from a: SplitObservation, to b: SplitObservation) -> Span? {
        let length = a.distance(to: b)
        guard length >= 1, let members, members.count == Int(count), count >= 20,
            members.allSatisfy({ $0.xyz.count == 3 && $0.xyz.allSatisfy(\.isFinite) })
        else { return nil }
        let u = (b.x - a.x) / length
        let v = (b.y - a.y) / length
        var along = [Double]()
        var across = [Double]()
        for m in members {
            let x = m.xyz[0] - a.x
            let y = m.xyz[1] - a.y
            along.append(u * x + v * y)
            across.append(u * y - v * x)
        }
        along.sort()
        across.sort()
        let n = along.count - 1
        return Span(rear: along[n / 20], front: along[n * 19 / 20], side: across[n / 2])
    }
    private enum CodingKeys: String, CodingKey {
        case members
        case timeNs = "time_ns"
        case rotation
        case clusterId = "cluster_id"
        case count
        case matchesObservation = "matches_observation"
        case reconstructedMean = "reconstructed_mean"
    }

    let timeNs: Int64
    let rotation: UInt64
    let clusterId: Int64
    let count: Int32
    let matchesObservation: Bool
    let reconstructedMean: [Double]

    static func read(_ url: URL) throws -> [Int64: [Self]] {
        let scope = url.startAccessingSecurityScopedResource()
        defer { if scope { url.stopAccessingSecurityScopedResource() } }
        let limit = 64 << 20
        let values = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
        guard values.isRegularFile == true, let size = values.fileSize, size > 0, size <= limit
        else { throw ComparisonRecording.ReadError.invalidFile }
        let decoder = JSONDecoder()
        let file = try Data(contentsOf: url, options: .mappedIfSafe)
        var results: [Int64: [Self]] = [:]
        for row in file.split(separator: 10) {
            try Task.checkCancellation()
            let witness = try decoder.decode(Self.self, from: row)
            results[witness.timeNs, default: []].append(witness)
        }
        return results
    }

    static func count(_ candidates: [Self], at point: SplitObservation, rotation: UInt64) -> Int32?
    {
        let matches = candidates.filter {
            $0.timeNs == point.time && $0.rotation == rotation && $0.clusterId == point.cluster
        }
        guard matches.count == 1, let row = matches.first, row.matchesObservation, row.count > 0,
            row.reconstructedMean.count == 2, let x = point.meanX, let y = point.meanY,
            hypot(x - row.reconstructedMean[0], y - row.reconstructedMean[1]) <= 0.001
        else { return nil }
        return row.count
    }

    static func requests(for cases: [SplitCase]) throws -> String {
        struct Request: Encodable, Hashable {
            private enum CodingKeys: String, CodingKey {
                case timeNs = "time_ns"
                case clusterId = "cluster_id"
                case measurement
            }

            let timeNs, clusterId: Int64
            let measurement: [Double]
        }
        var seen = Set<Request>()
        var requests: [Request] = []
        for item in cases {
            for point in item.before.tail + item.after.head {
                guard let id = point.cluster, let x = point.meanX, let y = point.meanY else {
                    continue
                }
                let r = Request(timeNs: point.time, clusterId: id, measurement: [x, y])
                if seen.insert(r).inserted { requests.append(r) }
            }
        }
        return String(decoding: try JSONEncoder().encode(requests), as: UTF8.self)
    }
}

enum SplitFilter: String, CaseIterable {
    case priority = "Priority"
    case proposed = "Shadow proposals"
    case competitors = "Competitor vetoes"
    case refused = "Rejected"
    case linked = "Linked"
    case missed = "Outside audit"
    case all = "All pairs"

    func includes(_ item: SplitCase) -> Bool {
        switch self {
        case .priority:
            return item.reason == "linked" || item.reason == "ambiguous"
                || (item.substantive && item.gap > 0 && item.gap <= 1 && item.residual <= 6)
        case .proposed:
            return item.decision?.shadow?.reason == "would_link" && item.decision?.competitor == nil
        case .competitors: return item.decision?.competitor != nil
        case .refused: return item.decision != nil && item.reason != "linked"
        case .linked: return item.reason == "linked"
        case .missed: return item.reason == "not_screened"
        case .all: return true
        }
    }
}

// All arms must describe the same frames, fragments and baseline edges.
// This permits one native binding pass even on large filter records.
extension SplitAudit {
    static let studyArms = ["baseline", "recovery_competitor", "body", "curve"]
    func validateStudyArm(_ other: Self, named expected: String) throws {
        guard arm == "baseline", other.arm == expected, header == other.header,
            intersection == other.intersection, raw == other.raw, passages == other.passages,
            candidates.count == other.candidates.count,
            zip(candidates, other.candidates).allSatisfy({ a, b in
                a.from == b.from && a.to == b.to && a.decision == b.decision && a.atS == b.atS
                    && a.gapS == b.gapS && a.distanceM == b.distanceM
            })
        else { throw SplitIssue.wrongAudit }
    }

    struct StudyRow: Encodable {
        let arm, from, to, baseline: String
        let linked, bound: Bool
        let movement: String?
        let shadow: Shadow?
        let competitor: Competitor?
    }

    func studyRows(bound: Set<[String]>) throws -> [StudyRow] {
        guard let arm else { throw SplitIssue.wrongAudit }
        var movement: [String: String] = [:]
        for m in passages + projections { for id in m.ids { movement[id] = m.label } }
        return candidates.compactMap { c in
            let selected = c.decision == "linked" || c.shadow?.reason == "would_link"
            guard selected || c.competitor != nil else { return nil }
            let linked = selected && c.competitor == nil
            return StudyRow(
                arm: arm, from: c.from, to: c.to, baseline: c.decision, linked: linked,
                bound: bound.contains([c.from, c.to]), movement: linked ? movement[c.from] : nil,
                shadow: c.shadow, competitor: c.competitor)
        }
    }
}
