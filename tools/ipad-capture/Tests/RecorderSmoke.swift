import Darwin
import Dispatch
import Foundation

@main
enum RecorderSmoke {
    static func main() throws {
        var sequence = SequenceStats()
        let observations: [UInt32?] = [UInt32.max - 1, UInt32.max, 1, 0, 1, nil, 2]
        for value in observations {
            sequence.observe(value)
        }
        precondition(sequence.numbered == 6 && sequence.forwardGaps == 1 && sequence.nonForward == 2)

        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let peer = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
        precondition(peer >= 0)
        defer { _ = Darwin.close(peer) }
        var destination = sockaddr_in()
        destination.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        destination.sin_family = sa_family_t(AF_INET)
        destination.sin_port = Pandar40P.factoryPort.bigEndian
        precondition(inet_pton(AF_INET, "127.0.0.1", &destination.sin_addr) == 1)

        var payloads: [[UInt8]] = []
        for number: UInt8 in [10, 11, 13] {
            var payload = [UInt8](repeating: 0, count: Pandar40P.sequencedLength)
            for block in 0..<Pandar40P.blockCount {
                payload[block * Pandar40P.blockStride] = 0xff
                payload[block * Pandar40P.blockStride + 1] = 0xee
            }
            payload[Pandar40P.payloadLength] = number
            payloads.append(payload)
        }
        let listening = DispatchSemaphore(value: 0)
        let observed = DispatchSemaphore(value: 0)
        let finished = DispatchSemaphore(value: 0)
        let recorder = UDPRecorder { update in
            switch update {
            case .listening: listening.signal()
            case .statistics(let stats):
                if stats.received == payloads.count && stats.ignored == 1 { observed.signal() }
            case .finished(let stats, let output, let error):
                precondition(error == nil, error ?? "")
                precondition(stats.written == payloads.count && stats.sequence.forwardGaps == 1)
                let data = try! Data(contentsOf: output!)
                precondition(output?.pathExtension == "pcap")
                precondition(data.prefix(24).elementsEqual(PCAP.header))
                let record = 16 + 42 + Pandar40P.sequencedLength
                precondition(data.count == 24 + record * payloads.count && data.count == stats.bytes)
                for (index, expected) in payloads.enumerated() {
                    let start = 24 + index * record
                    precondition(Array(data[(start + 8)..<(start + 12)]) == [0x1c, 0x05, 0, 0])
                    let ip = Array(data[(start + 30)..<(start + 50)])
                    let sum = stride(from: 0, to: ip.count, by: 2).reduce(0) {
                        $0 + Int(ip[$1]) * 256 + Int(ip[$1 + 1])
                    }
                    precondition(sum % 65535 == 0 && Array(ip[12..<20]) == [127, 0, 0, 1, 127, 0, 0, 1])
                    precondition(Array(data[(start + 52)..<(start + 54)]) == [0x09, 0x40])
                    precondition(data[(start + 58)..<(start + record)].elementsEqual(expected))
                }
                finished.signal()
            }
        }
        recorder.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: directory)
        precondition(listening.wait(timeout: .now() + 5) == .success)
        for packet in payloads + [[0]] {
            let sent = withUnsafePointer(to: &destination) { pointer in
                pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { address in
                    packet.withUnsafeBytes {
                        sendto(peer, $0.baseAddress, $0.count, 0, address, socklen_t(MemoryLayout<sockaddr_in>.size))
                    }
                }
            }
            precondition(sent == packet.count)
        }
        precondition(observed.wait(timeout: .now() + 5) == .success)
        recorder.stop()
        precondition(finished.wait(timeout: .now() + 5) == .success)
        let files = try FileManager.default.contentsOfDirectory(atPath: directory.path)
        precondition(files.count == 1)

        let secondReady = DispatchSemaphore(value: 0)
        let secondFinished = DispatchSemaphore(value: 0)
        let interrupted = UDPRecorder { update in
            switch update {
            case .listening: secondReady.signal()
            case .statistics: break
            case .finished(let stats, let output, let error):
                precondition(stats.written == 0 && output?.pathExtension == "partial" && error != nil)
                secondFinished.signal()
            }
        }
        interrupted.start(ip: "127.0.0.1", port: Pandar40P.factoryPort, directory: directory)
        precondition(secondReady.wait(timeout: .now() + 5) == .success)
        interrupted.stop(interrupted: true)
        precondition(secondFinished.wait(timeout: .now() + 5) == .success)
        print("Pandar UDP loopback, sequence accounting, PCAP output and interrupted finalisation passed.")
    }
}
