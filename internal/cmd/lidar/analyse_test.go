//go:build pcap

package lidar

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"io"
	"net"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	radarassets "github.com/banshee-data/velocity.report"
	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/network"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/banshee-data/velocity.report/internal/lidar/pcapanalyse"
	"github.com/google/gopacket"
	"github.com/google/gopacket/layers"
	"github.com/google/gopacket/pcapgo"
)

func TestAnalyseRejectsBadInputs(t *testing.T) {
	for _, tc := range []struct {
		args []string
		code int
	}{
		{[]string{"-h"}, 0},
		{[]string{"-nope"}, 2},
		{nil, 2},
		{[]string{"-pcap", "unused", "-port", "-1"}, 2},
		{[]string{"-pcap", "unused", "extra"}, 2},
		{[]string{"-reference", "missing.pcapng"}, 1},
	} {
		var out, stderr bytes.Buffer
		if got := analyse(tc.args, &out, &stderr); got != tc.code {
			t.Errorf("analyse(%q) = %d, want %d: %s", tc.args, got, tc.code, stderr.String())
		}
	}
}

func TestAnalyseReportsCaptureAndReplay(t *testing.T) {
	file := writeAnalyseCapture(t, []analyseDatagram{
		{source: 1, from: 10000, to: 2369},
		{source: 1, from: 10000, to: 2369, offset: time.Second},
		{source: 1, from: 10000, to: 2369, offset: 25 * time.Second},
		{source: 2, from: 2369, to: 10000, offset: 26 * time.Second},
	})
	var out, stderr bytes.Buffer
	if code := analyse([]string{"--reference", file, "--pcap", file, "--stats-10s", "--pipeline", "--json"}, &out, &stderr); code != 0 {
		t.Fatalf("analyse returned %d: %s", code, stderr.String())
	}
	var reports []analysisReport
	if err := json.Unmarshal(out.Bytes(), &reports); err != nil {
		t.Fatal(err)
	}
	if len(reports) != 2 || !reports[0].Reference || reports[1].Reference {
		t.Fatalf("unexpected capture order: %+v", reports)
	}
	for _, report := range reports {
		if report.Port != 2369 || len(report.Streams) != 1 || report.Streams[0].Valid != 3 || report.Pipeline == nil || report.Pipeline.Metrics.Work.Frames == 0 {
			t.Fatalf("unexpected capture and replay summary: %+v", report)
		}
		if len(report.Buckets) != 3 || report.Buckets[1].OffsetSeconds != 10 || report.Buckets[1].Wraps != 0 {
			t.Fatalf("missing zero-rate window in %+v", report.Buckets)
		}
	}
	out.Reset()
	if code := analyse([]string{"--pcap", file, "--stats-10s", "--pipeline"}, &out, &stderr); code != 0 {
		t.Fatalf("text report returned %d: %s", code, stderr.String())
	}
	if text := out.String(); !strings.Contains(text, "(000:10) frame_rate: 0.00 Hz") || !strings.Contains(text, "Pipeline full") {
		t.Fatalf("incomplete text output: %s", text)
	}
	if code := quiet(t, func() int { return Main([]string{"pcap-analyse", "--pcap", file}) }); code != 0 {
		t.Errorf("lidar pcap-analyse returned %d", code)
	}

	var stats replayPacketCount
	if err := network.ReadPCAPFileToPort(context.Background(), file, 2369, nil, nil, &stats, 0, -1); err != nil || stats.count != 3 {
		t.Fatalf("destination-only replay read %d packets: %v", stats.count, err)
	}
	stats.count = 0
	if err := network.ReadPCAPFile(context.Background(), file, 2369, nil, nil, &stats, nil, 0, -1, 0, 0, nil); err != nil || stats.count != 4 {
		t.Fatalf("regular PCAP replay read %d packets: %v", stats.count, err)
	}
}

func TestAnalysePipelineRejectsMixedFlows(t *testing.T) {
	file := writeAnalyseCapture(t, []analyseDatagram{
		{source: 1, from: 10000, to: 2369}, {source: 2, from: 10000, to: 2369},
	})
	var out, stderr bytes.Buffer
	if code := analyse([]string{"--pcap", file, "--pipeline"}, &out, &stderr); code != 1 || out.Len() != 0 || !strings.Contains(stderr.String(), "2 UDP flows") {
		t.Fatalf("pipelined mixed flows returned %d: stdout=%q stderr=%q", code, out.String(), stderr.String())
	}
	if code := analyse([]string{"--pcap", file, "--json"}, &out, &stderr); code != 0 {
		t.Fatalf("health-only audit returned %d: %s", code, stderr.String())
	}
	var reports []analysisReport
	if err := json.Unmarshal(out.Bytes(), &reports); err != nil || len(reports) != 1 || len(reports[0].Streams) != 2 || reports[0].Pipeline != nil {
		t.Fatalf("health-only audit = %s (%v)", out.String(), err)
	}
}

func TestAnalyseReportsConfigAndOutputErrors(t *testing.T) {
	file := writeAnalyseCapture(t, []analyseDatagram{{source: 1, from: 10000, to: 2369}})
	badConfig := filepath.Join(t.TempDir(), "bad-config.json")
	if err := os.WriteFile(badConfig, []byte("{"), 0o600); err != nil {
		t.Fatal(err)
	}
	unsupported := filepath.Join(t.TempDir(), "unsupported.json")
	cfg, err := config.ParseTuningConfig(radarassets.TuningDefaults)
	if err != nil {
		t.Fatal(err)
	}
	cfg.L4.Engine = "hdbscan_adaptive_v1"
	cfg.L4.HdbscanAdaptiveV1 = &config.L4HdbscanAdaptiveV1{
		L4Common: cfg.L4.DbscanXyV1.L4Common, MinClusterSize: 4, MinSamples: 2,
	}
	cfg.L4.DbscanXyV1 = nil
	data, err := json.Marshal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(unsupported, data, 0o600); err != nil {
		t.Fatal(err)
	}
	readOnly, err := os.Open(file)
	if err != nil {
		t.Fatal(err)
	}
	defer readOnly.Close()
	invalidCapture := writeAnalyseCapture(t, []analyseDatagram{{source: 1, from: 10000, to: 2369, malformed: true}})
	for _, tc := range []struct {
		args []string
		out  io.Writer
		want string
	}{
		{[]string{"--pcap", file, "--pipeline", "--config", badConfig}, io.Discard, "load tuning"},
		{[]string{"--pcap", file, "--pipeline", "--config", unsupported}, io.Discard, "unsupported l4.engine"},
		{[]string{"--pcap", invalidCapture, "--pipeline"}, io.Discard, "no valid Pandar40P packets"},
		{[]string{"--pcap", file, "--json"}, readOnly, "write"},
	} {
		var stderr bytes.Buffer
		if code := analyse(tc.args, tc.out, &stderr); code != 1 || !strings.Contains(stderr.String(), tc.want) {
			t.Errorf("analyse(%q) returned %d, stderr = %q, want %q", tc.args, code, stderr.String(), tc.want)
		}
	}
}

func TestPrintCaptureHealth(t *testing.T) {
	expected, missing := uint64(42), uint64(2)
	var buf bytes.Buffer
	printCaptureHealth(&buf, pcapanalyse.Report{File: "a.pcap", Port: 2369, Reference: true, Streams: []pcapanalyse.Stream{
		{Valid: 40, Numbered: 40, Expected: &expected, Missing: &missing, SensorRotationMS: pcapanalyse.Range{Samples: 1, Min: 100, Mean: 100, Max: 100}},
		{Valid: 1},
	}})
	for _, want := range []string{"Reference a.pcap", "42 expected, 2 missing", "100.000–100.000", "Sequence span unavailable", "rotation intervals unavailable"} {
		if !strings.Contains(buf.String(), want) {
			t.Errorf("missing %q in %s", want, buf.String())
		}
	}
}

type replayPacketCount struct{ count int }

func (c *replayPacketCount) AddPacket(int) { c.count++ }
func (*replayPacketCount) AddDropped()     {}
func (*replayPacketCount) AddPoints(int)   {}
func (*replayPacketCount) LogStats(bool)   {}

type analyseDatagram struct {
	source    byte
	from, to  layers.UDPPort
	offset    time.Duration
	malformed bool
}

func writeAnalyseCapture(t *testing.T, datagrams []analyseDatagram) string {
	t.Helper()
	file := filepath.Join(t.TempDir(), "capture.pcap")
	f, err := os.Create(file)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	w := pcapgo.NewWriter(f)
	if err := w.WriteFileHeader(65535, layers.LinkTypeEthernet); err != nil {
		t.Fatal(err)
	}
	for i, d := range datagrams {
		eth := &layers.Ethernet{SrcMAC: net.HardwareAddr{2, 0, 0, 0, 0, d.source}, DstMAC: net.HardwareAddr{2, 0, 0, 0, 0, 10}, EthernetType: layers.EthernetTypeIPv4}
		ip := &layers.IPv4{Version: 4, IHL: 5, TTL: 64, Protocol: layers.IPProtocolUDP, SrcIP: net.IPv4(192, 0, 2, d.source), DstIP: net.IPv4(192, 0, 2, 10)}
		udp := &layers.UDP{SrcPort: d.from, DstPort: d.to}
		payload := make([]byte, parse.PACKET_SIZE_SEQUENCE)
		for block := 0; block < parse.BLOCKS_PER_PACKET; block++ {
			p := payload[block*parse.BLOCK_SIZE:]
			p[0], p[1] = 0xff, 0xee
			binary.LittleEndian.PutUint16(p[2:], uint16((35950+20*block)%36000))
			for channel := 0; channel < parse.CHANNELS_PER_BLOCK; channel++ {
				binary.LittleEndian.PutUint16(p[4+channel*parse.BYTES_PER_CHANNEL:], 2500)
			}
		}
		binary.LittleEndian.PutUint16(payload[parse.TAIL_START+8:], 600)
		binary.LittleEndian.PutUint32(payload[parse.TAIL_START+10:], uint32(1000*i))
		payload[parse.TAIL_START+14] = 0x38
		copy(payload[parse.TAIL_START+16:], []byte{26, 2, 1, 0, 0, 0})
		binary.LittleEndian.PutUint32(payload[parse.PACKET_SIZE_STANDARD:], uint32(i+1))
		if d.malformed {
			payload = payload[:4]
		}
		b := gopacket.NewSerializeBuffer()
		if err := gopacket.SerializeLayers(b, gopacket.SerializeOptions{FixLengths: true}, eth, ip, udp, gopacket.Payload(payload)); err != nil {
			t.Fatal(err)
		}
		ci := gopacket.CaptureInfo{Timestamp: time.Unix(1769904000, 0).Add(d.offset), CaptureLength: len(b.Bytes()), Length: len(b.Bytes())}
		if err := w.WritePacket(ci, b.Bytes()); err != nil {
			t.Fatal(err)
		}
	}
	return file
}
