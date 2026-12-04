//go:build pcap

package pcapanalyse

import (
	"errors"
	"fmt"
	"io"
	"net"
	"sort"
	"strconv"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/network"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/google/gopacket"
	"github.com/google/gopacket/layers"
	"github.com/google/gopacket/pcap"
)

// Limit dense output when a corrupt capture clock spans years.
const maxReportBuckets = 1_000_000

// Report holds the measurements for streams on one capture's selected port.
type Report struct {
	File      string   `json:"file"`
	Port      int      `json:"port"`
	Reference bool     `json:"reference,omitempty"`
	Streams   []Stream `json:"streams"`
	Buckets   []Bucket `json:"buckets,omitempty"`
}

// Bucket describes azimuth wraps observed during one capture-clock window.
type Bucket struct {
	Source        string  `json:"source"`
	Destination   string  `json:"destination"`
	OffsetSeconds int64   `json:"offset_seconds"`
	Wraps         uint64  `json:"wraps"`
	Hz            float64 `json:"hz"`
}

type flow struct {
	addresses gopacket.Flow
	ports     gopacket.Flow
}

// Scan reads matching datagrams only. A zero port uses the production replay port detector.
func Scan(file string, port int, buckets bool) (Report, error) {
	r := Report{File: file, Port: port, Streams: []Stream{}}
	if port == 0 {
		detected, err := network.DetectUDPPort(file)
		if err != nil {
			return r, fmt.Errorf("detect UDP port: %w", err)
		}
		r.Port = detected
	}
	h, err := pcap.OpenOffline(file)
	if err != nil {
		return r, err
	}
	defer h.Close()
	if err := h.SetBPFFilter(fmt.Sprintf("udp dst port %d", r.Port)); err != nil {
		return r, err
	}

	streams := make(map[flow]*accumulator)
	source := gopacket.NewPacketSource(h, h.LinkType())
	for {
		packet, err := source.NextPacket()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return r, fmt.Errorf("read capture: %w", err)
		}
		ip := packet.NetworkLayer()
		udp, ok := packet.TransportLayer().(*layers.UDP)
		if !ok || ip == nil || int(udp.DstPort) != r.Port {
			continue
		}
		k := flow{ip.NetworkFlow(), udp.TransportFlow()}
		a := streams[k]
		if a == nil {
			a = &accumulator{stream: Stream{
				Source:       net.JoinHostPort(k.addresses.Src().String(), strconv.Itoa(int(udp.SrcPort))),
				Destination:  net.JoinHostPort(k.addresses.Dst().String(), strconv.Itoa(int(udp.DstPort))),
				PayloadBytes: make(map[int]uint64),
				ReturnModes:  make(map[uint8]uint64),
			}}
			if buckets {
				a.wrapsByBucket = make(map[int64]uint64)
			}
			streams[k] = a
		}
		a.stream.Datagrams++
		a.stream.PayloadBytes[len(udp.Payload)]++
		m, err := parse.InspectPacket(udp.Payload)
		if err != nil {
			a.stream.Invalid++
			continue
		}
		a.observe(m, packet.Metadata().Timestamp)
	}
	if len(streams) == 0 {
		return r, fmt.Errorf("no UDP datagrams on destination port %d", r.Port)
	}
	ordered := make([]*accumulator, 0, len(streams))
	for _, a := range streams {
		ordered = append(ordered, a)
	}
	sort.Slice(ordered, func(i, j int) bool {
		a, b := ordered[i].stream, ordered[j].stream
		if a.Source != b.Source {
			return a.Source < b.Source
		}
		return a.Destination < b.Destination
	})
	for _, a := range ordered {
		r.Streams = append(r.Streams, a.finish())
		if buckets && a.stream.Valid > 0 {
			if err := r.appendBuckets(a); err != nil {
				return r, err
			}
		}
	}
	return r, nil
}

func (r *Report) appendBuckets(a *accumulator) error {
	duration := a.captureEnd.Sub(a.captureFirst)
	last := int64(duration / bucketDuration)
	// Skip an unobserved trailing window when the last packet lands on its boundary.
	if last > 0 && duration%bucketDuration == 0 && a.wrapsByBucket[last] == 0 {
		last--
	}
	if last+1 > int64(maxReportBuckets-len(r.Buckets)) {
		return fmt.Errorf("capture exceeds %d ten-second windows; rerun without --stats-10s", maxReportBuckets)
	}
	for index := int64(0); index <= last; index++ {
		offset := time.Duration(index) * bucketDuration
		elapsed := min(bucketDuration, duration-offset)
		count := a.wrapsByBucket[index]
		rate := 0.0
		if elapsed > 0 {
			rate = float64(count) / elapsed.Seconds()
		}
		r.Buckets = append(r.Buckets, Bucket{
			Source: a.stream.Source, Destination: a.stream.Destination,
			OffsetSeconds: int64(offset / time.Second), Wraps: count, Hz: rate,
		})
	}
	return nil
}
