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
        let stop = app.buttons["capture-stop"]
        stop.tap()
        let alert = app.alerts["Stop this capture?"]
        XCTAssertTrue(alert.waitForExistence(timeout: 10))
        alert.buttons["Keep recording"].firstMatch.tap()
        XCTAssertTrue(stop.isEnabled)
        confirmStop(in: app)
        saveAndReopenCapture(in: app)
    }

    @MainActor func testLiveStorageAndBackgroundStop() throws {
        continueAfterFailure = false
        let app = try recordOnePacket()
        XCTAssertTrue(
            app.staticTexts["Packet arrival rate"].firstMatch.exists, app.debugDescription)
        let gauge = app.descendants(matching: .any).matching(
            NSPredicate(format: "label == %@", "Live arrival rate")
        ).firstMatch
        XCTAssertTrue(gauge.waitForExistence(timeout: 10), app.debugDescription)
        XCTAssertTrue((gauge.value as? String)?.contains("packets per second") == true)
        XCTAssertTrue(app.staticTexts["Recording"].firstMatch.exists)

        if !app.staticTexts.containing(
            NSPredicate(format: "label BEGINSWITH %@", "Available for recording")
        ).firstMatch.exists {
            app.buttons["capture-storage"].firstMatch.tap()
        }
        for title in [
            "Available for recording", "Filesystem free space", "Capture size",
            "Time to storage stop",
        ] {
            let row = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", title))
                .firstMatch
            XCTAssertTrue(row.exists, app.debugDescription)
        }

        let diagnostics = app.buttons["capture-timing"].firstMatch
        XCTAssertTrue(diagnostics.waitForExistence(timeout: 10), app.debugDescription)
        diagnostics.tap()
        for title in [
            "Peak buffered", "Longest receive gap", "Longest socket delay",
            "Arrival jitter", "Kernel timestamps", "App timestamps",
        ] {
            let row = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", title))
                .firstMatch
            XCTAssertTrue(row.waitForExistence(timeout: 5), app.debugDescription)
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
        XCTAssertTrue(app.buttons["capture-start"].waitForExistence(timeout: 10))
    }

    @MainActor func testChooseOneStreamFromListeningRange() throws {
        continueAfterFailure = false
        let ports = try availableLoopbackRange()
        let app = XCUIApplication()
        app.launchArguments = [
            "-captureAddressSelection", "manual", "-wiredIPv4", "127.0.0.1", "-pointPort",
            String(ports.lowerBound), "-listenerLastPort", String(ports.upperBound),
            "-capturePayloadMode", "udp",
        ]
        app.launch()
        let status = app.descendants(matching: .any)["capture-status"].firstMatch
        waitForStatus("Listening", status, in: app)
        let longerWindow = app.segmentedControls["discovery-window"].buttons["Last 5 minutes"]
        XCTAssertTrue(longerWindow.waitForExistence(timeout: 10), app.debugDescription)
        longerWindow.tap()
        sendPacket([1, 2, 3], to: ports.lowerBound)
        sendPacket([4, 5, 6, 7], to: ports.upperBound)
        for port in ports {
            XCTAssertTrue(
                app.buttons["observed-stream-127.0.0.1-\(port)"].waitForExistence(timeout: 10))
        }

        app.buttons["observed-stream-127.0.0.1-\(ports.upperBound)"].tap()
        let stream = app.buttons["recording-stream"]
        let selection = "UDP \(ports.upperBound) · 127.0.0.1"
        XCTAssertEqual(stream.value as? String, selection)
        app.terminate()
        app.launch()
        waitForStatus("Listening", status, in: app)
        XCTAssertEqual(stream.value as? String, selection)
        app.buttons["capture-start"].tap()
        waitForStatus("Waiting for packets", status, in: app)
        sendPacket([8], to: ports.lowerBound)
        sendPacket([9, 10], to: ports.upperBound)
        waitForStatus("Recording", status, in: app)
        confirmStop(in: app)
        XCTAssertTrue(
            app.staticTexts["Packets, 1"].waitForExistence(timeout: 15), app.debugDescription)
    }

    @MainActor private func recordOnePacket() throws -> XCUIApplication {
        let port = try availableLoopbackPort()
        let app = XCUIApplication()
        app.launchArguments = [
            "-captureAddressSelection", "manual", "-wiredIPv4", "127.0.0.1", "-pointPort",
            String(port), "-listenerLastPort", "0", "-captureDestinationPort", "0", "-captureSourceIPv4", "",
            "-capturePayloadMode", "pandar40P",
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
        app.buttons["capture-start"].tap()
        waitForStatus("Waiting for packets", status, in: app)
        sendPointPacket(to: port)
        waitForStatus("Recording", status, in: app)
        return app
    }

    @MainActor private func confirmStop(in app: XCUIApplication) {
        app.buttons["capture-stop"].tap()
        let action = app.alerts["Stop this capture?"].buttons["Stop and save"].firstMatch
        XCTAssertTrue(action.waitForExistence(timeout: 10), app.debugDescription)
        action.tap()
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
            NSPredicate(format: "label BEGINSWITH %@", "p-Capture")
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
        let day = openLatestDay(in: app)
        XCTAssertTrue(app.navigationBars[day].exists)
        let originalInLibrary = app.staticTexts[original].firstMatch
        XCTAssertTrue(originalInLibrary.isHittable)
        originalInLibrary.tap()
        XCTAssertTrue(saveCopy.waitForExistence(timeout: 10))
    }

    @MainActor func testDeleteOneFileThenDeleteDay() throws {
        continueAfterFailure = false
        let app = try recordOnePacket()
        confirmStop(in: app)
        let file = app.staticTexts.containing(
            NSPredicate(format: "label MATCHES %@", "hesai-.*\\.pcap")
        ).firstMatch
        XCTAssertTrue(file.waitForExistence(timeout: 15))
        let firstName = file.label

        _ = try recordOnePacket()
        confirmStop(in: app)
        XCTAssertTrue(file.waitForExistence(timeout: 15))
        let secondName = file.label
        XCTAssertNotEqual(firstName, secondName)
        let deleteFile = app.buttons["Delete File…"]
        scrollTo(deleteFile, in: app, x: 0.6)
        deleteFile.tap()
        let fileAlert = app.alerts["Delete this capture file?"]
        XCTAssertTrue(fileAlert.waitForExistence(timeout: 10))
        fileAlert.buttons["Cancel"].firstMatch.tap()
        XCTAssertTrue(file.exists)
        deleteFile.tap()
        fileAlert.buttons["Delete File"].firstMatch.tap()

        let day = openLatestDay(in: app)
        XCTAssertTrue(app.staticTexts[firstName].exists)
        XCTAssertFalse(app.staticTexts[secondName].exists)
        let deleteDay = app.buttons["Delete Day…"]
        scrollTo(deleteDay, in: app, x: 0.5)
        deleteDay.tap()
        let dayAlert = app.alerts["Delete all captures for this day?"]
        XCTAssertTrue(dayAlert.waitForExistence(timeout: 10))
        dayAlert.buttons["Delete Day"].firstMatch.tap()
        XCTAssertTrue(app.navigationBars["p-Capture"].waitForExistence(timeout: 10))
        XCTAssertFalse(app.buttons["capture-day-\(day)"].exists)
    }

    @MainActor private func openLatestDay(in app: XCUIApplication) -> String {
        let row = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "capture-day-")).firstMatch
        scrollTo(row, in: app)
        let id = String(row.identifier.dropFirst("capture-day-".count))
        XCTAssertNotNil(id.range(of: #"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"#, options: .regularExpression))
        row.tap()
        return id
    }

    @MainActor private func scrollTo(_ element: XCUIElement, in app: XCUIApplication, x: CGFloat = 0.25) {
        for _ in 0..<6 where !element.isHittable {
            let start = app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: 0.84))
            let end = app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: 0.43))
            start.press(forDuration: 0.05, thenDragTo: end)
        }
        XCTAssertTrue(element.isHittable, app.debugDescription)
    }

    private func availableLoopbackRange() throws -> ClosedRange<UInt16> {
        for _ in 0..<12 {
            let port = try availableLoopbackPort()
            if port < UInt16.max, let next = try? availableLoopbackPort(port + 1) {
                return port...next
            }
        }
        throw POSIXError(.EADDRINUSE)
    }

    private func availableLoopbackPort(_ requested: UInt16 = 0) throws -> UInt16 {
        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        XCTAssertGreaterThanOrEqual(fd, 0)
        defer { _ = Darwin.close(fd) }
        var address = loopback(port: requested)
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
        var packet = [UInt8](repeating: 0, count: 1262)
        for offset in stride(from: 0, to: 10 * 124, by: 124) {
            packet[offset] = 0xff
            packet[offset + 1] = 0xee
        }
        sendPacket(packet, to: port)
    }

    private func sendPacket(_ packet: [UInt8], to port: UInt16) {
        let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        XCTAssertGreaterThanOrEqual(fd, 0)
        defer { _ = Darwin.close(fd) }
        var address = loopback(port: port)
        let length = socklen_t(MemoryLayout<sockaddr_in>.size)
        let sent = withUnsafePointer(to: &address) { pointer in
            pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { target in
                packet.withUnsafeBytes { sendto(fd, $0.baseAddress, $0.count, 0, target, length) }
            }
        }
        XCTAssertEqual(sent, packet.count)
    }
}
