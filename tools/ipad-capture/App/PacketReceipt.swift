import Darwin
import Dispatch
import Foundation

/// Keep the kernel arrival separate from the time the app drains the socket.
/// Direct integer conversion preserves all six decimal places in the PCAP.
struct PacketReceipt {
    let size: Int
    let error: Int32
    let sender: sockaddr_in
    let readTime: timeval
    let uptime: UInt64
    let arrival: timeval?

    var seconds: UInt32 { UInt32(clamping: (arrival ?? readTime).tv_sec) }
    var micros: UInt32 { UInt32(clamping: (arrival ?? readTime).tv_usec) }
    var dequeued: Date {
        Date(timeIntervalSince1970: Double(readTime.tv_sec) + Double(readTime.tv_usec) * 1e-6)
    }

    /// A failed option is non-fatal. Each packet independently falls back to
    /// readTime when the kernel supplies no usable ancillary timestamp.
    @discardableResult static func enableTimestamps(fd: Int32) -> Bool {
        var enabled: Int32 = 1
        return setsockopt(
            fd, SOL_SOCKET, SO_TIMESTAMP, &enabled, socklen_t(MemoryLayout<Int32>.size)) == 0
    }

    static func receive(fd: Int32, buffer: inout [UInt8]) -> PacketReceipt {
        var sender = sockaddr_in()
        var message = msghdr()
        var error: Int32 = 0
        var readTime = timeval()
        var uptime: UInt64 = 0
        return withUnsafeTemporaryAllocation(byteCount: 64, alignment: 8) { control in
            let size = withUnsafeMutablePointer(to: &sender) { address in
                buffer.withUnsafeMutableBytes { bytes in
                    var vector = iovec(iov_base: bytes.baseAddress, iov_len: bytes.count)
                    return withUnsafeMutablePointer(to: &vector) { vectorPointer in
                        message.msg_name = UnsafeMutableRawPointer(address)
                        message.msg_namelen = socklen_t(MemoryLayout<sockaddr_in>.size)
                        message.msg_iov = vectorPointer
                        message.msg_iovlen = 1
                        message.msg_control = control.baseAddress
                        message.msg_controllen = socklen_t(control.count)
                        let result = recvmsg(fd, &message, 0)
                        if result < 0 {
                            error = errno
                        } else if message.msg_flags & MSG_TRUNC != 0 {
                            error = EMSGSIZE
                            return -1
                        } else {
                            gettimeofday(&readTime, nil)
                            uptime = DispatchTime.now().uptimeNanoseconds
                        }
                        return result
                    }
                }
            }
            var arrival: timeval?
            if size >= 0, message.msg_flags & MSG_CTRUNC == 0,
                message.msg_controllen <= control.count
            {
                arrival = timestamp(
                    in: UnsafeRawBufferPointer(
                        rebasing: control.prefix(Int(message.msg_controllen))))
            }
            return PacketReceipt(
                size: size, error: error, sender: sender, readTime: readTime, uptime: uptime,
                arrival: arrival)
        }
    }

    /// Darwin CMSG_DATA and CMSG_NXTHDR align to 4 bytes even on arm64.
    /// The timeval can therefore be unaligned for a 64-bit load.
    static func timestamp(in control: UnsafeRawBufferPointer) -> timeval? {
        let headerSize = MemoryLayout<cmsghdr>.size
        var offset = 0
        while control.count - offset >= headerSize {
            let header = control.loadUnaligned(fromByteOffset: offset, as: cmsghdr.self)
            let length = Int(header.cmsg_len)
            guard length >= headerSize, length <= control.count - offset else { return nil }
            if header.cmsg_level == SOL_SOCKET, header.cmsg_type == SCM_TIMESTAMP {
                guard length >= headerSize + MemoryLayout<timeval>.size else { return nil }
                let time = control.loadUnaligned(
                    fromByteOffset: offset + headerSize, as: timeval.self)
                guard time.tv_sec > 0, UInt32(exactly: time.tv_sec) != nil,
                    (0..<1_000_000).contains(time.tv_usec)
                else { return nil }
                return time
            }
            offset += (length + 3) & ~3
        }
        return nil
    }
}

struct ReceiptTiming {
    private(set) var kernelPackets = 0
    private(set) var fallbackPackets = 0
    private(set) var maxReceiveGap: TimeInterval?
    private(set) var maxDequeueDelay: TimeInterval?
    private(set) var jitter: TimeInterval?
    private var lastUptime: UInt64?
    private var lastArrival: Int64?
    private var lastInterval: Int64?
    private var lastWasKernel = false

    mutating func observe(_ receipt: PacketReceipt) {
        if let lastUptime, receipt.uptime >= lastUptime {
            maxReceiveGap = max(maxReceiveGap ?? 0, Double(receipt.uptime - lastUptime) * 1e-9)
        }
        lastUptime = receipt.uptime
        let kernel = receipt.arrival != nil
        let arrival = Int64(receipt.seconds) * 1_000_000 + Int64(receipt.micros)
        if kernel {
            kernelPackets += 1
            let read = Int64(receipt.readTime.tv_sec) * 1_000_000 + Int64(receipt.readTime.tv_usec)
            if read >= arrival {
                maxDequeueDelay = max(maxDequeueDelay ?? 0, Double(read - arrival) * 1e-6)
            }
        } else {
            fallbackPackets += 1
        }

        // Smooth the change in inter-arrival time. Never compare intervals
        // across clock sources or a backwards wall clock adjustment.
        if let lastArrival, kernel == lastWasKernel, arrival >= lastArrival {
            let interval = arrival - lastArrival
            if let lastInterval {
                let change = Double(abs(interval - lastInterval)) * 1e-6
                jitter = jitter.map { $0 + (change - $0) / 16 } ?? change
            }
            lastInterval = interval
        } else {
            lastInterval = nil
            jitter = nil
        }
        lastArrival = arrival
        lastWasKernel = kernel
    }
}
