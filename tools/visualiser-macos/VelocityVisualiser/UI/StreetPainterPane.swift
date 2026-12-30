// StreetPainterPane.swift
// The alignment pane's paint mode: the street painter's tools, the selected
// mark, the layers drawn under the marks, and Save. Shown in place of the
// alignment sections while painting (StreetPainterSession).

import SwiftUI
import UniformTypeIdentifiers

/// The toolbar's switch into paint mode. Draws nothing unless Gerardus answered.
@available(macOS 15.0, *) struct StreetPaintToolbarButton: View {
    @ObservedObject var painter: StreetPainterSession
    @ObservedObject var session: AlignmentSession
    @EnvironmentObject var appState: AppState

    var body: some View {
        if session.isAvailable {
            Toggle(isOn: painting) { Label("Paint streets", systemImage: "paintbrush.pointed") }
                .toggleStyle(.button).disabled(!painter.isPainting && !painter.canPaint).help(
                    painter.paintBlocker
                        ?? "Mark the site's surfaces, lanes, spaces and driveways from above")
        }
    }

    private var painting: Binding<Bool> {
        Binding(get: { painter.isPainting }, set: { _ in appState.toggleStreetPainting() })
    }
}

@available(macOS 15.0, *) struct StreetPainterPane: View {
    @EnvironmentObject var appState: AppState
    @ObservedObject var painter: StreetPainterSession
    @ObservedObject var session: AlignmentSession
    @AppStorage(StreetPainterSession.authorKey) private var author = ""
    @State private var zoneLane = ""
    @State private var zoneCrossing = ""
    @State private var zoneDepth = 4.5
    @State private var widthText = ""

    var body: some View {
        ScrollView(.vertical) {
            VStack(alignment: .leading, spacing: 14) {
                statusSection
                Divider()
                LaneStepsSection(
                    painter: painter, traffic: painter.traffic, proposals: painter.proposals,
                    session: session)
                Divider()
                StreetTrafficSection(painter: painter, traffic: painter.traffic, session: session)
                if painter.proposals.serverSupports {
                    Divider()
                    StreetProposalsSection(painter: painter, proposals: painter.proposals)
                }
                Divider()
                toolSection
                if painter.selected != nil {
                    Divider()
                    selectedSection
                }
                Divider()
                saveSection
                Divider()
                marksSection
                Divider()
                layersSection
                Spacer()
            }.padding()
        }
    }

    // MARK: Status

    private var statusSection: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text("Street use").font(.subheadline.weight(.semibold))
                if painter.isLoading { ProgressView().controlSize(.small) }
                Spacer()
                Button(action: { Task { await painter.load() } }) {
                    Image(systemName: "arrow.clockwise")
                }.buttonStyle(.borderless).disabled(painter.isLoading || painter.edit.isDirty).help(
                    painter.edit.isDirty
                        ? "Save or revert the changes first" : "Read this site's marks again")
            }
            Text(statusLine).font(.caption).foregroundStyle(.secondary)
            Button("Review tracks / following…") { appState.openTrackReview() }.help(
                "Leave painting to select tracks, save labels and inspect following evidence. Street edits are retained."
            )
            Text(
                "Top-down over the placed reference, north up. Drag to pan, scroll to zoom; the view does not turn while painting."
            ).font(.caption2).foregroundStyle(.secondary).fixedSize(
                horizontal: false, vertical: true)
            if painter.skipped > 0 {
                Text(
                    "\(painter.skipped) feature\(painter.skipped == 1 ? "" : "s") could not be read and \(painter.skipped == 1 ? "is" : "are") not drawn."
                ).font(.caption2).foregroundStyle(.orange)
            }
            if let error = painter.errorMessage {
                if painter.hasPendingSave {
                    Button("Discard draft and reload") { Task { await painter.load() } }.disabled(
                        painter.isLoading || painter.isSaving)
                }
                Text(error).font(.caption).foregroundStyle(.red).textSelection(.enabled)
            }
        }
    }

    private var statusLine: String {
        let n = painter.edit.marks.count
        let pending = painter.edit.pendingEdits.count
        var line = "\(n) mark\(n == 1 ? "" : "s")"
        if pending > 0 { line += " · \(pending) unsaved change\(pending == 1 ? "" : "s")" }
        return line
    }

    // MARK: Tools

    private var toolSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Picker("Tool", selection: $painter.tool) {
                ForEach(
                    StreetPaintTool.allCases.filter {
                        ($0 != .stopLine || (session.serverInfo?.streetUseRulesVersion ?? 0) >= 2)
                            && ($0 != .kerbOverride || painter.supportsKerbOverrides)
                    }
                ) { tool in Image(systemName: tool.symbol).help(tool.label).tag(tool) }
            }.pickerStyle(.segmented).labelsHidden()
            Text(painter.tool.label).font(.callout.weight(.medium))
            Text(painter.tool.hint).font(.caption2).foregroundStyle(.secondary).fixedSize(
                horizontal: false, vertical: true)
            if let message = painter.joinMessage {
                Text(message).font(.caption2).foregroundStyle(.orange).fixedSize(
                    horizontal: false, vertical: true)
            }
            toolFields
            if !painter.drawing.isEmpty {
                HStack {
                    Text(
                        "\(painter.drawing.count) vertex\(painter.drawing.count == 1 ? "" : "es") placed"
                    ).font(.caption)
                    Spacer()
                    if !painter.tool.finishesAtTwo {
                        Button("Finish") { painter.finishDrawing() }.controlSize(.small)
                    }
                    Button("Cancel") { painter.cancelDrawing() }.controlSize(.small)
                }
            }
            HStack {
                Button(action: painter.undo) { Label("Undo", systemImage: "arrow.uturn.backward") }
                    .disabled(!painter.canUndo)
                Button(action: painter.redo) { Label("Redo", systemImage: "arrow.uturn.forward") }
                    .disabled(!painter.canRedo)
                Spacer()
                Button("Revert") { painter.revert() }.disabled(!painter.edit.isDirty).help(
                    "Drop every change since the marks were read")
            }.controlSize(.small)
        }
    }

    @ViewBuilder private var toolFields: some View {
        switch painter.tool {
        case .select, .split, .join: EmptyView()
        case .surface:
            Picker("Surface", selection: $painter.fields.surface) {
                ForEach(StreetUseTags.surfaces, id: \.self) { Text($0).tag($0) }
            }
        case .lane:
            Picker("Lane type", selection: $painter.fields.laneType) {
                ForEach(StreetUseTags.laneTypes, id: \.self) { Text($0).tag($0) }
            }
            HStack {
                Text("Width")
                TextField(
                    "m", value: $painter.fields.widthM,
                    format: .number.precision(.fractionLength(0...2))
                ).frame(width: 60).multilineTextAlignment(.trailing)
                Text("m").foregroundStyle(.secondary)
            }
        case .space, .row:
            Picker("Space type", selection: $painter.fields.spaceType) {
                ForEach(StreetUseTags.spaceTypes, id: \.self) { Text($0).tag($0) }
            }
            Stepper("Spaces: \(painter.fields.count)", value: $painter.fields.count, in: 1...40)
            TextField("Time limit (optional), such as 2hr", text: $painter.fields.timeLimit)
            if painter.tool == .row {
                Stepper(
                    "Depth: \(painter.rowDepthM, specifier: "%.1f") m", value: $painter.rowDepthM,
                    in: 1.5...8, step: 0.1)
                Toggle("Away from the street", isOn: $painter.rowFlip).toggleStyle(.checkbox).help(
                    "The row is drawn on the side of the kerb towards the nearest centreline; tick to draw it on the other side"
                )
            }
        case .stopLine, .kerbOverride:
            TextField("Measurement source", text: $painter.fields.sourceRef)
        case .driveway: EmptyView()
        }
    }

    // MARK: The selected mark

    @ViewBuilder private var selectedSection: some View {
        if let mark = painter.selected {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(mark.kind.label).font(.subheadline.weight(.semibold))
                    Spacer()
                    if mark.kind == .travelLane {
                        Button("Reverse") { painter.reverseSelected() }.controlSize(.small).help(
                            "Turn the lane round: its direction of travel is the order of its vertices"
                        )
                    }
                    Button(role: .destructive, action: painter.deleteSelected) {
                        Image(systemName: "trash")
                    }.controlSize(.small).help("Delete this mark (Delete)")
                }
                Text(provenance(mark)).font(.caption2).foregroundStyle(.secondary).textSelection(
                    .enabled)
                selectedTags(mark)
                if !mark.kind.closed && painter.tool == .select {
                    HStack {
                        Button("Move line") { painter.lineAction = .moveStart }
                        if mark.kind.canExtend {
                            Button("Extend start") { painter.lineAction = .extendStart }
                            Button("Extend end") { painter.lineAction = .extendEnd }
                        }
                    }
                    if painter.lineAction != nil {
                        Text("Click the target point for the endpoint.").font(.caption)
                        Button("Cancel") { painter.lineAction = nil }
                    }
                }
                if mark.kind.canMerge {
                    Picker("Add to selection", selection: $painter.mergeKey) {
                        Text("None").tag(nil as String?)
                        ForEach(
                            painter.edit.marks.filter { $0.kind == mark.kind && $0.key != mark.key }
                        ) { Text($0.featureID).tag(Optional($0.key)) }
                    }
                    if painter.mergeKey != nil {
                        if painter.mergePreview != nil {
                            Button("Apply merged preview") { painter.applyMerge() }
                        } else {
                            Text("These revisions cannot be merged.").font(.caption)
                        }
                    }
                }
                if mark.kind == .travelLane, let bearing = StreetGeometry.laneDirection(mark.plan) {
                    Text(String(format: "Travels towards %.0f°", bearing)).font(.caption)
                        .foregroundStyle(.secondary)
                }
                Text("\(mark.points.count) vertices").font(.caption2).foregroundStyle(.secondary)
                if mark.kind == .surface, mark.tags[StreetUseTags.surface] == "crossing",
                    mark.tags[StreetUseTags.crosswalkPattern] != nil
                {
                    crosswalkDetails(mark)
                }
                if mark.kind == .travelLane {
                    if let proposal = mark.tags[LaneLimits.proposal] {
                        Text(
                            "From proposal \(String(proposal.suffix(10))) (\(mark.tags[LaneLimits.confidence] ?? "?"))"
                        ).font(.caption2).foregroundStyle(.secondary)
                    }
                    LaneLimitSection(painter: painter, lane: mark)
                }
                ProblemLines(problems: painter.problems(for: mark))
            }
        }
    }

    @ViewBuilder private func crosswalkDetails(_ mark: StreetMark) -> some View {
        if let pattern = CrosswalkPattern(mark) {
            Text("\(pattern.summary) · \(String(format: "%.2f", pattern.width)) m wide").font(
                .caption)
            if pattern.blanks > 0 {
                Text("Blank positions kept · \(pattern.blanks)").font(.caption)
            }
            if pattern.historical {
                Text("Historical paint in site coordinates. Check the recording pose separately.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            if pattern.overhang > 0.02 {
                Text(
                    String(
                        format: "Paint extends %.0f cm beyond the outline.", pattern.overhang * 100)
                ).font(.caption).foregroundStyle(.orange)
            }
        } else {
            Text("Check the stripe pattern and its fit. Only the outline is shown.").font(.caption)
                .foregroundStyle(.orange)
        }
    }

    private func provenance(_ mark: StreetMark) -> String {
        guard !mark.featureID.isEmpty else { return "New: not saved yet" }
        var parts = [mark.featureID]
        if !mark.author.isEmpty { parts.append(mark.author) }
        if let at = mark.editedAt {
            parts.append(at.formatted(date: .abbreviated, time: .shortened))
        }
        return parts.joined(separator: " · ")
    }

    private func tag(_ key: String) -> Binding<String> {
        Binding(
            get: { painter.selected?.tags[key] ?? "" }, set: { painter.setSelectedTag(key, $0) })
    }

    @ViewBuilder private func selectedTags(_ mark: StreetMark) -> some View {
        switch mark.kind {
        case .surface:
            Picker("Surface", selection: tag(StreetUseTags.surface)) {
                ForEach(
                    options(StreetUseTags.surfaces, mark.tags[StreetUseTags.surface]), id: \.self
                ) { Text($0).tag($0) }
            }
        case .travelLane:
            Picker("Lane type", selection: tag(StreetUseTags.laneType)) {
                ForEach(
                    options(StreetUseTags.laneTypes, mark.tags[StreetUseTags.laneType]), id: \.self
                ) { Text($0).tag($0) }
            }
            HStack {
                Text("Width")
                TextField("m", text: $widthText).frame(width: 60).multilineTextAlignment(.trailing)
                    .onSubmit { painter.setSelectedTag(StreetUseTags.widthM, widthText) }
                Text("m").foregroundStyle(.secondary)
            }.onAppear { widthText = mark.tags[StreetUseTags.widthM] ?? "" }.onChange(of: mark.key)
            { _, _ in widthText = painter.selected?.tags[StreetUseTags.widthM] ?? "" }
        case .parkingSpace:
            Picker("Space type", selection: tag(StreetUseTags.spaceType)) {
                ForEach(
                    options(StreetUseTags.spaceTypes, mark.tags[StreetUseTags.spaceType]),
                    id: \.self
                ) { Text($0).tag($0) }
            }
            Stepper(
                "Spaces: \(Int(mark.tags[StreetUseTags.count] ?? "") ?? 1)",
                onIncrement: { stepCount(mark, by: 1) }, onDecrement: { stepCount(mark, by: -1) })
            TextField("Time limit", text: tag(StreetUseTags.timeLimit))
        case .stopZone:
            Text(
                "Seed depth " + (mark.tags["length_m"] ?? "?")
                    + " m · Edit upstream vertices to adjust the zone.")
            if !painter.edit.isDirty, !mark.rowID.isEmpty, let site = painter.loadedToken {
                ApproachReviewPanel(site: site, mark: mark).id(site + mark.rowID)
            }
        case .kerbOverride:
            TextField("Measurement source", text: tag("source_ref"))
            Text("Reference: " + (mark.tags["reference_feature"] ?? "Unknown")).font(.caption2)
                .foregroundStyle(.secondary)
        case .stopLine:
            TextField("Measurement source", text: tag("source_ref"))
            Picker("Approach lane", selection: $zoneLane) {
                Text("Select lane").tag("")
                ForEach(painter.edit.marks.filter { $0.kind == .travelLane }) {
                    Text($0.featureID).tag($0.key)
                }
            }
            Picker("Crosswalk", selection: $zoneCrossing) {
                Text("Select crossing").tag("")
                ForEach(painter.edit.marks.filter { $0.tags["surface"] == "crossing" }) {
                    Text($0.featureID).tag($0.key)
                }
            }
            TextField("Initial depth (m)", value: $zoneDepth, format: .number)
            Button("Create approach zone") {
                painter.createStopZone(laneID: zoneLane, crossingID: zoneCrossing, depth: zoneDepth)
            }.disabled(
                painter.edit.isDirty || zoneLane.isEmpty || zoneCrossing.isEmpty || zoneDepth <= 0)
        case .driveway: EmptyView()
        }
    }

    /// The values offered, with the mark's own first if Gerardus sent one
    /// the painter does not list.
    private func options(_ known: [String], _ current: String?) -> [String] {
        guard let current, !current.isEmpty, !known.contains(current) else { return [""] + known }
        return [current] + known
    }

    private func stepCount(_ mark: StreetMark, by step: Int) {
        let n = max(1, (Int(mark.tags[StreetUseTags.count] ?? "") ?? 1) + step)
        painter.setSelectedTag(StreetUseTags.count, String(n))
    }

    // MARK: Save

    private var saveSection: some View {
        let blockers = painter.saveBlockers(author: author)
        let blankAuthor = author.trimmingCharacters(in: .whitespaces).isEmpty
        return VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text("Author").font(.callout).foregroundStyle(
                    blankAuthor ? Color.orange : .secondary)
                TextField("Your name", text: $author).textFieldStyle(.roundedBorder)
            }.help("Gerardus records every mark under this name, and refuses an edit without it")
            TextField("Note (optional)", text: $painter.note)
            HStack {
                Button(saveTitle) { Task { await painter.save(author: author) } }.buttonStyle(
                    .borderedProminent
                ).disabled(!blockers.isEmpty).help(
                    "Send every change as one EditStreetUse: Gerardus applies all of it or none, then snaps and drapes each vertex"
                )
                if painter.isSaving { ProgressView().controlSize(.small) }
            }
            AlignmentBlockers(reasons: blockers.filter { $0 != "No changes to save." })
            if let saved = painter.savedMessage {
                Text(saved).font(.caption).foregroundStyle(.green).fixedSize(
                    horizontal: false, vertical: true)
            }
            ProblemLines(problems: painter.generalProblems)
            limitChecks
            snapshotRow
        }
    }

    /// Send lanes to velocity.report, after a save, with a standing notice
    /// until it is sent.
    @ViewBuilder private var snapshotRow: some View {
        let blocker = painter.snapshotBlocker(author: author)
        if painter.snapshotUnsent || painter.snapshotMessage != nil || painter.snapshotError != nil
        {
            VStack(alignment: .leading, spacing: 4) {
                if painter.snapshotUnsent {
                    Text(
                        "Saved in Gerardus but not sent to velocity.report: its reports still use the previous lanes."
                    ).font(.caption2).foregroundStyle(.orange).fixedSize(
                        horizontal: false, vertical: true)
                }
                HStack {
                    Button("Send lanes to velocity.report") {
                        Task { await painter.sendSnapshot(author: author) }
                    }.disabled(blocker != nil || !painter.snapshotUnsent).help(
                        blocker
                            ?? "Write the saved lanes, with the accepted pose, as velocity.report's lane snapshot"
                    )
                    if painter.isSendingSnapshot { ProgressView().controlSize(.small) }
                }
                if let message = painter.snapshotMessage {
                    Text(message).font(.caption2).foregroundStyle(.green).fixedSize(
                        horizontal: false, vertical: true)
                }
                if let error = painter.snapshotError {
                    Text(error).font(.caption2).foregroundStyle(.red).textSelection(.enabled)
                }
            }
        }
    }

    /// The limit checks before Save: shown, never blocking (Gerardus raises
    /// the same as problems after it).
    @ViewBuilder private var limitChecks: some View {
        let checks = painter.limitWarnings
        let lanes = checks.byKey.count
        if lanes > 0 || !checks.general.isEmpty {
            VStack(alignment: .leading, spacing: 2) {
                if lanes > 0 {
                    Text(
                        "\(lanes) travel lane\(lanes == 1 ? "" : "s") with a limit to check: select one to see why."
                    ).font(.caption2).foregroundStyle(.orange)
                }
                ForEach(checks.general, id: \.self) {
                    Text($0).font(.caption2).foregroundStyle(.orange)
                }
            }
        }
    }

    private var saveTitle: String {
        let n = painter.edit.pendingEdits.count
        return n == 0 ? "Save" : "Save \(n) change\(n == 1 ? "" : "s")"
    }

    // MARK: Marks

    private var marksSection: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Marks").font(.subheadline.weight(.semibold))
            if painter.edit.marks.isEmpty {
                Text("None at this site yet.").font(.caption).foregroundStyle(.secondary)
            }
            ForEach(painter.edit.marks) { mark in
                let problems = painter.problems(for: mark)
                Button {
                    painter.focus(mark)
                } label: {
                    VStack(alignment: .leading, spacing: 1) {
                        HStack(spacing: 6) {
                            Circle().fill(swatch(mark)).frame(width: 8, height: 8)
                            Text(mark.kind.label).font(.caption.weight(.medium))
                            Text(mark.summary).font(.caption).foregroundStyle(.secondary)
                            Spacer()
                            if mark.featureID.isEmpty {
                                Text("new").font(.caption2).foregroundStyle(.secondary)
                            }
                            if !problems.isEmpty {
                                Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(
                                    .red
                                ).font(.caption)
                            }
                        }
                        ProblemLines(problems: problems)
                    }.padding(4).frame(maxWidth: .infinity, alignment: .leading).background(
                        painter.selectedKey == mark.key
                            ? Color.accentColor.opacity(0.15) : Color.secondary.opacity(0.06)
                    ).clipShape(RoundedRectangle(cornerRadius: 4))
                }.buttonStyle(.plain).help("Select this mark and centre the view on it")
            }
        }
    }

    private func swatch(_ mark: StreetMark) -> Color {
        let c = StreetPaintStyle.colour(mark)
        return Color(red: Double(c.x), green: Double(c.y), blue: Double(c.z))
    }

    // MARK: Layers

    private var layersSection: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Drawn under the marks").font(.subheadline.weight(.semibold))
            if let reference = session.reference {
                if reference.streetLayersServed {
                    Toggle("Kerbs and islands (\(reference.kerbs))", isOn: $session.showKerbs)
                    Toggle(
                        "City streets (\(reference.cityStreets), \(reference.cityIntersections) intersections)",
                        isOn: $session.showCityStreets)
                } else {
                    Text(
                        "City street layers are unavailable: use available kerbs, walls and manual placement."
                    ).font(.caption2).foregroundStyle(.secondary)
                }
                if reference.boxesServed {
                    Toggle("DataSF boxes (\(reference.boxWalls) walls)", isOn: $session.showBoxes)
                        .help(
                            "Inferred faces raised from DataSF footprints to heights measured in 3DEP, at those sources' dates; not a plan or survey."
                        )
                }
                Toggle(reference.footprintLabel, isOn: $session.showFootprints).help(
                    ReferenceSummary.footprintHelp)
                if reference.featureLayersServed.contains(.laneMarkings) {
                    Toggle(
                        "Lane markings (\(reference.laneMarkings))", isOn: $session.showLaneMarkings
                    ).help(
                        "Paint Gerardus traced from intensity (3DEP's, at its flight date), and the public bike lanes and crosswalks. A lane's vertex goes midway between two lines a lane's width apart; other marks snap to the paint."
                    )
                } else {
                    Text("This Gerardus serves no lane markings to paint along.").font(.caption2)
                        .foregroundStyle(.secondary)
                }
                if reference.featureLayersServed.contains(.streetFurniture) {
                    Toggle(
                        "Signs and poles (\(reference.signs) signs, \(reference.poles) poles)",
                        isOn: $session.showStreetFurniture
                    ).help("Split at sign cuts a lane where a sign within 5 m of the click stands.")
                }
                Toggle(
                    "Ground mesh (\(reference.groundMeshCells.formatted()) cells)",
                    isOn: $session.showGroundMesh)
                Toggle(
                    "Registered scans (\(reference.registeredPoints.formatted()) points)",
                    isOn: $session.showRegisteredScans)
                Toggle("3DEP points", isOn: $session.showAerial)
                if let note = session.streetLayersNote {
                    Text(note).font(.caption2).foregroundStyle(.secondary)
                }
                if reference.groundMeshCells == 0 {
                    Text(
                        "No ground mesh: new vertices take the nearest kerb's or street's height, and Gerardus drapes them on save."
                    ).font(.caption2).foregroundStyle(.secondary).fixedSize(
                        horizontal: false, vertical: true)
                }
            }
            Toggle("Show the marks outside paint mode", isOn: $painter.showStreetUse)
        }.toggleStyle(.checkbox).font(.callout)
    }
}

/// A mark's problems, one red line each.
struct ProblemLines: View {
    let problems: [String]

    var body: some View {
        ForEach(problems, id: \.self) { problem in
            Label(problem, systemImage: "exclamationmark.triangle").font(.caption2).foregroundStyle(
                .red
            ).fixedSize(horizontal: false, vertical: true)
        }
    }
}

/// Private producer output, bound to the selected saved site feature and row.
struct ApproachReviewTable: Decodable {
    struct Speeds: Decodable {
        let n: Int
        let medianMph: Double?
        let p85Mph: Double?
        let unknownReasons: [String: Int]?
    }
    struct Row: Decodable {
        let movement, pedestrians: String
        let passes, classified, stopCount: Int
        let confirmedStopShare: Double?
        let rollMinimum: Speeds
        let crossingEntries: [String: Speeds]
        let observableEncounters, eligibleEncounters: Int
        let shortPer100, possibleShortPer100, overlapPer100: Double?
        let departureAfterStop: [String: Int]
        let unknownReasons, encounterCounts: [String: Int]
    }
    let schemaVersion: Int
    let site, zoneId, zoneRow, zoneRevision, evidence, packetSha256: String
    let rows: [Row]

    static func read(_ data: Data, site: String, mark: StreetMark) throws -> Self {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        let table = try decoder.decode(Self.self, from: data)
        guard table.schemaVersion == 1, table.site == site, table.zoneId == mark.featureID,
            table.zoneRow == mark.rowID, !mark.rowID.isEmpty, table.evidence == "synthetic"
        else {
            throw CocoaError(
                .fileReadCorruptFile,
                userInfo: [
                    NSLocalizedDescriptionKey:
                        "Choose a synthetic review table for this site's saved zone revision."
                ])
        }
        return table
    }
}

@available(macOS 15.0, *) private struct ApproachReviewPanel: View {
    let site: String
    let mark: StreetMark
    @State private var opening = false
    @State private var table: ApproachReviewTable?
    @State private var message: String?

    private func number(_ value: Double?) -> String {
        value?.formatted(.number.precision(.fractionLength(0...2))) ?? "—"
    }
    private func speeds(_ s: ApproachReviewTable.Speeds) -> String {
        "median " + number(s.medianMph) + " · P85 " + number(s.p85Mph) + " mph · n " + String(s.n)
    }
    private func counts(_ values: [String: Int]) -> String {
        values.keys.sorted().map { "\($0) \(values[$0] ?? 0)" }.joined(separator: ", ")
    }
    var body: some View {
        VStack(alignment: .leading) {
            Button("Open approach review…") { opening = true }
            if let message { Text(message) }
            if let table {
                Text("Synthetic fixture").bold()
                ForEach(table.rows.indices, id: \.self) { i in
                    let row = table.rows[i]
                    Text("\(row.movement.capitalized) · pedestrians \(row.pedestrians)").bold()
                    Text(
                        "Confirmed stops \(row.stopCount)/\(row.classified) · \(row.passes) reviewed"
                    )
                    Text("Rolling minima · " + speeds(row.rollMinimum))
                    ForEach(row.crossingEntries.keys.sorted(), id: \.self) { key in
                        if let entry = row.crossingEntries[key] {
                            Text("Crossing \(key) · " + speeds(entry))
                            if let reasons = entry.unknownReasons, !reasons.isEmpty {
                                Text(counts(reasons))
                            }
                        }
                    }
                    Text(
                        "Observable encounters \(row.observableEncounters)/\(row.eligibleEncounters)"
                    )
                    Text(
                        "Per 100 · short PET " + number(row.shortPer100) + "–"
                            + number(row.possibleShortPer100) + " · overlap "
                            + number(row.overlapPer100))
                    if !row.unknownReasons.isEmpty { Text(counts(row.unknownReasons)) }
                    if !row.departureAfterStop.isEmpty {
                        Text("Departure after stop · " + counts(row.departureAfterStop))
                    }
                    if !row.encounterCounts.isEmpty { Text(counts(row.encounterCounts)) }
                }
            }
        }.font(.caption).fileImporter(isPresented: $opening, allowedContentTypes: [.json]) {
            result in
            do {
                let url = try result.get()
                let access = url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                table = try ApproachReviewTable.read(Data(contentsOf: url), site: site, mark: mark)
                message = nil
            } catch {
                table = nil
                message = error.localizedDescription
            }
        }
    }
}
