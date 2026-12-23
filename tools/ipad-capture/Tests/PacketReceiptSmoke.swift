import Darwin
import Foundation

func packetReceiptSmoke() throws {
    try loopbackReceipt(kernel: true)
    try loopbackReceipt(kernel: false)
    ancillaryTimestamps()
    receiptMetrics()
    latePackets()
}

private func loopbackReceipt(kernel: Bool) throws {
    let fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
    precondition(fd >= 0)
    defer { _ = Darwin.close(fd) }
    if kernel, !PacketReceipt.enableTimestamps(fd: fd) {
        throw CaptureError("SO_TIMESTAMP failed on the loopback socket.")
    }
    var address = sockaddr_in()
    address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    address.sin_family = sa_family_t(AF_INET)
    address.sin_addr.s_addr = INADDR_LOOPBACK.bigEndian
    var length = socklen_t(address.sin_len)
    withUnsafeMutablePointer(to: &address) { pointer in
        pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { destination in
            precondition(bind(fd, destination, length) == 0)
            precondition(getsockname(fd, destination, &length) == 0)
            var payload: UInt16 = 0x1234
            precondition(sendto(fd, &payload, 2, 0, destination, length) == 2)
            precondition(sendto(fd, &payload, 2, 0, destination, length) == 2)
        }
    }
    var event = pollfd(fd: fd, events: Int16(POLLIN), revents: 0)
    precondition(poll(&event, 1, 2000) == 1)
    // Already in the socket buffer. Kernel arrival must precede this wait.
    if kernel { usleep(20_000) }
    precondition(fcntl(fd, F_SETFL, O_NONBLOCK) == 0)
    var bytes = [UInt8](repeating: 0, count: 2)
    let receipt = PacketReceipt.receive(fd: fd, buffer: &bytes)
    precondition(receipt.error == 0 && receipt.size == 2 && bytes == [0x34, 0x12])
    precondition(receipt.sender.sin_port == address.sin_port)
    precondition(receipt.sender.sin_addr.s_addr == address.sin_addr.s_addr)
    precondition((receipt.arrival != nil) == kernel)
    var timing = ReceiptTiming()
    timing.observe(receipt)
    if kernel {
        precondition((timing.maxDequeueDelay ?? 0) >= 0.015)
    } else {
        precondition(
            receipt.seconds == receipt.readTime.tv_sec && receipt.micros == receipt.readTime.tv_usec
        )
        precondition(timing.maxDequeueDelay == nil)
    }
    bytes.removeLast()
    precondition(poll(&event, 1, 2000) == 1)
    let short = PacketReceipt.receive(fd: fd, buffer: &bytes)
    precondition(short.size < 0 && short.error == EMSGSIZE)
    let empty = PacketReceipt.receive(fd: fd, buffer: &bytes)
    precondition(empty.size < 0 && empty.error == EAGAIN)
}

private func ancillaryTimestamps() {
    // Put an unrelated one-byte message first, with three bytes of Darwin padding.
    var data = Data()
    func append<T>(_ value: T) { withUnsafeBytes(of: value) { data.append(contentsOf: $0) } }
    append(cmsghdr(cmsg_len: 13, cmsg_level: SOL_SOCKET, cmsg_type: SCM_RIGHTS))
    append(UInt32(0))
    let header = cmsghdr(cmsg_len: 28, cmsg_level: SOL_SOCKET, cmsg_type: SCM_TIMESTAMP)
    append(header)
    append(timeval(tv_sec: 1_800_000_000, tv_usec: 999_999))
    let time = data.withUnsafeBytes { PacketReceipt.timestamp(in: $0) }
    precondition(time?.tv_sec == 1_800_000_000 && time?.tv_usec == 999_999)
    for length in 0..<data.count {
        precondition(data.prefix(length).withUnsafeBytes { PacketReceipt.timestamp(in: $0) } == nil)
    }
    data.removeAll()
    append(header)
    append(timeval(tv_sec: 1_800_000_000, tv_usec: 1_000_000))
    precondition(data.withUnsafeBytes { PacketReceipt.timestamp(in: $0) } == nil)
    data.removeAll()
    append(cmsghdr())
    precondition(data.withUnsafeBytes { PacketReceipt.timestamp(in: $0) } == nil)
}

private func receiptMetrics() {
    var timing = ReceiptTiming()
    func observe(_ micros: Int32, read: Int32, kernel: Bool = true) {
        let arrival = timeval(tv_sec: 1_800_000_000, tv_usec: micros)
        let receipt = PacketReceipt(
            size: 1, error: 0, sender: sockaddr_in(),
            readTime: timeval(tv_sec: arrival.tv_sec, tv_usec: read), uptime: UInt64(read) * 1000,
            arrival: kernel ? arrival : nil)
        timing.observe(receipt)
    }
    observe(100, read: 100)
    observe(600, read: 250_600)
    observe(1100, read: 250_625)
    precondition(timing.jitter == 0 && timing.maxDequeueDelay == 0.25)
    precondition(abs(timing.maxReceiveGap! - 0.2505) < 1e-9)
    observe(1760, read: 250_650)
    precondition(abs(timing.jitter! - 10e-6) < 1e-9)
    observe(1750, read: 250_675)
    precondition(timing.jitter == nil)
    observe(0, read: 251_000, kernel: false)
    observe(0, read: 252_000, kernel: false)
    precondition(timing.jitter == nil && timing.kernelPackets == 5 && timing.fallbackPackets == 2)
}

private func latePackets() {
    var sequence = SequenceStats()
    let values: [UInt32?] = [UInt32.max - 1, 2, 0, nil, 0, 2, UInt32.max, UInt32.max - 2]
    for value in values { sequence.observe(value) }
    precondition(sequence.missing == 1 && sequence.forwardGaps == 3 && sequence.nonForward == 5)
    sequence.observe(1)
    precondition(sequence.missing == 0)
    sequence.observe(5000)
    sequence.observe(903)  // Outside the late-arrival window.
    precondition(sequence.missing == 4997)
    sequence.observe(904)
    sequence.observe(904)
    precondition(sequence.missing == 4996)
    sequence.observe(5001)
    sequence.observe(5002)
    sequence.observe(5001)  // A duplicate that reuses the ring slot for the missing ID 905.
    precondition(sequence.missing == 4996)
}
