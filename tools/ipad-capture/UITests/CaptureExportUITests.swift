import Darwin
import XCTest

final class CaptureExportUITests: XCTestCase {
    @MainActor func testSplitSettingPersistsAcrossRelaunch() {
        continueAfterFailure = false
        let app = XCUIApplication()
        let settings = app.buttons["Capture settings"]
        let split = app.switches["split-capture-files"]
        app.launch()
        settings.tap()
        XCTAssertEqual(split.value as? String, "1")
        let toggle = split.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5))
        toggle.tap()
        let off = XCTNSPredicateExpectation(
            predicate: NSPredicate(format: "value == %@", "0"), object: split)
        XCTAssertEqual(XCTWaiter.wait(for: [off], timeout: 10), .completed, app.debugDescription)
        app.buttons["Done"].tap()
        app.terminate()
        app.launch()
        settings.tap()
        XCTAssertEqual(split.value as? String, "0")
        toggle.tap()
        let on = XCTNSPredicateExpectation(
            predicate: NSPredicate(format: "value == %@", "1"), object: split)
        XCTAssertEqual(XCTWaiter.wait(for: [on], timeout: 10), .completed, app.debugDescription)
    }

    @MainActor func testCancelAndRetrySavingACaptureCopy() throws {
        continueAfterFailure = false
        let app = try recordOnePacket()
        app.buttons["Stop and save"].tap()
        saveAndReopenCapture(in: app)
    }

    @MainActor func testLiveStorageAndBackgroundStop() throws {
        continueAfterFailure = false
        let app = try recordOnePacket()
        XCTAssertTrue(
            app.staticTexts["Packet arrival rate"].firstMatch.exists, app.debugDescription)
        let interval = app.segmentedControls["packet-interval"].buttons["10 s"]
        interval.tap()
        XCTAssertTrue(interval.isSelected)

        if !app.staticTexts.containing(
            NSPredicate(format: "label BEGINSWITH %@", "Available for recording")
        ).firstMatch.exists {
            app.buttons["capture-storage"].firstMatch.tap()
        }
        for title in ["Available for recording", "Filesystem free space", "Capture size", "Time to storage stop"] {
            let row = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", title))
                .firstMatch
            XCTAssertTrue(row.exists, app.debugDescription)
        }

        XCUIDevice.shared.press(.home)
        let backgrounded = XCTNSPredicateExpectation(
            predicate: NSPredicate { _, _ in app.state != .runningForeground }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [backgrounded], timeout: 10), .completed)
        app.activate()

        let interruption = app.descendants(matching: .any).matching(
            identifier: "capture-interruption"
        ).firstMatch
        XCTAssertTrue(interruption.waitForExistence(timeout: 10), app.debugDescription)
        XCTAssertTrue(app.buttons["Start capture"].waitForExistence(timeout: 10))
    }

    @MainActor private func recordOnePacket() throws -> XCUIApplication {
        let port = try availableLoopbackPort()
        let app = XCUIApplication()
        app.launchArguments = [
            "-captureAddressSelection", "manual", "-wiredIPv4", "127.0.0.1", "-pointPort",
            String(port),
        ]
        app.launch()

        let status = app.descendants(matching: .any).matching(identifier: "capture-status")
            .firstMatch
        waitForStatus("Listening", status, in: app)
        sendPointPacket(to: port)
        let payload = app.staticTexts.containing(
            NSPredicate(format: "label BEGINSWITH %@", "Latest UDP payload,")
        ).firstMatch
        XCTAssertTrue(payload.waitForExistence(timeout: 20), app.debugDescription)
        app.buttons["Start capture"].tap()
        waitForStatus("Waiting for packets", status, in: app)
        sendPointPacket(to: port)
        waitForStatus("Recording", status, in: app)
        return app
    }

    @MainActor private func waitForStatus(
        _ text: String, _ status: XCUIElement, in app: XCUIApplication
    ) {
        let expectation = XCTNSPredicateExpectation(
            predicate: NSPredicate { _, _ in
                status.label.contains(text) || (status.value as? String)?.contains(text) == true
            }, object: nil)
        XCTAssertEqual(
            XCTWaiter.wait(for: [expectation], timeout: 20), .completed, app.debugDescription)
    }

    @MainActor private func saveAndReopenCapture(in app: XCUIApplication) {
        let saveCopy = app.buttons["capture-export"]
        XCTAssertTrue(saveCopy.waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["Packets, 1"].exists, app.debugDescription)
        let original = app.staticTexts.containing(
            NSPredicate(format: "label MATCHES %@", "hesai-.*\\.pcap")
        ).firstMatch.label
        saveCopy.tap()
        let cancel = app.buttons["Cancel"].firstMatch
        XCTAssertTrue(cancel.waitForExistence(timeout: 10))
        cancel.tap()
        XCTAssertTrue(
            app.staticTexts["Export cancelled. You can try again from Captures."].waitForExistence(
                timeout: 10))

        saveCopy.tap()
        let local = app.staticTexts["On My iPad"].firstMatch
        XCTAssertTrue(local.waitForExistence(timeout: 10))
        local.tap()
        let appFolder = app.staticTexts.containing(
            NSPredicate(format: "label BEGINSWITH %@", "velocity.report")
        ).firstMatch
        XCTAssertTrue(appFolder.waitForExistence(timeout: 10))
        appFolder.tap()
        let save = app.buttons["Save"].firstMatch
        XCTAssertTrue(save.waitForExistence(timeout: 10))
        save.tap()

        XCTAssertTrue(
            app.staticTexts["Copy saved. The original is in Captures."].waitForExistence(
                timeout: 15))
        app.navigationBars["Capture details"].buttons.firstMatch.tap()
        let originalInLibrary = app.staticTexts[original].firstMatch
        for _ in 0..<4 where !originalInLibrary.isHittable { app.swipeUp() }
        XCTAssertTrue(originalInLibrary.isHittable)
        originalInLibrary.tap()
        XCTAssertTrue(saveCopy.waitForExistence(timeout: 10))
    }

    private func availableLoopbackPort() throws -> UInt16 {
        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        XCTAssertGreaterThanOrEqual(fd, 0)
        defer { _ = Darwin.close(fd) }
        var address = loopback(port: 0)
        var length = socklen_t(MemoryLayout<sockaddr_in>.size)
        try withUnsafeMutablePointer(to: &address) { pointer in
            try pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { target in
                guard bind(fd, target, length) == 0, getsockname(fd, target, &length) == 0 else {
                    throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
                }
            }
        }
        return UInt16(bigEndian: address.sin_port)
    }

    private func loopback(port: UInt16) -> sockaddr_in {
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = port.bigEndian
        XCTAssertEqual(inet_pton(AF_INET, "127.0.0.1", &address.sin_addr), 1)
        return address
    }

    private func sendPointPacket(to port: UInt16) {
        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        XCTAssertGreaterThanOrEqual(fd, 0)
        defer { _ = Darwin.close(fd) }
        var address = loopback(port: port)

        var packet = [UInt8](repeating: 0, count: 1262)
        for offset in stride(from: 0, to: 10 * 124, by: 124) {
            packet[offset] = 0xff
            packet[offset + 1] = 0xee
        }
        let length = socklen_t(MemoryLayout<sockaddr_in>.size)
        let sent = withUnsafePointer(to: &address) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { target in
                packet.withUnsafeBytes { sendto(fd, $0.baseAddress, $0.count, 0, target, length) }
            }
        }
        XCTAssertEqual(sent, packet.count)
    }
}
