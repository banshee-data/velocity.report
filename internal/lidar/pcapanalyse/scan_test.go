//go:build pcap

package pcapanalyse

import (
	"encoding/binary"
	"net"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/google/gopacket"
	"github.com/google/gopacket/layers"
	"github.com/google/gopacket/pcapgo"
)

func TestScanClassicAndPCAPNG(t *testing.T) {
	for _, ng := range []bool{false, true} {
		name := "pcap"
		if ng {
			name = "pcapng"
		}
		t.Run(name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "capture."+name)
			writeFixture(t, path, ng)
			report, err := Scan(path, 0, true)
			if err != nil || report.Port != 2369 || len(report.Streams) != 3 {
				t.Fatalf("report = %+v, error = %v", report, err)
			}
			s := report.Streams[0]
			if s.Valid != 3 || s.Invalid != 1 || s.Datagrams != 4 || s.PayloadBytes[1266] != 3 ||
				*s.Expected != 4 || *s.Missing != 1 || s.Duplicates != 0 || report.Streams[1].Numbered != 1 {
				t.Fatalf("packet stats = %+v", report.Streams)
			}
			if _, err := Scan(path, 2371, false); err == nil {
				t.Fatal("accepted a port without datagrams")
			}
			if _, err := Scan(path, -1, false); err == nil {
				t.Fatal("accepted an invalid UDP port")
			}
		})
	}
	if _, err := Scan(filepath.Join(t.TempDir(), "missing"), 2369, false); err == nil {
		t.Fatal("accepted a missing capture")
	}
}

func TestScanReportsEmptyCaptureWindows(t *testing.T) {
	path := filepath.Join(t.TempDir(), "capture.pcap")
	writeFixture(t, path, false, 0, time.Second, 25*time.Second)
	report, err := Scan(path, 2369, true)
	if err != nil {
		t.Fatal(err)
	}
	if len(report.Buckets) != 5 {
		t.Fatalf("buckets = %+v", report.Buckets)
	}
	for i, want := range []Bucket{
		{OffsetSeconds: 0, Wraps: 1, Hz: 0.1},
		{OffsetSeconds: 10, Wraps: 0, Hz: 0},
		{OffsetSeconds: 20, Wraps: 1, Hz: 0.2},
		{OffsetSeconds: 0, Wraps: 1, Hz: 0},
		{OffsetSeconds: 0, Wraps: 1, Hz: 0},
	} {
		got := report.Buckets[i]
		if got.OffsetSeconds != want.OffsetSeconds || got.Wraps != want.Wraps || got.Hz != want.Hz {
			t.Errorf("bucket %d = %+v, want offset %d, wraps %d, rate %g", i, got, want.OffsetSeconds, want.Wraps, want.Hz)
		}
	}
}

func TestBucketCaptureEnd(t *testing.T) {
	start := time.Unix(1769904000, 0)
	a := &accumulator{captureFirst: start, captureEnd: start.Add(bucketDuration), wrapsByBucket: map[int64]uint64{0: 1}}
	var report Report
	if err := report.appendBuckets(a); err != nil || len(report.Buckets) != 1 {
		t.Fatalf("unexpected bucket after capture end: %+v (%v)", report.Buckets, err)
	}
	a.wrapsByBucket[1] = 1
	report.Buckets = nil
	if err := report.appendBuckets(a); err != nil || len(report.Buckets) != 2 || report.Buckets[1].Wraps != 1 {
		t.Fatalf("lost wrap at capture end: %+v (%v)", report.Buckets, err)
	}
}

func TestScanBoundsBucketOutput(t *testing.T) {
	path := filepath.Join(t.TempDir(), "capture.pcap")
	writeFixture(t, path, false, 0, time.Second, (maxReportBuckets+1)*bucketDuration)
	if _, err := Scan(path, 2369, true); err == nil || !strings.Contains(err.Error(), "--stats-10s") {
		t.Fatalf("dense bucket limit error = %v", err)
	}
	if _, err := Scan(path, 2369, false); err != nil {
		t.Fatalf("capture health without timeline: %v", err)
	}
}

func TestScanRejectsTruncatedCapture(t *testing.T) {
	path := filepath.Join(t.TempDir(), "truncated.pcap")
	writeFixture(t, path, false)
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Truncate(path, info.Size()-1); err != nil {
		t.Fatal(err)
	}
	for _, port := range []int{0, 2369} {
		if _, err := Scan(path, port, false); err == nil {
			t.Errorf("accepted a truncated capture with port %d", port)
		}
	}
}

func writeFixture(t *testing.T, path string, ng bool, offsets ...time.Duration) {
	t.Helper()
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	var writePacket func(gopacket.CaptureInfo, []byte) error
	if ng {
		intf := pcapgo.DefaultNgInterface
		intf.LinkType, intf.SnapLength = layers.LinkTypeEthernet, 65535
		w, err := pcapgo.NewNgWriterInterface(f, intf, pcapgo.DefaultNgWriterOptions)
		if err != nil {
			t.Fatal(err)
		}
		defer func() {
			if err := w.Flush(); err != nil {
				t.Error(err)
			}
		}()
		writePacket = w.WritePacket
	} else {
		w := pcapgo.NewWriter(f)
		if err := w.WriteFileHeader(65535, layers.LinkTypeEthernet); err != nil {
			t.Fatal(err)
		}
		writePacket = w.WritePacket
	}
	start := time.Unix(1769904000, 0)
	for i, seq := range []uint32{40, 41, 43, 44, 10, 5, 9, 11} {
		eth := &layers.Ethernet{SrcMAC: net.HardwareAddr{0, 1, 2, 3, 4, 5}, DstMAC: net.HardwareAddr{0, 1, 2, 3, 4, 6}, EthernetType: layers.EthernetTypeIPv4}
		ip := &layers.IPv4{Version: 4, IHL: 5, TTL: 64, Protocol: layers.IPProtocolUDP, SrcIP: net.IPv4(192, 0, 2, 1), DstIP: net.IPv4(192, 0, 2, 3)}
		udp := &layers.UDP{SrcPort: 10000, DstPort: 2369}
		if i == 4 {
			udp.DstPort = 2370
		} else if i == 5 {
			ip.DstIP = net.IPv4(192, 0, 2, 4)
		} else if i == 6 {
			ip.SrcIP = net.IPv4(192, 0, 2, 2)
		}
		p := make([]byte, parse.PACKET_SIZE_SEQUENCE)
		for j := 0; j < parse.BLOCKS_PER_PACKET; j++ {
			p[j*parse.BLOCK_SIZE], p[j*parse.BLOCK_SIZE+1] = 0xff, 0xee
			binary.LittleEndian.PutUint16(p[j*parse.BLOCK_SIZE+2:], uint16((35800+20*i+20*j)%36000))
		}
		binary.LittleEndian.PutUint16(p[parse.TAIL_START+8:], 600)
		copy(p[parse.TAIL_START+16:], []byte{26, 2, 1, 0, 0, 0})
		binary.LittleEndian.PutUint32(p[parse.PACKET_SIZE_STANDARD:], seq)
		if i == 3 {
			p = p[:4]
		}
		b := gopacket.NewSerializeBuffer()
		if err := gopacket.SerializeLayers(b, gopacket.SerializeOptions{FixLengths: true},
			eth, ip, udp, gopacket.Payload(p)); err != nil {
			t.Fatal(err)
		}
		offset := time.Duration(i) * time.Millisecond
		if i < len(offsets) {
			offset = offsets[i]
		}
		data, originalLength := b.Bytes(), len(b.Bytes())
		if i == 7 {
			// Enough bytes to match the port filter, but no complete UDP header.
			data = data[:14+20+4]
		}
		if err := writePacket(gopacket.CaptureInfo{Timestamp: start.Add(offset),
			CaptureLength: len(data), Length: originalLength}, data); err != nil {
			t.Fatal(err)
		}
	}
}
