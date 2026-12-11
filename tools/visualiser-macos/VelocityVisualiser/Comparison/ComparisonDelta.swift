import Foundation
import simd

enum ComparisonVariable: String, CaseIterable, Identifiable {
    case cross = "Cross-path position"
    case along = "Along-path position"
    case vertical = "Vertical position"
    case jitter = "Along-path jitter"

    var id: Self { self }
}

struct ComparisonDeltaPair: Equatable, Sendable {
    let a: String
    let b: String
}

struct ComparisonAnchor: Sendable {
    var position: SIMD3<Double>
    let reference: String
    let support: String

    var observed: Bool { support == "observed" }

    init?(point: TrackPoint, time: Int64) {
        // The producer records a frame timestamp, online stage and anchor
        // for the published 3D point. Legacy XY-only trails carry none of these.
        guard time > 0, point.frameTimestampNanos == time, point.estimateStage == "online",
            point.referenceAnchor == "published_box_center"
                || point.referenceAnchor == "filter_state", point.x.isFinite, point.y.isFinite,
            point.z.isFinite
        else { return nil }
        position = SIMD3(Double(point.x), Double(point.y), Double(point.z))
        reference = point.referenceAnchor
        support = point.support
    }
}

struct ComparisonAnchorSet: Sendable {
    var points: [String: ComparisonAnchor] = [:]

    struct Candidate: Identifiable {
        let id: String
        let distance: Double
        let support: String
    }

    init() {}

    init(_ set: TrackSet?, at time: Int64) {
        guard let set else {
            self.init()
            return
        }
        self.init(
            ids: set.tracks.filter { $0.state != .deleted }.map(\.trackID),
            trails: set.trails.map { ($0.trackID, $0.points.last) }, time: time)
    }

    init(_ set: Velocity_Visualiser_V1_TrackSet, at time: Int64) {
        self.init(
            ids: set.tracks.filter { $0.state != .deleted }.map(\.trackID),
            trails: set.trails.map { trail in
                let point = trail.points.last.map { point in
                    TrackPoint(
                        x: point.x, y: point.y, z: point.z, support: point.support,
                        estimateStage: point.estimateStage, referenceAnchor: point.referenceAnchor,
                        frameTimestampNanos: point.frameTimestampNs)
                }
                return (trail.trackID, point)
            }, time: time)
    }

    private init(ids: [String], trails: [(String, TrackPoint?)], time: Int64) {
        let counts = Dictionary(ids.map { ($0, 1) }, uniquingKeysWith: +)
        for (id, entries) in Dictionary(grouping: trails, by: { $0.0 }) {
            guard !id.isEmpty, counts[id] == 1, entries.count == 1, let point = entries.first?.1,
                let anchor = ComparisonAnchor(point: point, time: time)
            else { continue }
            points[id] = anchor
        }
    }

    static let candidateRadius = 5.0

    func candidates(near a: ComparisonAnchor) -> [Candidate] {
        points.compactMap { id, b in
            guard a.reference == b.reference else { return nil }
            let delta = b.position - a.position
            let distance = hypot(delta.x, delta.y)
            guard distance <= Self.candidateRadius else { return nil }
            return Candidate(id: id, distance: distance, support: b.support)
        }.sorted { ($0.distance, $0.id) < ($1.distance, $1.id) }
    }
}

struct ComparisonDeltaInput: Sendable {
    let rotation: ComparisonRotation
    var a: ComparisonAnchor?
    var b: ComparisonAnchor?
    var alignmentIssue: String? = nil
}

struct ComparisonPairedValue: Sendable {
    var a: Double
    var b: Double

    var delta: Double { b - a }

    func oriented(_ reversed: Bool) -> Self { reversed ? Self(a: b, b: a) : self }
}

struct ComparisonDeltaRow: Identifiable, Sendable {
    let rotation: ComparisonRotation
    let issue: String?
    var a: SIMD3<Double>? = nil
    var b: SIMD3<Double>? = nil
    var cross: ComparisonPairedValue? = nil
    var along: ComparisonPairedValue? = nil
    var jitter: ComparisonPairedValue? = nil

    var id: ComparisonRotation { rotation }

    func value(_ variable: ComparisonVariable, reversed: Bool = false) -> ComparisonPairedValue? {
        let value: ComparisonPairedValue?
        switch variable {
        case .cross: value = cross
        case .along: value = along
        case .vertical: value = a.flatMap { a in b.map { ComparisonPairedValue(a: a.z, b: $0.z) } }
        case .jitter: value = jitter
        }
        return value?.oriented(reversed)
    }
}

struct ComparisonDeltaWindow: Sendable {
    static let radius: UInt64 = 8
    static let minTravelMetres = 0.25

    let centre: ComparisonRotation
    let rows: [ComparisonDeltaRow]
    let axis: SIMD2<Double>?

    init(centre: ComparisonRotation, inputs: [ComparisonDeltaInput]) {
        self.centre = centre
        let reference =
            inputs.first(where: { $0.rotation == centre }).flatMap(Self.commonReference)
            ?? inputs.first(where: { Self.issue(for: $0, reference: $0.a?.reference) == nil })?.a?
            .reference

        var rows = inputs.map { pair in
            let issue = Self.issue(for: pair, reference: reference)
            return ComparisonDeltaRow(
                rotation: pair.rotation, issue: issue, a: issue == nil ? pair.a?.position : nil,
                b: issue == nil ? pair.b?.position : nil)
        }
        let first = rows.first { $0.issue == nil }
        let last = rows.last { $0.issue == nil }
        if let a0 = first?.a, let b0 = first?.b, let a1 = last?.a, let b1 = last?.b {
            // A common chord is symmetric under swapping the two recordings.
            let midpoint = (a0 + b0) / 2
            let travel = ((a1 - a0) + (b1 - b0)) / 2
            let planar = SIMD2(travel.x, travel.y)
            let distance = simd_length(planar)
            if distance >= Self.minTravelMetres {
                let along = planar / distance
                axis = along
                let cross = SIMD2(-along.y, along.x)
                for index in rows.indices {
                    if let a = rows[index].a, let b = rows[index].b {
                        let da = SIMD2(a.x - midpoint.x, a.y - midpoint.y)
                        let db = SIMD2(b.x - midpoint.x, b.y - midpoint.y)
                        rows[index].along = Self.project(da, db, onto: along)
                        rows[index].cross = Self.project(da, db, onto: cross)
                    }
                }
            } else {
                axis = nil
            }
        } else {
            axis = nil
        }
        if rows.count >= 3 {
            for index in 1..<(rows.count - 1) {
                rows[index].jitter = Self.jitter(rows[index - 1], rows[index], rows[index + 1])
            }
        }
        self.rows = rows
    }

    func row(at rotation: ComparisonRotation?) -> ComparisonDeltaRow? {
        rows.first { $0.rotation == rotation }
    }

    func pairedRMS(reversed: Bool) -> (value: ComparisonPairedValue, count: Int)? {
        let values = rows.compactMap(\.jitter)
        guard !values.isEmpty else { return nil }
        let sumA = values.reduce(0.0) { $0 + $1.a * $1.a }
        let sumB = values.reduce(0.0) { $0 + $1.b * $1.b }
        let count = values.count
        let rms = ComparisonPairedValue(
            a: sqrt(sumA / Double(count)), b: sqrt(sumB / Double(count)))
        return (rms.oriented(reversed), count)
    }

    private static func commonReference(_ input: ComparisonDeltaInput) -> String? {
        guard input.alignmentIssue == nil, let a = input.a, a.reference == input.b?.reference else {
            return nil
        }
        return a.reference
    }

    private static func issue(for input: ComparisonDeltaInput, reference: String?) -> String? {
        if let issue = input.alignmentIssue { return issue }
        switch (input.a, input.b) {
        case (nil, nil): return "No exact track sample in either recording"
        case (nil, _): return "No exact A track sample"
        case (_, nil): return "No exact B track sample"
        case (let a?, let b?):
            guard a.reference == b.reference, a.reference == reference else {
                return "Recorded position anchors differ"
            }
            switch (a.observed, b.observed) {
            case (false, false): return "Neither sample has observed support"
            case (false, true): return "A sample lacks observed support"
            case (true, false): return "B sample lacks observed support"
            case (true, true): return nil
            }
        }
    }

    private static func project(
        _ a: SIMD2<Double>, _ b: SIMD2<Double>, onto axis: SIMD2<Double>
    ) -> ComparisonPairedValue { ComparisonPairedValue(a: simd_dot(a, axis), b: simd_dot(b, axis)) }

    private static func jitter(
        _ prev: ComparisonDeltaRow, _ current: ComparisonDeltaRow, _ next: ComparisonDeltaRow
    ) -> ComparisonPairedValue? {
        let (before, beforeOverflow) = current.rotation.timestampNanos.subtractingReportingOverflow(
            prev.rotation.timestampNanos)
        let (after, afterOverflow) = next.rotation.timestampNanos.subtractingReportingOverflow(
            current.rotation.timestampNanos)
        guard !beforeOverflow, !afterOverflow, current.rotation.frameID > prev.rotation.frameID,
            next.rotation.frameID > current.rotation.frameID,
            current.rotation.frameID - prev.rotation.frameID == 1,
            next.rotation.frameID - current.rotation.frameID == 1, before > 0, after > 0,
            before <= TrailGeometry.maxGapNanos, after <= TrailGeometry.maxGapNanos,
            let a = prev.along, let b = current.along, let c = next.along
        else { return nil }
        let fraction = Double(before) / Double(before + after)
        return ComparisonPairedValue(
            a: b.a - (a.a + (c.a - a.a) * fraction), b: b.b - (a.b + (c.b - a.b) * fraction))
    }
}

extension ComparisonDeltaWindow {
    func overlay(
        for row: ComparisonDeltaRow, variable: ComparisonVariable, reversed: Bool
    ) -> ComparisonOverlay? {
        guard let a = row.a, let b = row.b else { return nil }
        let lift = SIMD3<Float>(0, 0, 0.05)
        let from = SIMD3<Float>(reversed ? b : a) + lift
        let to = SIMD3<Float>(reversed ? a : b) + lift
        var result = ComparisonOverlay()
        if variable == .jitter {
            guard let axis, let residuals = row.value(.jitter, reversed: reversed) else {
                return nil
            }
            let direction = SIMD3(Float(axis.x), Float(axis.y), 0)
            Self.vector(
                from: from - direction * Float(residuals.a), to: from,
                colour: ComparisonOverlay.baselineColour, drawOrigin: false,
                into: &result.deltaLines)
            Self.vector(
                from: to - direction * Float(residuals.b), to: to,
                colour: ComparisonOverlay.candidateColour, drawOrigin: false,
                into: &result.deltaLines)
        } else {
            Self.vector(
                from: from, to: to, colour: ComparisonOverlay.candidateColour, drawOrigin: true,
                into: &result.deltaLines)
        }
        return result
    }

    private static func vector(
        from: SIMD3<Float>, to: SIMD3<Float>, colour: SIMD3<Float>, drawOrigin: Bool,
        into output: inout [Float]
    ) {
        func vertex(_ point: SIMD3<Float>, colour: SIMD3<Float>) -> [Float] {
            [point.x, point.y, point.z, colour.x, colour.y, colour.z, 1]
        }
        func line(_ start: SIMD3<Float>, _ end: SIMD3<Float>, _ colour: SIMD3<Float>) {
            output.append(contentsOf: vertex(start, colour: colour))
            output.append(contentsOf: vertex(end, colour: colour))
        }
        func marker(at point: SIMD3<Float>, _ colour: SIMD3<Float>) {
            let arm: Float = 0.12
            let x = SIMD3(arm, 0, 0)
            let y = SIMD3(0, arm, 0)
            line(point - x, point + x, colour)
            line(point - y, point + y, colour)
        }

        let delta = to - from
        let length = simd_length(delta)
        guard length.isFinite else { return }
        if length < 0.001 {
            marker(at: to, drawOrigin ? ComparisonOverlay.sharedColour : colour)
            return
        }
        if drawOrigin { marker(at: from, ComparisonOverlay.baselineColour) }
        line(from, to, colour)
        let direction = delta / length
        let normal: SIMD3<Float> = abs(direction.z) > 0.9 ? SIMD3(1, 0, 0) : SIMD3(0, 0, 1)
        let side = simd_normalize(simd_cross(direction, normal))
        let head = min(0.35, length * 0.35)
        line(to, to - head * direction + head * 0.5 * side, colour)
        line(to, to - head * direction - head * 0.5 * side, colour)
    }
}
