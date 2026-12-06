// VelocityVisualiserApp.swift
// Main entry point for the Velocity Visualiser macOS application.
//
// This app provides 3D visualisation of LiDAR point clouds, tracks, and
// debug overlays from the velocity.report tracking pipeline via gRPC.
//
// Note: "AttributeGraph: cycle detected" warnings on startup are a known
// SwiftUI bug in macOS 15.x affecting apps using @EnvironmentObject with
// Commands. These warnings are harmless and don't affect functionality.
// See: https://developer.apple.com/forums/thread/738596

import SwiftUI

private let appLogger = DevLogger(category: "App")

@main struct VelocityVisualiserApp: App {
    @NSApplicationDelegateAdaptor(QuitGuard.self) private var quitGuard
    @StateObject private var appState = AppState()
    private static let watchdog = MainThreadWatchdog()

    /// The main window's title, and so its item in the Window menu.
    static let mainWindowTitle = "VelocityVisualiser"

    var body: some Scene {
        // The main window. A Window rather than a WindowGroup: there is one
        // AppState and one stream to draw, and a Window scene has an item in
        // the Window menu that brings the window back once it is closed. A
        // WindowGroup's only way back is File > New Window, which the
        // commands below replace with Reconnect.
        Window(Self.mainWindowTitle, id: "main") {
            if AppState.isRunningUnderXCTest {
                EmptyView()
            } else {
                ContentView().environmentObject(appState).task {
                    await RoadReviewAutopilot.runIfRequested(appState)
                }
            }
        }.commands {
            // Use simple commands without observing state changes
            // to minimize AttributeGraph cycles
            AppCommands(appState: appState)
        }

        // The windows below are not restored at launch. macOS reopens the
        // windows that were open at quit, and SwiftUI opens the main window
        // only when it restores none, so a restored About or Annotation
        // window kept the main window closed from one launch to the next.
        // Neither loses anything: the Annotation window opens empty.
        Window("About VelocityVisualiser.app", id: "about") { AboutView() }.windowResizability(
            .contentSize
        ).defaultPosition(.center).restorationBehavior(.disabled)

        // Annotation gets its own window rather than a pane in ContentView.
        // It edits an immutable pack of points read off disk, where the main
        // view draws a stream, and it wants the room for an editing view, a
        // confirming view and a 3D view at once. It is given AppState so that
        // the two windows can be kept on the same frame; it draws nothing
        // from the stream.
        WindowGroup("Annotation", id: "annotation") {
            AnnotationWindow().environmentObject(appState)
        }.defaultSize(width: 1560, height: 940).restorationBehavior(.disabled)

        Window("Follower review", id: "following-review") {
            FollowingReviewWindow().environmentObject(appState)
        }.defaultSize(width: 1080, height: 880).restorationBehavior(.disabled)

        // Settings (⌘,) ▸ Servers: velocity.report and Gerardus, where each
        // is, whether it answers and what it is, and the street painter's
        // author. The main window's status indicator opens it.
        Settings { if !AppState.isRunningUnderXCTest { SettingsView(appState: appState) } }
    }

    init() {
        // Before anything logs. Redirected stdout is block-buffered, so without
        // this the app's own output reaches a log file late, in 4 KB chunks,
        // and truncated mid-line when the process is killed.
        AppLog.configure()

        // Independent of the frame stream on purpose: when the stream stalls,
        // this is the only thing that can say whether the main thread stalled
        // with it.
        if !AppState.isRunningUnderXCTest { VelocityVisualiserApp.watchdog.start() }

        // Disable the macOS default tab bar (removes "Show Tab Bar" from View menu)
        NSWindow.allowsAutomaticWindowTabbing = false

        NotificationCenter.default.addObserver(
            forName: NSApplication.willTerminateNotification, object: nil, queue: .main
        ) { _ in appLogger.info("Application terminating, goodbye 👋") }
    }
}

// MARK: - Unified Commands (minimizes AttributeGraph cycles)

struct AppCommands: Commands {
    let appState: AppState
    @Environment(\.openWindow) private var openWindow
    /// Set while the annotation window is the one in front. The keys below
    /// have no modifier and are bound app-wide, so with that window in front
    /// they are given its meaning: its samples, its brush.
    @FocusedValue(\.annotationSession) private var annotationSession

    /// True while a text field is being edited: the keys then belong to it.
    static var textHasFocus: Bool { NSApp.keyWindow?.firstResponder is NSTextView }

    var body: some Commands {
        // About panel
        CommandGroup(replacing: .appInfo) {
            Button("About VelocityVisualiser.app") { openWindow(id: "about") }
        }

        // View menu. Replacing .toolbar drops the macOS defaults (tab bar,
        // toolbar customisation) and puts our own items in their place.
        CommandGroup(replacing: .toolbar) {
            Button("Clear") { appState.clearAll() }.keyboardShortcut(
                "k", modifiers: [.command, .shift])
            Divider()
            // The camera pane: orbit the view round an ellipse, or fly it.
            Toggle(
                "Camera Pane",
                isOn: Binding(
                    get: { appState.showCameraPane }, set: { appState.showCameraPane = $0 })
            ).keyboardShortcut("c", modifiers: [.command, .option])
        }
        CommandGroup(replacing: .sidebar) {}

        // Undo and redo. With the annotation window in front they are its
        // selection history; anywhere else they go to whatever has the focus,
        // as the standard items they replace would, so a text field still
        // undoes its typing.
        CommandGroup(replacing: .undoRedo) {
            Button("Undo") {
                guard let annotationSession, !AppCommands.textHasFocus else {
                    NSApp.sendAction(Selector(("undo:")), to: nil, from: nil)
                    return
                }
                annotationSession.undo()
            }.keyboardShortcut("z", modifiers: .command)
            Button("Redo") {
                guard let annotationSession, !AppCommands.textHasFocus else {
                    NSApp.sendAction(Selector(("redo:")), to: nil, from: nil)
                    return
                }
                annotationSession.redo()
            }.keyboardShortcut("z", modifiers: [.command, .shift])
        }

        // Connection. The app connects at launch and retries by itself;
        // this is the manual retry, which also starts the backoff afresh.
        // There is no Disconnect: the indicator reports the connection, and
        // Settings ▸ Servers says where it goes.
        CommandGroup(replacing: .newItem) {
            Button("Reconnect") { appState.reconnect() }.keyboardShortcut("r", modifiers: .command)
        }

        // Playback commands
        CommandMenu("Playback") {
            Button("Play/Pause") { appState.togglePlayPause() }.keyboardShortcut(" ", modifiers: [])

            Button("Step Forward") {
                guard let annotationSession else { return appState.stepForward() }
                // Refused when the sample has unsaved changes. The window says
                // so; from a key press, a beep is what says the key was heard.
                if annotationSession.stepForward() != nil { NSSound.beep() }
            }.keyboardShortcut(".", modifiers: [])

            Button("Step Backward") {
                guard let annotationSession else { return appState.stepBackward() }
                if annotationSession.stepBackward() != nil { NSSound.beep() }
            }.keyboardShortcut(",", modifiers: [])

            Divider()

            Button("Increase Rate") {
                guard let annotationSession else { return appState.increaseRate() }
                annotationSession.adjustBrushSize(
                    steps: 1, eventTimestamp: NSApp.currentEvent?.timestamp)
            }.keyboardShortcut("]", modifiers: [])

            Button("Decrease Rate") {
                guard let annotationSession else { return appState.decreaseRate() }
                annotationSession.adjustBrushSize(
                    steps: -1, eventTimestamp: NSApp.currentEvent?.timestamp)
            }.keyboardShortcut("[", modifiers: [])

            Divider()

            // Time display mode — explicit buttons because Picker in Commands
            // doesn't reliably call its setter (AppCommands is not @ObservedObject).
            Button("Elapsed Time") { appState.timeDisplayMode = .elapsed }
            Button("Remaining Time") { appState.timeDisplayMode = .remaining }
            Button("Frame Index") { appState.timeDisplayMode = .frames }
        }

        // Overlay commands - use direct bindings
        CommandMenu("Overlays") {
            Toggle(
                "Points",
                isOn: Binding(get: { appState.showPoints }, set: { appState.showPoints = $0 })
            ).keyboardShortcut("p", modifiers: [])

            Toggle(
                "Boxes",
                isOn: Binding(get: { appState.showBoxes }, set: { appState.showBoxes = $0 })
            ).keyboardShortcut("b", modifiers: [])

            Toggle(
                "Trails",
                isOn: Binding(get: { appState.showTrails }, set: { appState.showTrails = $0 })
            ).keyboardShortcut("t", modifiers: [])

            Toggle(
                "Velocity",
                isOn: Binding(get: { appState.showVelocity }, set: { appState.showVelocity = $0 })
            ).keyboardShortcut("v", modifiers: [])

            Toggle(
                "Grid", isOn: Binding(get: { appState.showGrid }, set: { appState.showGrid = $0 })
            ).keyboardShortcut("g", modifiers: [])

            Toggle(
                "City Tiles",
                isOn: Binding(get: { appState.showCityTiles }, set: { appState.showCityTiles = $0 })
            )

            Toggle(
                "Labels",
                isOn: Binding(
                    get: { appState.showTrackLabels }, set: { appState.showTrackLabels = $0 })
            ).keyboardShortcut("l", modifiers: [])
        }

        // Annotation. A menu item rather than a toolbar button because the
        // window it opens is not a mode of the main view: opening it must not
        // disturb whatever the main window is showing.
        CommandMenu("Annotation") {
            Button("New Annotation Window") { openWindow(id: "annotation") }.keyboardShortcut(
                "a", modifiers: [.command, .shift])
        }

        // Label commands — classification shortcuts at root level
        CommandMenu("Labels") {
            ForEach(Array(LabelPanelView.objectClasses.enumerated()), id: \.offset) {
                index, entry in
                Button(entry.name) { appState.assignLabel(entry.name) }.keyboardShortcut(
                    KeyEquivalent(Character(String(index + 1))), modifiers: [])
            }
        }
    }
}
