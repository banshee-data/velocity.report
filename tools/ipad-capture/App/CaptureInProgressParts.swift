import Foundation
import SwiftUI

enum CapturePartVerification: Sendable {
    case validating
    case verified(String)
    case failed(String)
}

struct InProgressCapturePart: Identifiable {
    let sealed: SealedCapturePart
    var verification = CapturePartVerification.validating

    var id: URL { sealed.url }
    var number: Int? { CapturePartName(url: sealed.url)?.number }

    var isVerified: Bool {
        if case .verified = verification { return true }
        return false
    }
}

struct CapturePartExport: Identifiable {
    let id = UUID()
    let sources: [URL]
}

struct CaptureInProgressParts: View {
    let parts: [InProgressCapturePart]
    let exportResult: CaptureExportResult?
    let onExport: ([InProgressCapturePart]) -> Void

    var body: some View {
        let verified = parts.filter(\.isVerified)
        Section {
            if verified.count > 1 {
                Button { onExport(verified) } label: {
                    Label("Copy all verified parts to Files…", systemImage: "folder")
                }
                .accessibilityIdentifier("export-verified-parts")
            }
            ForEach(parts) { part in
                partRow(part)
            }
            if let exportResult {
                Text(exportMessage(exportResult)).font(.footnote).foregroundStyle(.secondary)
                    .accessibilityIdentifier("capture-part-export-result")
            }
        } header: {
            Text("Completed capture parts")
                .accessibilityIdentifier("completed-capture-parts")
        }
    }

    private func partRow(_ part: InProgressCapturePart) -> some View {
        let number = part.number.map(String.init) ?? part.id.lastPathComponent
        let bytes = ByteCountFormatter.string(fromByteCount: Int64(clamping: part.sealed.byteCount), countStyle: .file)
        return VStack(alignment: .leading, spacing: 6) {
            if let number = part.number {
                Text("Part \(number)").font(.headline)
            } else {
                Text(part.id.lastPathComponent).font(.headline)
            }
            Text("\(part.sealed.packetCount.formatted()) packets · \(bytes)")
                .font(.caption).foregroundStyle(.secondary)
            switch part.verification {
            case .validating:
                ProgressView("Validating…")
                    .accessibilityIdentifier("sealed-part-status-\(number)")
            case .verified(let checksum):
                Label("Verified", systemImage: "checkmark.seal.fill")
                    .font(.subheadline)
                    .accessibilityIdentifier("sealed-part-status-\(number)")
                Text("SHA-256")
                    .font(.caption).foregroundStyle(.secondary)
                Text(checksum)
                    .font(.caption2.monospaced())
                    .textSelection(.enabled)
                    .accessibilityIdentifier("sealed-part-sha256-\(number)")
                Button { onExport([part]) } label: {
                    Label("Copy part to Files…", systemImage: "folder")
                }
                .buttonStyle(.borderless)
                .accessibilityIdentifier("export-sealed-part-\(number)")
            case .failed(let reason):
                Label("Verification failed", systemImage: "exclamationmark.triangle")
                    .foregroundStyle(.orange)
                    .accessibilityIdentifier("sealed-part-status-\(number)")
                Text(reason).font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private func exportMessage(_ result: CaptureExportResult) -> String {
        switch result {
        case .copied: return "Files saved the requested copies. The originals are in Captures."
        case .cancelled: return "Copy cancelled. You can try again."
        case .failed: return "Files didn’t confirm every copy. Check the destination and try again."
        case .unavailable: return "A selected part changed or could not be read. Check its location in Files."
        }
    }
}
