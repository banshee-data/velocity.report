import Foundation
import simd

extension TrackTrail {
    init(recorded trail: Velocity_Visualiser_V1_TrackTrail) {
        self.init(
            trackID: trail.trackID,
            points: trail.points.map { point in
                TrackPoint(
                    x: point.x, y: point.y, timestampNanos: point.timestampNs, z: point.z,
                    support: point.support, estimateStage: point.estimateStage,
                    referenceAnchor: point.referenceAnchor, revisionID: point.revisionID,
                    sourceID: point.sourceID, frameTimestampNanos: point.frameTimestampNs)
            })
    }
}

enum ComparisonMode: String, CaseIterable, Identifiable, Sendable {
    case overlap = "Overlap"
    case diff = "Diff"
    case delta = "Delta"

    var id: Self { self }
}

struct ComparisonOverlay: Sendable {
    static let baselineColour = SIMD3<Float>(0.29, 0.82, 1)
    static let candidateColour = SIMD3<Float>(1, 0.68, 0.29)
    static let sharedColour = SIMD3<Float>(0.64, 0.69, 0.72)

    var boxLines: [Float] = []
    var trailLines: [Float] = []
    var deltaLines: [Float] = []
    var replacesPrimary = false
}

struct ComparisonChange: Equatable, Sendable {
    var onlyA = 0
    var onlyB = 0
    var shared = 0
}

/// Compare scene segments by their finite endpoints. Identical geometry can be
/// counted even when the runs use different track IDs. Counts do not imply an
/// object match or measure the distance or cause of a change.
struct ComparisonGeometry: Sendable {
    private struct Segment: Hashable, Sendable {
        let start: SIMD3<Float>
        let end: SIMD3<Float>

        init(_ a: SIMD3<Float>, _ b: SIMD3<Float>) {
            let ordered = a.x != b.x ? a.x < b.x : (a.y != b.y ? a.y < b.y : a.z <= b.z)
            start = ordered ? a : b
            end = ordered ? b : a
        }

        func draw(
            asBox: Bool, dashed: Bool, colour: SIMD3<Float>, opacity: Float,
            into output: inout [Float]
        ) {
            let delta = end - start
            let length = simd_length(delta)
            guard length.isFinite, length > 0 else { return }
            let sections = asBox && dashed ? Int(ceil(min(length / 0.65, 12))) : 1
            let fraction: Float = dashed ? (asBox ? 0.62 : 0.68) : 1
            for section in 0..<sections {
                let a = start + delta * (Float(section) / Float(sections))
                let b = a + delta * (fraction / Float(sections))
                for p in [a, b] {
                    output.append(contentsOf: [
                        p.x, p.y, p.z, colour.x, colour.y, colour.z, opacity,
                    ])
                }
            }
        }
    }

    private struct DrawSegment: Sendable {
        let edge: Segment
        var visible = true
    }

    let hasTracks: Bool
    let trackCount: Int
    let trailCount: Int
    private let boxes: [DrawSegment]
    private let trails: [DrawSegment]
    private let trailOpacity: [Float]

    init(frame: Velocity_Visualiser_V1_FrameBundle, dashSupport: Bool = false) {
        let tracks = frame.tracks.tracks.filter { !$0.trackID.isEmpty && $0.state != .deleted }
        self.init(
            hasTracks: frame.hasTracks, ids: tracks.map(\.trackID),
            boxes: tracks.flatMap { track in
                Self.box(
                    at: SIMD3(
                        track.bboxCenterValid ? track.bboxCenterX : track.x,
                        track.bboxCenterValid ? track.bboxCenterY : track.y, track.z),
                    dimensions: SIMD3(track.bboxLength, track.bboxWidth, track.bboxHeight),
                    heading: track.bboxHeadingRad != 0 ? track.bboxHeadingRad : track.headingRad
                ).map { DrawSegment(edge: $0) }
            }, trails: frame.tracks.trails.map(TrackTrail.init(recorded:)), time: frame.timestampNs,
            dashSupport: dashSupport)
    }

    init(tracks set: TrackSet, time: Int64, hiddenTrackIDs: Set<String> = []) {
        let tracks = set.tracks.filter { !$0.trackID.isEmpty && $0.state != .deleted }
        self.init(
            hasTracks: true, ids: tracks.map(\.trackID),
            boxes: tracks.flatMap { track in
                Self.box(
                    at: SIMD3(track.boxCentreX, track.boxCentreY, track.z),
                    dimensions: SIMD3(track.bboxLength, track.bboxWidth, track.bboxHeight),
                    heading: track.bboxHeadingRad != 0 ? track.bboxHeadingRad : track.headingRad
                ).map { DrawSegment(edge: $0, visible: !hiddenTrackIDs.contains(track.trackID)) }
            }, trails: set.trails, time: time, dashSupport: false, hiddenTrackIDs: hiddenTrackIDs)
    }

    private init(
        hasTracks: Bool, ids: [String], boxes: [DrawSegment], trails: [TrackTrail], time: Int64,
        dashSupport: Bool, hiddenTrackIDs: Set<String> = []
    ) {
        self.hasTracks = hasTracks
        trackCount = ids.count
        self.boxes = boxes
        let visibleIDs = Set(ids)
        trailCount = trails.count { visibleIDs.contains($0.trackID) }
        let edges = TrailGeometry.edges(
            trails: trails, visibleIDs: visibleIDs, timestampNanos: time, dashSupport: dashSupport)
        self.trails = edges.map {
            DrawSegment(
                edge: Segment($0.start, $0.end), visible: !hiddenTrackIDs.contains($0.trackID))
        }
        trailOpacity = edges.map { min(1, 0.35 + $0.alpha) }
    }

    func overlap() -> ComparisonOverlay {
        var overlay = ComparisonOverlay()
        for segment in boxes {
            segment.edge.draw(
                asBox: true, dashed: true, colour: ComparisonOverlay.candidateColour, opacity: 0.95,
                into: &overlay.boxLines)
        }
        for (segment, opacity) in zip(trails, trailOpacity) {
            segment.edge.draw(
                asBox: false, dashed: true, colour: ComparisonOverlay.candidateColour,
                opacity: opacity, into: &overlay.trailLines)
        }
        return overlay
    }

    func diff(from baseline: ComparisonGeometry) -> (ComparisonOverlay, ComparisonChange)? {
        guard baseline.hasTracks, hasTracks else { return nil }
        var overlay = ComparisonOverlay(replacesPrimary: true)
        var change = ComparisonChange()
        Self.diff(baseline.boxes, boxes, asBox: true, into: &overlay.boxLines, change: &change)
        Self.diff(baseline.trails, trails, asBox: false, into: &overlay.trailLines, change: &change)
        return (overlay, change)
    }

    private static func diff(
        _ a: [DrawSegment], _ b: [DrawSegment], asBox: Bool, into output: inout [Float],
        change: inout ComparisonChange
    ) {
        var remaining = Dictionary(b.map { ($0.edge, 1) }, uniquingKeysWith: +)
        // A visible copy claims coincident B geometry first. A hidden copy
        // still contributes to the recorded counts and consumes its match.
        for segment in a.filter(\.visible) + a.filter({ !$0.visible }) {
            let edge = segment.edge
            if let copies = remaining[edge], copies > 0 {
                remaining[edge] = copies - 1
                change.shared += 1
                guard segment.visible else { continue }
                edge.draw(
                    asBox: asBox, dashed: false, colour: ComparisonOverlay.sharedColour,
                    opacity: 0.27, into: &output)
            } else {
                change.onlyA += 1
                guard segment.visible else { continue }
                edge.draw(
                    asBox: asBox, dashed: false, colour: ComparisonOverlay.baselineColour,
                    opacity: 1, into: &output)
            }
        }
        for segment in b {
            let edge = segment.edge
            guard let copies = remaining[edge], copies > 0 else { continue }
            remaining[edge] = copies - 1
            change.onlyB += 1
            edge.draw(
                asBox: asBox, dashed: true, colour: ComparisonOverlay.candidateColour, opacity: 1,
                into: &output)
        }
    }

    private static func box(
        at position: SIMD3<Float>, dimensions: SIMD3<Float>, heading: Float
    ) -> [Segment] {
        guard
            [position.x, position.y, position.z, dimensions.x, dimensions.y, dimensions.z, heading]
                .allSatisfy(\.isFinite)
        else { return [] }
        let l = (dimensions.x > 0 ? dimensions.x : 1) / 2
        let w = (dimensions.y > 0 ? dimensions.y : 1) / 2
        let h = dimensions.z > 0 ? dimensions.z : 1
        let c = cos(heading)
        let s = sin(heading)
        let base = [SIMD2(-l, -w), SIMD2(l, -w), SIMD2(l, w), SIMD2(-l, w)].map {
            SIMD3(position.x + c * $0.x - s * $0.y, position.y + s * $0.x + c * $0.y, position.z)
        }
        let roof = base.map { $0 + SIMD3(0, 0, h) }
        return (0..<4).flatMap { i in
            let next = (i + 1) % 4
            return [
                Segment(base[i], base[next]), Segment(roof[i], roof[next]),
                Segment(base[i], roof[i]),
            ]
        }.filter { edge in
            let distance = simd_length(edge.end - edge.start)
            return distance.isFinite && distance > 0
        }
    }
}
