import Darwin
import Foundation

struct CaptureInterface: Hashable, Identifiable {
    let name: String
    let address: String

    var id: String { "\(name)/\(address)" }

    static func localIPv4() -> [Self] {
        var list: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&list) == 0, let list else { return [] }
        defer { freeifaddrs(list) }

        var interfaces: Set<Self> = []
        for entry in sequence(first: list, next: { $0.pointee.ifa_next }) {
            let interface = entry.pointee
            guard let address = interface.ifa_addr, address.pointee.sa_family == AF_INET,
                interface.ifa_flags & UInt32(IFF_UP) != 0,
                interface.ifa_flags & UInt32(IFF_LOOPBACK) == 0
            else { continue }

            let hostLength = socklen_t(INET_ADDRSTRLEN)
            var host = [CChar](repeating: 0, count: Int(hostLength))
            guard
                getnameinfo(
                    address, socklen_t(address.pointee.sa_len), &host, hostLength, nil, 0,
                    NI_NUMERICHOST) == 0
            else { continue }
            let ipv4 = String(cString: host)
            guard ipv4 != "0.0.0.0" else { continue }
            interfaces.insert(Self(name: String(cString: interface.ifa_name), address: ipv4))
        }
        return interfaces.sorted { ($0.name, $0.address) < ($1.name, $1.address) }
    }
}

enum CaptureAddress {
    static let automatic = "automatic"
    static let manual = "manual"

    static func numericIPv4(_ string: String) -> UInt32? {
        let trimmed = string.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.contains("\0") else { return nil }
        var address = in_addr()
        guard inet_pton(AF_INET, trimmed, &address) == 1 else { return nil }
        return UInt32(bigEndian: address.s_addr)
    }

    static func resolve(
        _ selection: String, manual address: String, interfaces: [CaptureInterface],
        wired: Set<String>
    ) -> String? {
        switch selection {
        case manual:
            let trimmed = address.trimmingCharacters(in: .whitespacesAndNewlines)
            return trimmed.isEmpty ? nil : trimmed
        case automatic:
            let candidates = interfaces.filter { wired.contains($0.name) }
            return candidates.count == 1 ? candidates[0].address : nil
        default: return interfaces.first { $0.id == selection }?.address
        }
    }
}

struct CapturePortRange: Equatable {
    static let maximumPorts = 32
    let ports: ClosedRange<UInt16>

    init?(first: Int, last: Int? = nil) {
        guard let lower = UInt16(exactly: first), let upper = UInt16(exactly: last ?? first),
            lower > 0, upper >= lower, Int(upper) - Int(lower) < Self.maximumPorts
        else { return nil }
        ports = lower...upper
    }

    var label: String {
        let first = ports.lowerBound
        let last = ports.upperBound
        return first == last ? String(first) : "\(first)–\(last)"
    }
}

struct CaptureFilter: Equatable {
    var port: UInt16? = nil
    var source: UInt32? = nil

    func matches(_ stream: CaptureStream) -> Bool {
        (port == nil || port == stream.port) && (source == nil || source == stream.source)
    }
}

enum CapturePayloadMode: String, CaseIterable {
    case pandar40P
    case udp

    var label: String {
        switch self {
        case .pandar40P: return "Pandar40P"
        case .udp: return "UDP datagrams"
        }
    }
}

struct CaptureStream: Hashable, Identifiable {
    let source: UInt32
    let port: UInt16

    var id: Self { self }

    var address: String {
        [24, 16, 8, 0].map { String((source >> $0) & 0xff) }.joined(separator: ".")
    }
}

struct CaptureDiscovery {
    static let streamLimit = 64
    static let retentionSeconds: TimeInterval = 300
    private var seen: [CaptureStream: Date] = [:]

    mutating func observe(_ stream: CaptureStream, at time: Date) {
        if seen[stream] == nil, seen.count == Self.streamLimit,
            let oldest = seen.min(by: { $0.value < $1.value }) {
            seen.removeValue(forKey: oldest.key)
        }
        seen[stream] = time
    }

    mutating func expire(at time: Date) {
        let cutoff = time.addingTimeInterval(-Self.retentionSeconds)
        seen = seen.filter { $0.value >= cutoff }
    }

    func streams(since cutoff: Date) -> [CaptureStream] {
        let recent = seen.filter { $0.value >= cutoff }.keys
        return recent.sorted { ($0.port, $0.source) < ($1.port, $1.source) }
    }

    func lastSeen(_ stream: CaptureStream) -> Date? { seen[stream] }
}

/// Continuity of packets accepted by this recording, measured at the UDP socket.
struct CaptureHealth {
    static let quietInterval: TimeInterval = 5
    private(set) var lastPacketAt: Date?
    private(set) var healthySince: Date?

    mutating func observe(at arrival: Date) {
        if !isReceiving(at: arrival) { healthySince = arrival }
        lastPacketAt = arrival
    }

    func isReceiving(at time: Date) -> Bool {
        guard let lastPacketAt else { return false }
        let idle = time.timeIntervalSince(lastPacketAt)
        return idle >= 0 && idle < Self.quietInterval
    }

    func healthyDuration(at time: Date) -> TimeInterval? {
        guard isReceiving(at: time), let healthySince else { return nil }
        return time.timeIntervalSince(healthySince)
    }
}

enum CaptureActivity: String {
    case recording
    case background
    case interrupted

    var afterRelaunch: Self { self == .recording ? .interrupted : self }

    var notice: String? {
        switch self {
        case .recording: return nil
        case .background:
            return
                "Capture stopped when the app went to the background. Start a new capture to continue."
        case .interrupted:
            return
                "The app closed during the last capture. Check Captures for an interrupted recording."
        }
    }
}
