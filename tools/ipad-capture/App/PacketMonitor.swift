import Foundation

enum PacketInterval: Int64, CaseIterable {
    case five = 5
    case ten = 10

    var label: String { "\(rawValue) s" }
}

enum PacketSizeFilter: Hashable {
    case all
    case bytes(Int)
    case other

    var label: String {
        switch self {
        case .all: return "All sizes"
        case .bytes(let count): return "\(count.formatted()) B"
        case .other: return "Other sizes"
        }
    }
}

struct PacketMonitor {
    struct Counts {
        var preview = 0
        var recording = 0

        mutating func add(_ other: Self) {
            preview += other.preview
            recording += other.recording
        }
    }

    struct Bin: Identifiable {
        let id: Int64
        let width: Int64
        let observedSeconds: Double
        let counts: Counts

        var start: Date { Date(timeIntervalSince1970: Double(id)) }
        var end: Date { start.addingTimeInterval(Double(width)) }
        var previewRate: Double { Double(counts.preview) / observedSeconds }
        var recordingRate: Double { Double(counts.recording) / observedSeconds }
    }

    private static let windowBins: Int64 = 12
    private static let bucketWidth = PacketInterval.five.rawValue
    private static let retention = windowBins * PacketInterval.ten.rawValue
    private static let sizeLimit = 16
    private(set) var sizes: Set<Int> = [Pandar40P.payloadLength, Pandar40P.sequencedLength]
    private(set) var lastPayloadBytes: Int?
    private(set) var lastArrival: Date?
    private var firstSample: Date?
    private var lastSample: Date?
    private var buckets: [Int64: [PacketSizeFilter: Counts]] = [:]

    var filters: [PacketSizeFilter] {
        [.all] + sizes.sorted().map(PacketSizeFilter.bytes) + [.other]
    }
    var hasRecentPackets: Bool {
        guard let lastArrival, let lastSample else { return false }
        return lastSample.timeIntervalSince(lastArrival) < 3
    }

    mutating func advance(to now: Date) {
        if firstSample == nil { firstSample = now }
        // Reset the window on a backwards wall-clock adjustment.
        if let lastSample, now < lastSample {
            self = PacketMonitor()
            firstSample = now
        }
        lastSample = now
        let oldest = Self.boundary(now, width: PacketInterval.ten.rawValue) - Self.retention
        buckets = buckets.filter { $0.key >= oldest }
    }

    mutating func observe(bytes: Int, at arrival: Date, recording: Bool) {
        if firstSample == nil { firstSample = arrival }
        lastArrival = arrival
        lastPayloadBytes = bytes
        if sizes.count < Self.sizeLimit { sizes.insert(bytes) }
        let filter: PacketSizeFilter = sizes.contains(bytes) ? .bytes(bytes) : .other
        let bucket = Self.boundary(arrival, width: Self.bucketWidth)
        let increment = Counts(preview: recording ? 0 : 1, recording: recording ? 1 : 0)
        buckets[bucket, default: [:]][.all, default: Counts()].add(increment)
        buckets[bucket, default: [:]][filter, default: Counts()].add(increment)
    }

    func bins(interval: PacketInterval, filter: PacketSizeFilter) -> [Bin] {
        guard let firstSample, let lastSample else { return [] }
        let width = interval.rawValue
        let last = Self.boundary(lastSample, width: width)
        let first = last - (Self.windowBins - 1) * width
        return stride(from: first, through: last, by: Int(width)).map { start in
            var counts = buckets[start]?[filter] ?? Counts()
            if interval == .ten {
                counts.add(buckets[start + Self.bucketWidth]?[filter] ?? Counts())
            }
            let startTime = max(firstSample.timeIntervalSince1970, Double(start))
            let endTime = min(lastSample.timeIntervalSince1970, Double(start + width))
            return Bin(
                id: start, width: width, observedSeconds: max(1, endTime - startTime),
                counts: counts)
        }
    }

    private static func boundary(_ date: Date, width: Int64) -> Int64 {
        Int64(floor(date.timeIntervalSince1970 / Double(width))) * width
    }
}
