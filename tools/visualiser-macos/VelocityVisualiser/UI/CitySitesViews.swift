// CitySitesViews.swift
// The toolbar's site picker and Settings ▸ Servers' City view section
// (lidar-city-view-plan Item 5). The picker lists `city/sites.json`;
// choosing a site, or Previous and Next, switches the main view to it.

import AppKit
import SwiftUI
import UniformTypeIdentifiers

/// The open panel for a city location: a folder, or a JSON file.
@MainActor enum CityLocationPanel {
    static func choose(title: String, message: String, current: String) -> URL? {
        let panel = NSOpenPanel()
        panel.title = title
        panel.message = message
        panel.prompt = "Choose"
        panel.canChooseDirectories = true
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = false
        panel.allowedContentTypes = [.folder, .json]
        if let url = CityLocationSetting.url(for: current), url.isFileURL {
            panel.directoryURL = url.hasDirectoryPath ? url : url.deletingLastPathComponent()
        }
        return panel.runModal() == .OK ? panel.url : nil
    }
}

/// What a site's row says: its title, its date, and "not yet placed" for a
/// site without an accepted pose.
enum CitySiteText {
    static func row(_ site: CitySite) -> String {
        var parts = [site.title]
        if let recorded = site.recordedOn, !recorded.isEmpty { parts.append(recorded) }
        if !site.isPlaced { parts.append("not yet placed") }
        return parts.joined(separator: " · ")
    }
}

@available(macOS 15.0, *) struct SitePickerToolbar: View {
    /// The session only, never AppState: AppState publishes on every frame,
    /// and a menu rebuilt while it is open hangs on screen over other windows.
    @ObservedObject var city: CityViewSession

    var body: some View {
        if !city.sites.isEmpty {
            Divider().frame(height: 20)
            HStack(spacing: 4) {
                Button(action: { Task { await city.step(-1) } }) {
                    Image(systemName: "chevron.left")
                }.help("Previous site")
                SiteChoicePopover(
                    title: menuTitle, selection: city.currentSite?.id ?? "",
                    rows: city.sites.map(SiteChoiceRow.city)
                        + (city.currentSite == nil
                            ? []
                            : [
                                SiteChoiceRow(
                                    id: "", title: "No site: show what the server streams")
                            ])
                ) { id in
                    if id.isEmpty {
                        city.leaveSite()
                    } else if let site = city.sites.first(where: { $0.id == id }) {
                        Task { await city.select(site) }
                    }
                }.frame(maxWidth: 220).help(menuHelp)
                Button(action: { Task { await city.step(1) } }) {
                    Image(systemName: "chevron.right")
                }.help("Next site")
            }
        }
    }

    private var menuTitle: String {
        if let id = city.switchingTo { return "Opening \(city.index?.site(id: id)?.title ?? id)…" }
        return city.currentSite?.title ?? "Sites"
    }

    private var menuHelp: String {
        if let error = city.switchError { return error }
        return "Switch the main view to another site the connected server can play"
    }
}

/// Settings ▸ Servers ▸ City view: where the site index is, and the live
/// server of any site with a Pi in the field.
@available(macOS 15.0, *) struct CitySettingsView: View {
    @ObservedObject var city: CityViewSession
    @State private var locationText = ""
    @State private var tilesText = ""
    @State private var liveTexts: [String: String] = [:]

    var body: some View {
        Section {
            TextField(
                "City tiles", text: $tilesText,
                prompt: Text("From Gerardus; or a folder or URL to use instead")
            ).onSubmit { Task { await city.useTilesLocation(tilesText) } }
            HStack {
                Button("Choose…") {
                    guard
                        let url = CityLocationPanel.choose(
                            title: "City tiles",
                            message:
                                "Choose Gerardus's city-tiles folder or one of its epoch folders.",
                            current: tilesText)
                    else { return }
                    Task { await city.chooseTilesLocation(url) }
                }.help("Choose the tiles folder, so the app may read it")
                Button("Read tiles") { Task { await city.useTilesLocation(tilesText) } }
                Spacer()
                Text(city.tilesStatus).font(.caption).foregroundStyle(
                    city.tilesError == nil ? Color.secondary : Color.red)
            }
            TextField(
                "Site index", text: $locationText,
                prompt: Text("Bundled with the app; or a folder or URL to use instead")
            ).onSubmit { Task { await city.useSitesLocation(locationText) } }
            HStack {
                Button("Choose…") {
                    guard
                        let url = CityLocationPanel.choose(
                            title: "Site index",
                            message:
                                "Choose the folder that holds city/sites.json and the published "
                                + "scenes.", current: locationText)
                    else { return }
                    Task { await city.chooseSitesLocation(url) }
                }.help("Choose the published scenes' folder, so the app may read it").disabled(
                    city.isLoading)
                Button("Read") { Task { await city.useSitesLocation(locationText) } }.disabled(
                    city.isLoading)
                if city.isLoading { ProgressView().controlSize(.small) }
                Spacer()
                Text(status).font(.caption).foregroundStyle(
                    city.loadError == nil ? Color.secondary : Color.red)
            }
            if !city.sites.isEmpty {
                DisclosureGroup("Live servers") {
                    Text(
                        "A site with its own Pi in the field is attached to instead of replayed. "
                            + "Its address stays on this Mac."
                    ).font(.caption).foregroundStyle(.secondary)
                    ForEach(city.sites) { site in
                        TextField(
                            site.title,
                            text: Binding(
                                get: { liveTexts[site.id] ?? city.liveServerText(for: site.id) },
                                set: { liveTexts[site.id] = $0 }),
                            prompt: Text("http://pi.local:8080")
                        ).onSubmit { city.setLiveServer(liveTexts[site.id] ?? "", for: site.id) }
                    }
                }
            }
        } header: {
            Text("City view")
        } footer: {
            Text(
                "Nothing needs setting here. The tiles come from the connected Gerardus server, "
                    + "which serves its newest bake over HTTP on its gRPC port, and the site "
                    + "index is the one published when this app was built. Either field "
                    + "overrides that (\(CityViewSession.tilesLocationKey), "
                    + "\(CityViewSession.sitesLocationKey)): an http(s) URL, or a folder given "
                    + "with Choose…, as the app may read only what it is given. For tiles, an "
                    + "epoch folder, a city-tiles folder or a tileset.json; for the index, the "
                    + "folder holding city/sites.json and the published scenes, which nearby "
                    + "sites play from. Clear a field and press Return to go back to the default."
            ).font(.caption).foregroundStyle(.secondary)
        }.onAppear {
            locationText = city.sitesLocation
            tilesText = city.tilesLocation
        }.onChange(of: city.sitesLocation) { _, next in locationText = next }.onChange(
            of: city.tilesLocation
        ) { _, next in tilesText = next }
    }

    private var status: String {
        if let error = city.loadError { return error }
        if city.index == nil { return "No index read" }
        let placed = city.sites.filter(\.isPlaced).count
        let from = city.usesBundledIndex ? " · bundled with the app" : ""
        return "\(city.sites.count) sites, \(placed) placed\(from)"
    }
}

/// The toolbar's City switch: the camera over the city, with the sites.
/// Shown before the city view is set up too: then it opens Settings ▸
/// Servers, where the tiles and the site index are chosen.
@available(macOS 15.0, *) struct CityModeToolbarButton: View {
    @ObservedObject var city: CityViewSession
    @Environment(\.openSettings) private var openSettings

    static let setUpHelp =
        "Set up the city view: choose the city tiles and the site index in Settings ▸ Servers"

    var body: some View {
        if city.canShowCity {
            Toggle(isOn: Binding(get: { city.isCityMode }, set: { city.setCityMode($0) })) {
                Label("City", systemImage: "building.2")
            }.toggleStyle(.button).help(
                "Show the city: its streets, its buildings and every site with data")
        } else {
            Button {
                SettingsTab.select(.servers)
                openSettings()
            } label: {
                Label("City", systemImage: "building.2")
            }.help(Self.setUpHelp).foregroundStyle(.secondary)
        }
    }
}

/// City mode's markers, street names, Lanes to review list and line of
/// copy, over the 3D view.
@available(macOS 15.0, *) struct CityOverlayView: View {
    @ObservedObject var city: CityViewSession
    let lanes: LaneReviewSession
    /// The playing site's clock, from the stream's timestamp.
    var clock: String?

    var body: some View {
        if city.isCityMode {
            ZStack(alignment: .topLeading) {
                CityLiveOverlayView(city: city, live: city.live, lanes: lanes, clock: clock)
                VStack {
                    HStack {
                        Spacer()
                        LaneReviewList(lanes: lanes, alignment: lanes.alignment)
                    }
                    Spacer()
                }.padding(10)
                VStack(spacing: 6) {
                    CitySwitchBanner(city: city)
                    Spacer()
                    Text(SeparationCopy.line).font(.caption).foregroundStyle(.secondary).padding(
                        .horizontal, 10
                    ).padding(.vertical, 5).background(.ultraThinMaterial, in: Capsule()).padding(
                        .bottom, 10
                    ).allowsHitTesting(false)
                }.frame(maxWidth: .infinity).padding(.top, 10)
            }
        }
    }
}

/// The markers and street names, redrawn as the camera moves.
@available(macOS 15.0, *) struct CityLiveOverlayView: View {
    let city: CityViewSession
    @ObservedObject var live: CityLiveOverlay
    @ObservedObject var lanes: LaneReviewSession
    var clock: String?

    var body: some View {
        ForEach(live.overlay.streets) { label in
            Text(label.name).font(.system(size: label.arterial ? 11 : 9.5, weight: .medium))
                .foregroundStyle(Color.white.opacity(label.arterial ? 0.85 : 0.65)).shadow(
                    color: .black, radius: 1.5
                ).fixedSize().rotationEffect(.degrees(label.angleDeg)).position(label.screen)
                .allowsHitTesting(false)
        }
        ForEach(live.overlay.markers) { marker in
            let outstanding = lanes.outstanding(siteID: marker.id)
            CityMarkerLabel(
                marker: marker, clock: marker.focused ? clock : live.siteClocks[marker.id],
                outstanding: outstanding
            ).contentShape(Rectangle())
                // A tap, not a Button: the marker moves under the pointer as
                // the camera does, and a Button whose frame moves between
                // press and release cancels the press, so the click blinked
                // and did nothing.
                .onTapGesture {
                    guard let site = city.index?.site(id: marker.id) else { return }
                    Task { await city.select(site) }
                }.fixedSize().position(x: marker.screen.x, y: marker.screen.y - 14).help(
                    CityMarkerText.help(marker, outstanding: outstanding))
        }
    }
}

/// The switch under way, or why the last one failed, so a click that
/// cannot open a site says so instead of doing nothing.
@available(macOS 15.0, *) struct CitySwitchBanner: View {
    @ObservedObject var city: CityViewSession

    var body: some View {
        if let id = city.switchingTo {
            HStack(spacing: 6) {
                ProgressView().controlSize(.small)
                Text("Opening \(city.index?.site(id: id)?.title ?? id)…").font(.caption)
            }.padding(.horizontal, 10).padding(.vertical, 5).background(
                .ultraThinMaterial, in: Capsule())
        } else if let error = city.switchError {
            HStack(spacing: 6) {
                Image(systemName: "exclamationmark.triangle").foregroundStyle(.orange)
                Text(error).font(.caption).lineLimit(2)
                Button {
                    city.dismissSwitchError()
                } label: {
                    Image(systemName: "xmark.circle.fill")
                }.buttonStyle(.plain).help("Dismiss")
            }.padding(.horizontal, 10).padding(.vertical, 5).background(
                .ultraThinMaterial, in: Capsule()
            ).frame(maxWidth: 520)
        }
    }
}

/// What a marker says on hover.
enum CityMarkerText {
    static func help(_ marker: CityMarker, outstanding: Int?) -> String {
        guard marker.placed else { return "Not yet placed: \(marker.title) has no accepted pose" }
        var text = "Switch to \(marker.title) and fly there"
        if let n = outstanding, n > 0 {
            text += ". \(n) lane proposal\(n == 1 ? "" : "s") to review"
        }
        return text
    }
}

struct CityMarkerLabel: View {
    let marker: CityMarker
    let clock: String?
    /// Lane proposals neither adopted nor rejected; shown when not zero.
    var outstanding: Int?

    var body: some View {
        VStack(spacing: 1) {
            HStack(spacing: 4) {
                Text(marker.title).font(
                    .system(size: 11, weight: marker.focused ? .bold : .semibold))
                if let n = outstanding, n > 0 {
                    Text("\(n)").font(.system(size: 9.5, weight: .bold).monospacedDigit()).padding(
                        .horizontal, 4
                    ).padding(.vertical, 0.5).background(Capsule().fill(Color.orange.opacity(0.85)))
                }
            }
            Text(subtitle).font(.system(size: 9.5)).foregroundStyle(.secondary)
        }.padding(.horizontal, 6).padding(.vertical, 3).background(
            RoundedRectangle(cornerRadius: 5).fill(
                marker.focused ? Color.accentColor.opacity(0.35) : Color.black.opacity(0.55))
        ).overlay(
            RoundedRectangle(cornerRadius: 5).stroke(
                marker.placed ? Color.white.opacity(0.5) : Color.orange.opacity(0.8),
                style: StrokeStyle(lineWidth: 1, dash: marker.placed ? [] : [3, 2]))
        ).foregroundStyle(.white)
    }

    /// Its own date, and the playing site's own clock: sites recorded on
    /// different days are never shown as one moment.
    private var subtitle: String {
        var parts = [String]()
        if !marker.date.isEmpty { parts.append(marker.date) }
        if let clock { parts.append(clock) }
        if !marker.placed { parts.append("not yet placed") }
        return parts.joined(separator: " · ")
    }
}

/// City mode's Lanes to review list (lidar-lane-field-batch-plan Item 6):
/// each placed site's lane proposals by grade and what is left to review,
/// most outstanding first. A row opens the site's painter with Proposals on.
@available(macOS 15.0, *) struct LaneReviewList: View {
    @ObservedObject var lanes: LaneReviewSession
    /// Observed for the reason the list gives when Gerardus cannot count.
    @ObservedObject var alignment: AlignmentSession
    @State private var collapsed = false

    static let width: CGFloat = 300

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            header
            if !collapsed { content }
        }.padding(10).frame(width: Self.width, alignment: .leading).background(
            .ultraThinMaterial, in: RoundedRectangle(cornerRadius: 8))
    }

    private var header: some View {
        HStack(spacing: 6) {
            Text("Lanes to review").font(.headline)
            if lanes.isReading { ProgressView().controlSize(.small) }
            Spacer()
            Button {
                collapsed.toggle()
            } label: {
                Image(systemName: collapsed ? "chevron.down" : "chevron.up")
            }.buttonStyle(.plain).help(collapsed ? "Show the list" : "Hide the list")
        }
    }

    @ViewBuilder private var content: some View {
        if let reason = lanes.reason {
            Text(reason).font(.caption).foregroundStyle(.secondary).fixedSize(
                horizontal: false, vertical: true)
        } else {
            columns
            ScrollView {
                VStack(spacing: 2) {
                    ForEach(lanes.rows) { row in
                        LaneReviewRowView(
                            row: row, opening: lanes.opening == row.id,
                            disabled: lanes.opening != nil
                        ) { Task { await lanes.open(row.site) } }
                    }
                }
            }.frame(maxHeight: 300)
        }
        if let id = lanes.opening {
            HStack(spacing: 6) {
                ProgressView().controlSize(.small)
                Text("Opening \(lanes.rows.first { $0.id == id }?.site.title ?? id)\u{2026}").font(
                    .caption)
            }
        } else if let error = lanes.openError {
            HStack(alignment: .top, spacing: 6) {
                Image(systemName: "exclamationmark.triangle").foregroundStyle(.orange)
                Text(error).font(.caption).fixedSize(horizontal: false, vertical: true)
                Spacer()
                Button {
                    lanes.dismissOpenError()
                } label: {
                    Image(systemName: "xmark.circle.fill")
                }.buttonStyle(.plain).help("Dismiss")
            }
        }
    }

    private var columns: some View {
        HStack(spacing: 6) {
            Text("Site").frame(maxWidth: .infinity, alignment: .leading)
            Text("High").frame(width: LaneReviewRowView.countWidth, alignment: .trailing)
            Text("Medium").frame(width: LaneReviewRowView.countWidth, alignment: .trailing)
            Text("Outstanding").frame(
                width: LaneReviewRowView.outstandingWidth, alignment: .trailing)
        }.font(.caption2).foregroundStyle(.secondary)
    }
}

/// One site's row: its counts, or that they are being read, or why not.
@available(macOS 15.0, *) struct LaneReviewRowView: View {
    let row: LaneReviewRow
    let opening: Bool
    let disabled: Bool
    let action: () -> Void

    static let countWidth: CGFloat = 46
    static let outstandingWidth: CGFloat = 72

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Text(row.site.title).lineLimit(1).truncationMode(.tail).frame(
                    maxWidth: .infinity, alignment: .leading)
                cells
            }.font(.caption).padding(.vertical, 3).padding(.horizontal, 4).contentShape(Rectangle())
                .background(
                    RoundedRectangle(cornerRadius: 4).fill(
                        opening ? Color.accentColor.opacity(0.3) : Color.clear))
        }.buttonStyle(.plain).disabled(disabled).help(help)
    }

    @ViewBuilder private var cells: some View {
        switch row.entry {
        case .counted(let c):
            Text("\(c.high)").frame(width: Self.countWidth, alignment: .trailing)
            Text("\(c.medium)").frame(width: Self.countWidth, alignment: .trailing)
            Text("\(c.outstanding)").fontWeight(c.outstanding > 0 ? .bold : .regular).frame(
                width: Self.outstandingWidth, alignment: .trailing)
        case .failed:
            Text("Not read").foregroundStyle(.orange).frame(
                width: Self.countWidth * 2 + Self.outstandingWidth + 12, alignment: .trailing)
        case .reading, nil:
            Text("Reading\u{2026}").foregroundStyle(.secondary).frame(
                width: Self.countWidth * 2 + Self.outstandingWidth + 12, alignment: .trailing)
        }
    }

    private var help: String {
        let open = "Open \(row.site.title) in the street painter with Proposals on"
        switch row.entry {
        case .counted(let c): return "\(c.summary). \(open)"
        case .failed(let why): return "Proposals not read: \(why). \(open)"
        case .reading, nil: return "Reading the proposals. \(open)"
        }
    }
}

/// A bounded, searchable site list. Native menus rebuilt by live frame
/// updates can remain above other applications after focus changes.
struct SiteChoiceRow: Identifiable {
    let id: String
    let title: String
    var l16Token = ""

    static func alignment(_ site: AlignmentSite) -> Self {
        Self(id: site.id, title: "\(site.name) · \(site.l16Display)", l16Token: site.l16Token)
    }

    static func city(_ site: CitySite) -> Self {
        Self(id: site.id, title: CitySiteText.row(site), l16Token: site.cells.l16)
    }

    /// The cell narrows the list. Only the selected row identifies a clip.
    func matches(_ query: String) -> Bool {
        let term = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if term.isEmpty || title.localizedCaseInsensitiveContains(term) { return true }
        guard !l16Token.isEmpty else { return false }
        let suffix = term.dropFirst(5)
        let token = suffix.first == "-" ? String(term.prefix(5) + suffix.dropFirst()) : term
        return l16Token.localizedCaseInsensitiveContains(token)
    }
}

@available(macOS 15.0, *) struct SiteChoicePopover: View {
    let title: String
    let selection: String
    let rows: [SiteChoiceRow]
    var accessibilityTitle = "Choose site"
    var searchPrompt = "Find a site"
    let choose: (String) -> Void
    @State private var presented = false
    @State private var search = ""

    var body: some View {
        Button {
            search = ""
            presented.toggle()
        } label: {
            HStack {
                Text(title).lineLimit(1)
                Spacer(minLength: 4)
                Image(systemName: "chevron.down")
            }
        }.accessibilityLabel(accessibilityTitle).popover(isPresented: $presented) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    TextField(searchPrompt, text: $search).textFieldStyle(.roundedBorder)
                    Button("Close") { presented = false }
                }
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 2) {
                        ForEach(rows.filter { $0.matches(search) }) { row in
                            Button {
                                presented = false
                                choose(row.id)
                            } label: {
                                HStack {
                                    Image(
                                        systemName: row.id == selection
                                            ? "checkmark.circle.fill" : "circle")
                                    Text(row.title).multilineTextAlignment(.leading)
                                    Spacer()
                                }.frame(maxWidth: .infinity, alignment: .leading).padding(6)
                            }.buttonStyle(.plain)
                        }
                    }
                }
            }.padding(12).frame(width: 360, height: min(420, CGFloat(rows.count * 38 + 64)))
                .onExitCommand { presented = false }
        }.onReceive(
            NotificationCenter.default.publisher(for: NSApplication.didResignActiveNotification)
        ) { _ in presented = false }.onChange(of: selection) { _, _ in presented = false }
            .onDisappear { presented = false }
    }
}
