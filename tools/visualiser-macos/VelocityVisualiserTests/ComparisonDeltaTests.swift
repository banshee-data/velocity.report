import XCTest
import simd

@testable import VelocityVisualiser

final class ComparisonDeltaTests: XCTestCase {
    private let owner = ComparisonDeltaPair(
        a: "trk_3617429d-1ba6-427f-8ca0-731e4a3ff1e8", b: "trk_c9437945-b94a-4600-978e-9dc29929753e"
    )
    private let peer = ComparisonDeltaPair(
        a: "trk_c9b1f794-b601-4f4d-bf01-a747599c5983", b: "trk_0dde973f-6d78-4850-b597-149c13a7c380"
    )
    private let merge = ComparisonRotation(
        frameID: 12301, timestampNanos: 1_788_368_632_526_881_330)

    func testMarinaSignedValuesAndJitterWithRecordingOrderReversed() async throws {
        let (a, b) = try recordings()
        let source = try await a.source(at: merge)
        let inputs = try await a.deltaInputs(around: XCTUnwrap(source), pair: owner, comparedTo: b)
        let control = ComparisonDeltaWindow(centre: merge, inputs: inputs)
        XCTAssertEqual(control.rows.count, 17)
        let row = try XCTUnwrap(control.row(at: merge))
        let axis = try XCTUnwrap(control.axis)
        XCTAssertEqual(try XCTUnwrap(row.along).delta, 0)
        XCTAssertEqual(try XCTUnwrap(row.cross).delta, 0)
        XCTAssertEqual(try XCTUnwrap(row.value(.vertical)).delta, 0)
        XCTAssertEqual(try XCTUnwrap(row.jitter).a, 0.02846418, accuracy: 1e-7)
        XCTAssertEqual(try XCTUnwrap(row.jitter).delta, 0)
        let rms = try XCTUnwrap(control.pairedRMS(reversed: false))
        XCTAssertEqual(rms.count, 15)
        XCTAssertEqual(rms.value.a, 0.44381946, accuracy: 1e-7)
        XCTAssertEqual(rms.value.delta, 0)

        let longVehicle = ComparisonRotation(
            frameID: 17389, timestampNanos: 1_788_369_141_326_905_330)
        let vehicleSource = try await a.source(at: longVehicle)
        let vehiclePair = ComparisonDeltaPair(
            a: "trk_74422082-da82-4e80-8582-0c18d842800a",
            b: "trk_8d525d29-35a6-493c-907f-253fba9ee238")
        let vehicleInputs = try await a.deltaInputs(
            around: XCTUnwrap(vehicleSource), pair: vehiclePair, comparedTo: b)
        let vehicle = ComparisonDeltaWindow(centre: longVehicle, inputs: vehicleInputs)
        XCTAssertEqual(vehicle.rows.count, 17)
        for window in [control, vehicle] {
            for variable in [ComparisonVariable.along, .cross, .vertical] {
                XCTAssertEqual(
                    window.rows.map { $0.value(variable)?.delta },
                    Array(repeating: Optional(0.0), count: 17))
            }
            XCTAssertEqual(
                window.rows.compactMap { $0.value(.jitter)?.delta },
                Array(repeating: 0.0, count: 15))
        }
        XCTAssertEqual(
            try XCTUnwrap(vehicle.row(at: longVehicle)?.jitter).a, -0.19010272, accuracy: 1e-7)
        XCTAssertEqual(
            try XCTUnwrap(vehicle.pairedRMS(reversed: false)).value.a, 0.79903615, accuracy: 1e-7)
        XCTAssertEqual(try XCTUnwrap(vehicle.row(at: longVehicle)?.jitter).delta, 0)

        // Reverse the actual files and their recording-local IDs.
        let reverseSource = try await b.source(at: merge)
        let reversedInputs = try await b.deltaInputs(
            around: XCTUnwrap(reverseSource), pair: ComparisonDeltaPair(a: owner.b, b: owner.a),
            comparedTo: a)
        let reversed = ComparisonDeltaWindow(centre: merge, inputs: reversedInputs)
        XCTAssertEqual(reversed.axis, axis)
        XCTAssertEqual(try XCTUnwrap(reversed.row(at: merge)?.jitter).delta, 0)
        XCTAssertEqual(try XCTUnwrap(reversed.pairedRMS(reversed: false)).value.b, rms.value.a)

        // Perturb a copy of B's decoded anchors to exercise nonzero sign on the
        // same Marina times and path. Neither source recording is modified.
        let forward = SIMD3(axis.x, axis.y, 0)
        let left = SIMD3(-axis.y, axis.x, 0)
        let shift = 0.6 * forward + 0.3 * left + SIMD3(0, 0, 0.2)
        var shifted = inputs
        for index in shifted.indices {
            shifted[index].b?.position += shift
            if shifted[index].rotation == merge { shifted[index].b?.position += 0.4 * forward }
        }
        let disturbed = ComparisonDeltaWindow(centre: merge, inputs: shifted)
        let changed = try XCTUnwrap(disturbed.row(at: merge))
        let swapped = shifted.map { input in
            ComparisonDeltaInput(
                rotation: input.rotation, a: input.b, b: input.a,
                alignmentIssue: input.alignmentIssue)
        }
        let swappedRow = try XCTUnwrap(
            ComparisonDeltaWindow(centre: merge, inputs: swapped).row(at: merge))
        let targets: [(ComparisonVariable, Double)] = [
            (.along, 1.0), (.cross, 0.3), (.vertical, 0.2), (.jitter, 0.4),
        ]
        for (variable, target) in targets {
            XCTAssertEqual(try XCTUnwrap(changed.value(variable)).delta, target, accuracy: 1e-9)
            XCTAssertEqual(
                try XCTUnwrap(changed.value(variable, reversed: true)).delta, -target,
                accuracy: 1e-9)
            XCTAssertEqual(try XCTUnwrap(swappedRow.value(variable)).delta, -target, accuracy: 1e-9)
        }
        XCTAssertFalse(
            try XCTUnwrap(disturbed.overlay(for: changed, variable: .along, reversed: false))
                .deltaLines.isEmpty)
        XCTAssertFalse(
            try XCTUnwrap(disturbed.overlay(for: changed, variable: .jitter, reversed: true))
                .deltaLines.isEmpty)
    }

    func testMarinaGrandmaBoxExcursionIsVisibleInBothRecordedArms() async throws {
        let (a, b) = try recordings()
        let centre = ComparisonRotation(frameID: 12593, timestampNanos: 1_788_368_661_726_991_330)
        let grandma = ComparisonDeltaPair(
            a: "trk_e3c61765-10b0-484f-93f6-e41335cf5f09",
            b: "trk_8d554771-ed46-4d6c-a5f4-41eeb22f6232")
        let loaded = try await a.source(at: centre)
        let inputs = try await a.deltaInputs(
            around: XCTUnwrap(loaded), pair: grandma, comparedTo: b)
        let window = ComparisonDeltaWindow(centre: centre, inputs: inputs)
        let row = try XCTUnwrap(window.row(at: centre))
        let before = try XCTUnwrap(window.rows.first { $0.rotation.frameID == 12592 })
        let after = try XCTUnwrap(window.rows.first { $0.rotation.frameID == 12594 })
        let a0 = try XCTUnwrap(before.a)
        let a1 = try XCTUnwrap(row.a)
        let a2 = try XCTUnwrap(after.a)
        let fraction =
            Double(centre.timestampNanos - before.rotation.timestampNanos)
            / Double(after.rotation.timestampNanos - before.rotation.timestampNanos)
        let offset = a1 - (a0 + (a2 - a0) * fraction)
        XCTAssertEqual(hypot(offset.x, offset.y), 0.54155772, accuracy: 1e-6)
        for variable in ComparisonVariable.allCases {
            XCTAssertEqual(try XCTUnwrap(row.value(variable)).delta, 0)
        }
    }

    func testMarinaMissingSamplesStayMissingAndCutJitterOnBothSides() async throws {
        let (a, b) = try recordings()
        let source = try await a.source(at: merge)
        let inputs = try await a.deltaInputs(around: XCTUnwrap(source), pair: peer, comparedTo: b)
        let window = ComparisonDeltaWindow(centre: merge, inputs: inputs)
        let gap = window.rows.filter { $0.issue == "Neither sample has observed support" }
        XCTAssertEqual(gap.map(\.rotation.frameID), Array(12299...12304))
        for id in 12298...12305 {
            let row = try XCTUnwrap(window.rows.first { $0.rotation.frameID == id })
            XCTAssertNil(row.jitter)
            if (12299...12304).contains(id) {
                XCTAssertNil(row.value(.cross))
                XCTAssertNil(row.value(.vertical))
                XCTAssertNil(window.overlay(for: row, variable: .cross, reversed: false))
            }
        }
        XCTAssertEqual(window.pairedRMS(reversed: false)?.count, 7)

        let firstSeen = ComparisonRotation(
            frameID: 12222, timestampNanos: 1_788_368_624_626_872_330)
        let firstSource = try await a.source(at: firstSeen)
        let early = try await a.deltaInputs(
            around: XCTUnwrap(firstSource), pair: owner, comparedTo: b)
        let beforeEntry = try XCTUnwrap(
            ComparisonDeltaWindow(centre: firstSeen, inputs: early).rows.first {
                $0.rotation.frameID == 12221
            })
        XCTAssertEqual(beforeEntry.issue, "No exact track sample in either recording")
        XCTAssertNil(beforeEntry.value(.along))

        let ownerInputs = try await a.deltaInputs(
            around: XCTUnwrap(source), pair: owner, comparedTo: b)
        var sparse = ownerInputs
        let centreIndex = try XCTUnwrap(sparse.firstIndex { $0.rotation == merge })
        sparse[centreIndex].b = nil
        let missing = ComparisonDeltaWindow(centre: merge, inputs: sparse)
        XCTAssertEqual(missing.row(at: merge)?.issue, "No exact B track sample")
        XCTAssertNil(missing.row(at: merge)?.cross)
        XCTAssertNil(missing.rows[centreIndex + 1].jitter)
        XCTAssertNil(missing.rows[centreIndex - 1].jitter)

        sparse.remove(at: centreIndex)
        let dropped = ComparisonDeltaWindow(centre: merge, inputs: sparse)
        XCTAssertNil(dropped.row(at: merge))
        XCTAssertNil(dropped.rows[centreIndex].jitter)
        XCTAssertNil(dropped.rows[centreIndex - 1].jitter)
    }

    func testIncompatibleAnchorsAndNoCommonTravelDoNotInventAnAxis() throws {
        let rotation = ComparisonRotation(frameID: 10, timestampNanos: 100_000_000)
        var point = TrackPoint(
            x: 1, z: 2, support: "observed", estimateStage: "online",
            referenceAnchor: "published_box_center", frameTimestampNanos: rotation.timestampNanos)
        let a = try XCTUnwrap(ComparisonAnchor(point: point, time: rotation.timestampNanos))
        point.z += 1
        let b = try XCTUnwrap(ComparisonAnchor(point: point, time: rotation.timestampNanos))
        let stationary = ComparisonDeltaWindow(
            centre: rotation, inputs: [.init(rotation: rotation, a: a, b: b)])
        XCTAssertNil(stationary.axis)
        XCTAssertNil(stationary.row(at: rotation)?.cross)
        XCTAssertEqual(stationary.row(at: rotation)?.value(.vertical)?.delta, 1)

        point.referenceAnchor = "filter_state"
        let other = try XCTUnwrap(ComparisonAnchor(point: point, time: rotation.timestampNanos))
        let incompatible = ComparisonDeltaWindow(
            centre: rotation, inputs: [.init(rotation: rotation, a: a, b: other)])
        XCTAssertEqual(incompatible.row(at: rotation)?.issue, "Recorded position anchors differ")
        XCTAssertNil(incompatible.row(at: rotation)?.value(.vertical))
    }

    private func recordings() throws -> (ComparisonRecording, ComparisonRecording) {
        let env = ProcessInfo.processInfo.environment
        guard let a = env["VELOCITY_MARINA_BASELINE_VRLOG"],
            let b = env["VELOCITY_MARINA_SHADOW_VRLOG"]
        else { throw XCTSkip("Set the local Marina baseline and shadow VRLOGs.") }
        return (
            try ComparisonRecording(directory: URL(fileURLWithPath: a, isDirectory: true)),
            try ComparisonRecording(directory: URL(fileURLWithPath: b, isDirectory: true))
        )
    }
}
