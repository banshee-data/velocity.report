import Foundation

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

        var total: Int { preview + recording }
        var previewRate: Double { Double(preview) * 10 }
        var recordingRate: Double { Double(recording) * 10 }
        var rate: Double { Double(total) * 10 }
    }

    struct Bin: Identifiable {
        let id: Int64
        let counts: Counts?

        var start: Date { PacketMonitor.date(for: id) }
        var end: Date { PacketMonitor.date(for: id + 1) }
    }

    struct Window {
        let end: Date
        let completed: [Bin]
        let current: Counts?
        let liveRate: Double?
        let isRecording: Bool

        var start: Date { end.addingTimeInterval(-5) }
    }

    private static let completedSlots: Int64 = 50
    private static let sizeLimit = 16
    private(set) var sizes: Set<Int> = [Pandar40P.payloadLength, Pandar40P.sequencedLength]
    private(set) var lastPayloadBytes: Int?
    private(set) var lastArrival: Date?
    private var observingSince: Date?
    private var sampledAt: Date?
    private var buckets: [Int64: [PacketSizeFilter: Counts]] = [:]

    var filters: [PacketSizeFilter] {
        [.all] + sizes.sorted().map(PacketSizeFilter.bytes) + [.other]
    }

    var hasRecentPackets: Bool {
        guard observingSince != nil, let lastArrival, let sampledAt else { return false }
        return sampledAt.timeIntervalSince(lastArrival) < 3
    }

    mutating func resume(at now: Date) {
        advance(to: now)
        guard observingSince == nil else { return }
        observingSince = now
        lastArrival = nil
    }

    mutating func pause(at now: Date) {
        advance(to: now)
        observingSince = nil
    }

    mutating func advance(to now: Date) {
        let current = Self.bucket(for: now)
        if let previous = sampledAt {
            if now < previous {
                buckets.removeAll(keepingCapacity: true)
                lastArrival = nil
                if observingSince != nil { observingSince = now }
            } else if observingSince != nil, previous < now {
                let first = max(Self.bucket(for: previous), current - Self.completedSlots)
                let last = now == Self.date(for: current) ? current - 1 : current
                if first <= last {
                    for id in first...last where buckets[id] == nil { buckets[id] = [:] }
                }
            }
            if Self.bucket(for: previous) != current {
                let cutoff = current - Self.completedSlots
                buckets = buckets.filter { $0.key >= cutoff }
            }
        }
        sampledAt = now
    }

    mutating func observe(bytes: Int, at arrival: Date, recording: Bool) {
        guard observingSince != nil else { return }
        let id = Self.bucket(for: arrival)
        if let sampledAt, arrival < sampledAt || Self.bucket(for: sampledAt) != id {
            advance(to: arrival)
        }
        lastArrival = arrival
        lastPayloadBytes = bytes
        if sizes.count < Self.sizeLimit { sizes.insert(bytes) }
        let filter: PacketSizeFilter = sizes.contains(bytes) ? .bytes(bytes) : .other
        if recording {
            buckets[id, default: [:]][.all, default: Counts()].recording += 1
            buckets[id, default: [:]][filter, default: Counts()].recording += 1
        } else {
            buckets[id, default: [:]][.all, default: Counts()].preview += 1
            buckets[id, default: [:]][filter, default: Counts()].preview += 1
        }
    }

    func window(filter: PacketSizeFilter) -> Window? {
        guard let sampledAt else { return nil }
        let current = Self.bucket(for: sampledAt)
        let boundary = Self.date(for: current)
        let completed = ((current - Self.completedSlots)..<current).map { id in
            Bin(id: id, counts: buckets[id].map { $0[filter, default: Counts()] })
        }
        let currentCounts = buckets[current].map { $0[filter, default: Counts()] }
        guard let observingSince else {
            return Window(
                end: boundary, completed: completed, current: currentCounts, liveRate: nil,
                isRecording: false)
        }
        let live = currentCounts ?? Counts()
        let previous = observingSince <= Self.date(for: current - 1) ? completed.last?.counts : nil
        let elapsed = min(1, max(0, sampledAt.timeIntervalSince(boundary) * 10))
        // Weight the preceding slot only if it was observed continuously into this slot.
        let carry = 1 - elapsed
        let carriedRate = (previous?.rate ?? 0) * carry
        let carriedRecording = (previous?.recordingRate ?? 0) * carry
        return Window(
            end: boundary, completed: completed, current: live, liveRate: live.rate + carriedRate,
            isRecording: live.recording > 0 || carriedRecording > 0)
    }

    private static func bucket(for time: Date) -> Int64 {
        let estimate = Int64(floor(time.timeIntervalSince1970 * 10))
        // Foundation's two time epochs round at slightly different points.
        if time < date(for: estimate) { return estimate - 1 }
        if time >= date(for: estimate + 1) { return estimate + 1 }
        return estimate
    }

    private static func date(for bucket: Int64) -> Date {
        Date(timeIntervalSince1970: Double(bucket) / 10)
    }
}


struct PacketRateScale {
    private static let minimum = 10.0
    private static let halfLife: TimeInterval = 8
    private(set) var ceiling = minimum
    private var updatedAt: Date?

    static func target(for peak: Double) -> Double {
        max(minimum, peak * 1.08)
    }

    mutating func update(peak: Double, at sample: Date) {
        let target = Self.target(for: peak)
        if let updatedAt, sample >= updatedAt {
            let decay = pow(0.5, sample.timeIntervalSince(updatedAt) / Self.halfLife)
            ceiling = target + max(0, ceiling - target) * decay
        } else {
            ceiling = target
        }
        updatedAt = sample
    }

    static func compactRate(_ rate: Double, locale: Locale = .current) -> String {
        let number = FloatingPointFormatStyle<Double>.number.locale(locale)
        if rate < 999.5 { return rate.formatted(number.precision(.fractionLength(0))) }
        let precision = number.precision(.significantDigits(1...3))
        if rate < 999_500 { return "\((rate / 1_000).formatted(precision))k" }
        return "\((rate / 1_000_000).formatted(precision))M"
    }
}
