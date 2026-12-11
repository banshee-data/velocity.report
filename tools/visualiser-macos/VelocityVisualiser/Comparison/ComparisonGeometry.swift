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

/// B has its own buffers and scoped IDs. No cross-run track correspondence is
/// needed to draw the recorded geometry at a verified instant.
struct ComparisonGeometry: Sendable {
    static let colour = SIMD4<Float>(1, 0.68, 0.29, 1)
    let boxLines: [Float]
    let trailLines: [Float]
    let trackCount: Int
    let trailCount: Int

    init(frame: Velocity_Visualiser_V1_FrameBundle) {
        let tracks = frame.tracks.tracks.filter { !$0.trackID.isEmpty && $0.state != .deleted }
        let ids = Set(tracks.map(\.trackID))
        let trails = frame.tracks.trails.filter { ids.contains($0.trackID) }.map(
            TrackTrail.init(recorded:))
        let edges = TrailGeometry.edges(
            trails: trails, visibleIDs: ids, timestampNanos: frame.timestampNs)
        var trailLines: [Float] = []
        trailLines.reserveCapacity(edges.count * 14)
        for edge in edges {
            let end = edge.start + (edge.end - edge.start) * 0.68
            Self.append(edge.start, end, opacity: min(1, 0.35 + edge.alpha), to: &trailLines)
        }
        self.trailLines = trailLines
        trailCount = trails.count
        trackCount = tracks.count

        var boxLines: [Float] = []
        for track in tracks {
            let x = track.bboxCenterValid ? track.bboxCenterX : track.x
            let y = track.bboxCenterValid ? track.bboxCenterY : track.y
            let heading = track.bboxHeadingRad != 0 ? track.bboxHeadingRad : track.headingRad
            guard
                [x, y, track.z, heading, track.bboxLength, track.bboxWidth, track.bboxHeight]
                    .allSatisfy(\.isFinite)
            else { continue }
            let l = (track.bboxLength > 0 ? track.bboxLength : 1) / 2
            let w = (track.bboxWidth > 0 ? track.bboxWidth : 1) / 2
            let h = track.bboxHeight > 0 ? track.bboxHeight : 1
            let c = cos(heading)
            let s = sin(heading)
            let base = [SIMD2(-l, -w), SIMD2(l, -w), SIMD2(l, w), SIMD2(-l, w)].map {
                SIMD3(x + c * $0.x - s * $0.y, y + s * $0.x + c * $0.y, track.z)
            }
            let roof = base.map { $0 + SIMD3(0, 0, h) }
            for i in 0..<4 {
                let next = (i + 1) % 4
                Self.appendDashed(base[i], base[next], to: &boxLines)
                Self.appendDashed(roof[i], roof[next], to: &boxLines)
                Self.appendDashed(base[i], roof[i], to: &boxLines)
            }
        }
        self.boxLines = boxLines
    }

    private static func appendDashed(
        _ start: SIMD3<Float>, _ end: SIMD3<Float>, to result: inout [Float]
    ) {
        let delta = end - start
        let length = simd_length(delta)
        guard length.isFinite, length > 0 else { return }
        let sections = Int(ceil(min(length / 0.65, 12)))
        for section in 0..<sections {
            let a = start + delta * (Float(section) / Float(sections))
            let b = a + delta * (0.62 / Float(sections))
            append(a, b, opacity: 0.95, to: &result)
        }
    }

    private static func append(
        _ a: SIMD3<Float>, _ b: SIMD3<Float>, opacity: Float, to result: inout [Float]
    ) {
        for p in [a, b] {
            result.append(contentsOf: [p.x, p.y, p.z, colour.x, colour.y, colour.z, opacity])
        }
    }
}
