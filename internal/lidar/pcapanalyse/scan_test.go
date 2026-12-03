//go:build pcap

package pcapanalyse

import (
	"encoding/binary"
	"net"
	"os"
	"path/filepath"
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
			if err != nil || report.Port != 2369 || len(report.Streams) != 2 {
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
		})
	}
	if _, err := Scan(filepath.Join(t.TempDir(), "missing"), 2369, false); err == nil {
		t.Fatal("accepted a missing capture")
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

func writeFixture(t *testing.T, path string, ng bool) {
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
	for i, seq := range []uint32{40, 41, 43, 44, 10, 5} {
		eth := &layers.Ethernet{SrcMAC: net.HardwareAddr{0, 1, 2, 3, 4, 5}, DstMAC: net.HardwareAddr{0, 1, 2, 3, 4, 6}, EthernetType: layers.EthernetTypeIPv4}
		ip := &layers.IPv4{Version: 4, IHL: 5, TTL: 64, Protocol: layers.IPProtocolUDP, SrcIP: net.IPv4(192, 0, 2, 1), DstIP: net.IPv4(192, 0, 2, 3)}
		udp := &layers.UDP{SrcPort: 10000, DstPort: 2369}
		if i == 4 {
			udp.DstPort = 2370
		} else if i == 5 {
			ip.SrcIP = net.IPv4(192, 0, 2, 2)
		}
		p := make([]byte, parse.PACKET_SIZE_SEQUENCE)
		for j := range parse.BLOCKS_PER_PACKET {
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
		if err := writePacket(gopacket.CaptureInfo{Timestamp: start.Add(time.Duration(i) * time.Millisecond),
			CaptureLength: len(b.Bytes()), Length: len(b.Bytes())}, b.Bytes()); err != nil {
			t.Fatal(err)
		}
	}
}
