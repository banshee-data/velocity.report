//go:build pcap

package pcapanalyse

import (
	"errors"
	"fmt"
	"io"
	"net"
	"sort"
	"strconv"

	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/network"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/google/gopacket"
	"github.com/google/gopacket/layers"
	"github.com/google/gopacket/pcap"
)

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
		if !ok || ip == nil {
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
	for _, a := range streams {
		s := a.finish()
		r.Streams = append(r.Streams, s)
		for index, count := range a.wrapsByBucket {
			offset := 10 * index
			elapsed := min(10, s.CaptureSeconds-float64(offset))
			rate := float64(0)
			if elapsed > 0 {
				rate = float64(count) / elapsed
			}
			r.Buckets = append(r.Buckets, Bucket{
				Source: s.Source, Destination: s.Destination, OffsetSeconds: offset, Wraps: count, Hz: rate,
			})
		}
	}
	sort.Slice(r.Streams, func(i, j int) bool {
		a, b := r.Streams[i], r.Streams[j]
		if a.Source != b.Source {
			return a.Source < b.Source
		}
		return a.Destination < b.Destination
	})
	sort.Slice(r.Buckets, func(i, j int) bool {
		a, b := r.Buckets[i], r.Buckets[j]
		if a.Source != b.Source {
			return a.Source < b.Source
		}
		if a.Destination != b.Destination {
			return a.Destination < b.Destination
		}
		return a.OffsetSeconds < b.OffsetSeconds
	})
	return r, nil
}
