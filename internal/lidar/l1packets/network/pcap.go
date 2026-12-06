//go:build pcap
// +build pcap

package network

import (
	"context"
	"fmt"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar"
	"github.com/google/gopacket"
	"github.com/google/gopacket/layers"
	"github.com/google/gopacket/pcap"
)

// ReadPCAPFile reads and processes LiDAR packets from a PCAP file.
// If forwarder is not nil, packets are forwarded to the configured destination.
// This function is only available when building with the 'pcap' build tag.
// startSeconds and durationSeconds allow subsection replay (startSeconds=0, durationSeconds=-1 means full file).
// packetOffset allows seeking to a specific 0-based packet index before processing.
// onProgress is called periodically with (currentPacket, totalPackets) for progress reporting.
func ReadPCAPFile(ctx context.Context, pcapFile string, udpPort int, parser Parser, frameBuilder FrameBuilder, stats PacketStatsInterface, forwarder *PacketForwarder, startSeconds float64, durationSeconds float64, packetOffset uint64, totalPackets uint64, onProgress func(current, total uint64)) error {
	return readPCAPFile(ctx, pcapFile, fmt.Sprintf("udp port %d", udpPort), parser, frameBuilder, stats, forwarder, startSeconds, durationSeconds, packetOffset, totalPackets, onProgress)
}

// ReadPCAPFileToPort replays datagrams whose destination matches udpPort.
// This function requires the 'pcap' build tag.
func ReadPCAPFileToPort(ctx context.Context, pcapFile string, udpPort int, parser Parser, frameBuilder FrameBuilder, stats PacketStatsInterface, startSeconds, durationSeconds float64) error {
	return readPCAPFile(ctx, pcapFile, fmt.Sprintf("udp dst port %d", udpPort), parser, frameBuilder, stats, nil, startSeconds, durationSeconds, 0, 0, nil)
}

func readPCAPFile(ctx context.Context, pcapFile, filterStr string, parser Parser, frameBuilder FrameBuilder, stats PacketStatsInterface, forwarder *PacketForwarder, startSeconds float64, durationSeconds float64, packetOffset uint64, totalPackets uint64, onProgress func(current, total uint64)) error {
	// Open PCAP file
	handle, err := pcap.OpenOffline(pcapFile)
	if err != nil {
		return fmt.Errorf("failed to open PCAP file %s: %w", pcapFile, err)
	}
	defer handle.Close()

	if err := handle.SetBPFFilter(filterStr); err != nil {
		return fmt.Errorf("failed to set BPF filter '%s': %w", filterStr, err)
	}
	diagf("PCAP BPF filter set: %s", filterStr)

	packetSource := gopacket.NewPacketSource(handle, handle.LinkType())
	var packetIndex uint64 // 0-based index across all matching packets
	packetCount := 0
	totalPoints := 0
	startTime := time.Now()
	skippingToOffset := packetOffset > 0

	var firstPacketTime time.Time
	var startThreshold time.Time
	var endThreshold time.Time
	skippingToStart := startSeconds > 0

	for {
		// Packets are read on this goroutine (nextPacket), not through
		// gopacket's channel, whose reader goroutine had to be woken for
		// every packet. Cancellation is checked before each read instead.
		if err := ctx.Err(); err != nil {
			diagf("PCAP reader stopping due to context cancellation (processed %d packets)", packetCount)
			return err
		}
		packet := nextPacket(packetSource)
		if packet == nil {
			// End of PCAP file
			elapsed := time.Since(startTime)
			diagf("PCAP file reading complete: %d packets processed in %v", packetCount, elapsed)
			if onProgress != nil {
				onProgress(packetIndex, totalPackets)
			}
			return nil
		}

		packetIndex++

		// Offset-based seek: skip packets until we reach the requested offset
		if skippingToOffset && packetIndex < packetOffset {
			continue
		}
		if skippingToOffset {
			skippingToOffset = false
			diagf("PCAP replay: seeked to packet offset %d", packetOffset)
		}

		// Report progress periodically (every 100 packets)
		if onProgress != nil && packetIndex%100 == 0 {
			onProgress(packetIndex, totalPackets)
		}

		// Calculate start/end thresholds on first packet
		captureTime := packet.Metadata().Timestamp
		if firstPacketTime.IsZero() {
			firstPacketTime = captureTime
			if startSeconds > 0 {
				startThreshold = firstPacketTime.Add(time.Duration(startSeconds * float64(time.Second)))
			} else {
				// When no start offset, use first packet time as the baseline
				// so duration thresholds are relative to the actual capture.
				startThreshold = firstPacketTime
			}
			if durationSeconds > 0 {
				endThreshold = startThreshold.Add(time.Duration(durationSeconds * float64(time.Second)))
			}
		}

		// Skip packets before start threshold
		if skippingToStart && !startThreshold.IsZero() && captureTime.Before(startThreshold) {
			continue
		}
		if skippingToStart {
			skippingToStart = false
			diagf("PCAP replay: started at %.2fs offset", startSeconds)
		}

		// Stop if we've reached the end threshold
		if !endThreshold.IsZero() && captureTime.After(endThreshold) {
			elapsed := time.Since(startTime)
			diagf("PCAP replay complete: reached duration limit of %.2fs (processed %d packets in %v)", durationSeconds, packetCount, elapsed)
			return nil
		}

		packetCount++

		// Extract UDP layer
		udpLayer := packet.Layer(layers.LayerTypeUDP)
		if udpLayer == nil {
			continue // Skip non-UDP packets (shouldn't happen with BPF filter)
		}

		udp, ok := udpLayer.(*layers.UDP)
		if !ok {
			continue
		}

		// Extract payload (LiDAR data)
		payload := udp.Payload
		if len(payload) == 0 {
			continue
		}

		// Record packet statistics
		if stats != nil {
			stats.AddPacket(len(payload))
		}

		// Forward packet if forwarder is configured
		if forwarder != nil {
			forwarder.ForwardAsync(payload)
		}

		// Parse and process the packet if parser is provided
		if parser != nil {
			// When replaying from PCAP, prefer capture timestamps over device clock
			if tsParser, ok := parser.(interface{ SetPacketTime(time.Time) }); ok {
				tsParser.SetPacketTime(packet.Metadata().Timestamp)
			}
			points, err := parser.ParsePacket(payload)
			if err != nil {
				opsf("Error parsing PCAP packet %d: %v", packetCount, err)
				continue
			}

			// Diagnostic: report parsed point counts to help debug empty backgrounds
			if len(points) == 0 {
				lidar.Tracef("PCAP packet %d parsed -> 0 points", packetCount)
			} else {
				totalPoints += len(points)
				// Debug-level: every 1000 packets
				if packetCount%1000 == 0 {
					lidar.Tracef("PCAP parsed points: packet=%d, points_this_packet=%d, total_parsed_points=%d",
						packetCount, len(points), totalPoints)
				}
			}

			if stats != nil {
				stats.AddPoints(len(points))
			}

			if frameBuilder != nil {
				frameBuilder.AddPointsPolar(points)
				motorSpeed := parser.GetLastMotorSpeed()
				if motorSpeed > 0 {
					frameBuilder.SetMotorSpeed(motorSpeed)
				}
			}
		}

		// Feed the optional progress reporter this packet's capture time and
		// motor speed so it can report RPM and points-per-frame.
		if obs, ok := stats.(ProgressObserver); ok {
			var rpm uint16
			if parser != nil {
				rpm = parser.GetLastMotorSpeed()
			}
			obs.ObserveProgress(captureTime, rpm)
		}

		// Log progress periodically
		if packetCount%10000 == 0 {
			elapsed := time.Since(startTime)
			tracef("PCAP progress: %d packets processed in %v (%.0f pkt/s)",
				packetCount, elapsed, float64(packetCount)/elapsed.Seconds())
		}
	}
}
