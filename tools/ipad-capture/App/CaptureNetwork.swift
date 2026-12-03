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
