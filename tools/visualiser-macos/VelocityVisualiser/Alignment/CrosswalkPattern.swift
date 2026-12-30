// CrosswalkPattern.swift
// Street Painter works in site metres. Only the exporter's pinned replay
// projects the pattern through a historical pose. Never move the editable
// surface or fit a second array to the observations for this preview.

import Foundation
import simd

struct CrosswalkPattern {
    struct Stripe {
        let start: SIMD3<Double>
        let end: SIMD3<Double>
    }

    let stripes: [Stripe]
    let width: Double
    let blanks: Int
    let historical: Bool
    let overhang: Double

    var summary: String {
        let count = stripes.count
        return "crossing · \(count) \(count == 1 ? "stripe" : "stripes")"
            + (historical ? " · historical" : "")
    }

    // JSONDecoder accepts 1.0 as an integer and treats explicit null as an
    // absent optional field. Neither is a valid station list in the exporter.
    private static func number(_ value: Any?) -> NSNumber? {
        guard let n = value as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID(),
            n.doubleValue.isFinite
        else { return nil }
        return n
    }

    private static func integer(_ value: Any?) -> Int? {
        guard let n = number(value), !CFNumberIsFloatType(n) else { return nil }
        return Int(exactly: n)
    }

    private static func vector(_ value: Any?, size: Int = 3) -> [Double]? {
        guard let row = value as? [Any], row.count == size else { return nil }
        let values = row.compactMap { number($0)?.doubleValue }
        return values.count == size ? values : nil
    }

    // Expand the same ENU vectors as tools/s2-archive/crosswalk_pattern.py,
    // including the change in height between stations.
    init?(_ mark: StreetMark) {
        guard mark.kind == .surface, mark.tags[StreetUseTags.surface] == "crossing",
            let json = mark.tags[StreetUseTags.crosswalkPattern],
            let grid = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
            let count = Self.integer(grid["count"]), (1...150).contains(count),
            let widthM = Self.number(grid["width_m"])?.doubleValue, widthM > 0,
            let origin = Self.vector(grid["first"]), let along = Self.vector(grid["span"]),
            let advance = Self.vector(grid["step"]),
            let indices = (grid["omitted_indices"] ?? []) as? [Any], indices.count < count
        else { return nil }
        let omitted = indices.compactMap { Self.integer($0) }
        guard omitted.count == indices.count, omitted.allSatisfy({ $0 > 0 && $0 < count - 1 }),
            omitted == Set(omitted).sorted()
        else { return nil }
        var hasOriginalOutline = false
        if let raw = grid["historical_replay"] {
            guard let replay = raw as? [String: Any],
                ["capture_ref", "scan_id", "sensor_frame_id", "record_id"].allSatisfy({
                    (replay[$0] as? String)?.isEmpty == false
                }), Self.vector(replay["rotation_wxyz"], size: 4) != nil,
                Self.vector(replay["translation_m"]) != nil
            else { return nil }
            if let outline = replay["outline_enu"] {
                guard let corners = outline as? [Any], corners.count == 4,
                    corners.allSatisfy({ Self.vector($0) != nil })
                else { return nil }
                hasOriginalOutline = true
            }
        }

        let first = SIMD3<Double>(origin)
        let span = SIMD3<Double>(along)
        let step = SIMD3<Double>(advance)
        let length = hypot(span.x, span.y)
        guard length >= 0.001 else { return nil }
        let normal = PlanPoint(-span.y, span.x) / length
        let pitch = abs(simd_dot(normal, PlanPoint(step.x, step.y)))
        guard count == 1 || pitch > widthM else { return nil }

        var bars = [Stripe]()
        for i in 0..<count where !omitted.contains(i) {
            let start = first + Double(i) * step
            let end = start + span
            guard
                [start.x, start.y, start.z, end.x, end.y, end.z, widthM].allSatisfy({
                    Float($0).isFinite
                })
            else { return nil }
            bars.append(Stripe(start: start, end: end))
        }

        // Historical display recipes can extend past the snapped street
        // surface. Report that discrepancy instead of trimming the bars.
        let half = normal * (widthM / 2)
        guard let excess = Self.overhang(bars, half: half, ring: mark.plan) else { return nil }
        if excess > 0.02 {
            // Allow a historical corner to overhang only while the
            // centreline still fits the current footprint at both ends.
            guard hasOriginalOutline,
                let centreExcess = Self.overhang(bars, half: .zero, ring: mark.plan),
                centreExcess <= 0.02
            else { return nil }
        }
        stripes = bars
        width = widthM
        blanks = omitted.count
        historical = grid["historical_replay"] != nil
        overhang = excess
    }

    /// Maximum horizontal distance outside an edge of the convex footprint.
    private static func overhang(_ stripes: [Stripe], half: PlanPoint, ring: [PlanPoint]) -> Double?
    {
        let area = StreetGeometry.signedArea(ring)
        guard abs(area) >= 0.005 else { return nil }
        var excess = 0.0
        for edge in StreetGeometry.edges(ring, closed: true) {
            let d = edge.b - edge.a
            let length = simd_length(d)
            guard length >= 0.001 else { return nil }
            let inward = PlanPoint(-d.y, d.x) * ((area > 0 ? 1.0 : -1.0) / length)
            guard ring.allSatisfy({ simd_dot($0 - edge.a, inward) >= -0.001 }) else { return nil }
            // The nearer of each endpoint's two corners is displaced by
            // the projection of the half-width on the inward normal.
            let margin = abs(simd_dot(half, inward))
            for bar in stripes {
                for p in [bar.start, bar.end] {
                    let distance = simd_dot(PlanPoint(p.x, p.y) - edge.a, inward)
                    excess = max(excess, margin - distance)
                }
            }
        }
        return excess
    }
}
