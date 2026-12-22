// Headless entry point for the native Compare > Split review workflow.
// Keep the selection, observation checks and case JSON in VV's shared code.
import Foundation

@main struct SplitReview {
    enum Failure: Error { case usage }
    static func main() async {
        do { try await review() } catch {
            let message =
                error is Failure
                ? "Usage: vv-splits A [--audit FILE] [--b B [--b-audit FILE]] [--counts FILE [--drops]] [--requests] [--competitors | --proposed | --rejected | --outside | --all]"
                : error.localizedDescription
            FileHandle.standardError.write(Data((message + "\n").utf8))
            exit(1)
        }
    }
    static func review() async throws {
        var args = CommandLine.arguments.dropFirst()
        func next() throws -> URL {
            guard let value = args.popFirst() else { throw Failure.usage }
            return URL(fileURLWithPath: value)
        }
        var audit: URL?
        var folder: URL?
        var other: URL?
        var counts: URL?
        var requests = false
        var drops = false
        var filter = SplitFilter.priority
        let directory = try next()
        while let flag = args.popFirst() {
            switch flag {
            case "--audit": audit = try next()
            case "--b": folder = try next()
            case "--b-audit": other = try next()
            case "--counts": counts = try next()
            case "--drops": drops = true
            case "--requests": requests = true
            case "--all": filter = .all
            case "--competitors": filter = .competitors
            case "--proposed": filter = .proposed
            case "--rejected": filter = .refused
            case "--outside": filter = .missed
            default: throw Failure.usage
            }
        }
        guard !drops || (counts != nil && !requests), other == nil || folder != nil,
            (filter != .proposed && filter != .competitors) || audit != nil
        else { throw Failure.usage }
        func scan(_ url: URL, report: URL?) throws -> SplitScan {
            let a = try ComparisonRecording(directory: url)
            return try SplitScan.read(directory: url, headerSHA: a.headerSHA, report: report)
        }
        let a = try scan(directory, report: audit)
        let rows = a.cases.filter(filter.includes)
        FileHandle.standardError.write(
            Data("\(rows.count) of \(a.cases.count) pairs, \(a.unbound) unbound A decisions\n".utf8)
        )
        if requests {
            print(try SplitWitness.requests(for: rows))
            return
        }
        let b = try folder.map { try ComparisonRecording(directory: $0) }
        let report = try other.map { url in
            guard let b else { throw Failure.usage }
            return try scan(b.directory, report: url)
        }
        let witnesses = try counts.map(SplitWitness.read) ?? [:]
        for item in rows {
            let detail = try await a.recording.splitDetail(
                item, comparedTo: b, witnesses: witnesses)
            if drops && !detail.showsReturnDrop { continue }
            print(
                try detail.summary(
                    item, fingerprint: a.recording.sceneFingerprint, candidate: b?.sceneFingerprint,
                    other: report))
        }
    }
}
