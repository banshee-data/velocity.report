package server

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/capexport"
	"github.com/google/gopacket"
	"github.com/google/gopacket/layers"
	"github.com/google/gopacket/pcapgo"
)

func TestCaptureMotionAPI(t *testing.T) {
	dir := t.TempDir()
	f, err := os.Create(filepath.Join(dir, "run.pcap"))
	if err != nil {
		t.Fatal(err)
	}
	writer := pcapgo.NewWriterNanos(f)
	if err := writer.WriteFileHeader(65535, layers.LinkTypeEthernet); err != nil {
		t.Fatal(err)
	}
	payload := make([]byte, 1262)
	for i := range 10 {
		b := payload[124*i:]
		b[0], b[1] = 0xff, 0xee
		binary.LittleEndian.PutUint16(b[4:], 2200)
	}
	buf := gopacket.NewSerializeBuffer()
	eth := &layers.Ethernet{SrcMAC: net.HardwareAddr{1, 2, 3, 4, 5, 6}, DstMAC: net.HardwareAddr{1, 2, 3, 4, 5, 7}, EthernetType: layers.EthernetTypeIPv4}
	ip := &layers.IPv4{Version: 4, TTL: 64, Protocol: layers.IPProtocolUDP, SrcIP: net.IPv4(192, 0, 2, 1), DstIP: net.IPv4(192, 0, 2, 2)}
	if err := gopacket.SerializeLayers(buf, gopacket.SerializeOptions{FixLengths: true}, eth, ip, &layers.UDP{SrcPort: 2368, DstPort: 2368}, gopacket.Payload(payload)); err != nil {
		t.Fatal(err)
	}
	n := len(buf.Bytes())
	if err := writer.WritePacket(gopacket.CaptureInfo{Timestamp: time.Unix(1788000000, 0), CaptureLength: n, Length: n}, buf.Bytes()); err != nil {
		t.Fatal(err)
	}
	if err := f.Close(); err != nil {
		t.Fatal(err)
	}
	ws := captureAPIServer(t, dir)
	stubCaptureProber(t)
	result := doRequest(t, ws, "POST", "/api/lidar/capture/scan", ws.handleCaptureScan)
	id := result["roots"].([]any)[0].(map[string]any)["sessions"].([]any)[0].(map[string]any)["session_id"].(string)
	target := "/api/lidar/capture/motion?session_id=" + id
	for _, suffix := range []string{"&from_ms=0&to_ms=100", "", "&from_ms=0&to_ms=100"} {
		rec := periodRequest(ws, "GET", target+suffix, "", ws.handleCaptureMotion)
		if rec.Code != 200 || rec.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
		if suffix != "" {
			var cloud capexport.Cloud
			if json.Unmarshal(rec.Body.Bytes(), &cloud) != nil || cloud.Packets != 1 || len(cloud.XYZ) == 0 {
				t.Fatalf("unexpected preview %s", rec.Body)
			}
		} else if !strings.Contains(rec.Body.String(), `"packets":1`) {
			t.Fatal("missing timeline")
		}
	}
}

func TestConfiguredMotionReview(t *testing.T) {
	ws, id := scannedSession(t, "a.pcap")
	target := "/api/lidar/capture/motion?session_id=" + id + "&odometry=1"
	get := func(url string, want int) string {
		t.Helper()
		rec := periodRequest(ws, "GET", url, "", ws.handleCaptureMotion)
		if rec.Code != want {
			t.Fatalf("status %d, want %d: %s", rec.Code, want, rec.Body)
		}
		return rec.Body.String()
	}
	t.Setenv("VELOCITY_MOTION_REVIEW", "")
	get(target, 204)
	get(target+"&from_ms=0&to_ms=50", 400)
	path := filepath.Join(t.TempDir(), "review.json")
	t.Setenv("VELOCITY_MOTION_REVIEW", path)
	get(target, 409)
	store, _ := ws.captureStore()
	rows, err := store.SessionFiles(id)
	if err != nil {
		t.Fatal(err)
	}
	row := rows[0]
	valid := fmt.Sprintf(`{"format":"motion-odometry-v1","start_ns":"%d","end_ns":"%d","size_bytes":%d,"captures":{"a.pcap":"%s"}}`, *row.FirstPacketNs, *row.LastPacketNs, row.SizeBytes, strings.Repeat("a", 64))
	put := func(data string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
	}
	put("bad")
	get(target, 409)
	put(strings.Replace(valid, "start_ns", "other", 1))
	get(target, 204)
	put(strings.Replace(valid, "a.pcap", "b.pcap", 1))
	get(target, 409)
	put(strings.Replace(valid, "size_bytes", "wrong", 1))
	get(target, 409)
	put(valid)
	if got := get(target, 200); got != valid {
		t.Fatal(got)
	}
}

func TestCaptureMotionValidation(t *testing.T) {
	ws, id := scannedSession(t, "a.pcap")
	check := func(s *Server, q string, want int) {
		t.Helper()
		rec := periodRequest(s, "GET", "/api/lidar/capture/motion?"+q, "", s.handleCaptureMotion)
		if rec.Code != want {
			t.Fatalf("query %q: got %d, want %d (%s)", q, rec.Code, want, rec.Body)
		}
	}
	base := "session_id=" + id
	check(ws, "", 400)
	check(&Server{}, base, 503)
	check(ws, "session_id=other", 404)
	for _, q := range []string{"from_ms=0", "to_ms=1", "from_ms=-1&to_ms=1", "from_ms=1&to_ms=1", "from_ms=0&to_ms=1001", "from_ms=300000&to_ms=300010", "from_ms=text&to_ms=60"} {
		check(ws, base+"&"+q, 400)
	}
	check(ws, base, 422)
	check(ws, base+"&from_ms=0&to_ms=10", 422)
	store, _ := ws.captureStore()
	rows, err := store.SessionFiles(id)
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"../escape", "gone.pcap", "replacement.pcap"} {
		row := rows[0]
		row.RelPath = name
		if name == "replacement.pcap" {
			if err := os.Symlink(filepath.Join(ws.captureRoots[0], "a.pcap"), filepath.Join(ws.captureRoots[0], name)); err != nil {
				t.Fatal(err)
			}
		}
		rows[0], row = row, rows[0]
		if _, err := ws.reviewSources(store, rows); err == nil {
			t.Fatalf("allowed %s", name)
		}
		rows[0] = row
	}
	rows[0].Present = false
	if _, err := ws.reviewSources(store, rows); err == nil {
		t.Fatal("allowed absent file")
	}
	if err := os.WriteFile(filepath.Join(ws.captureRoots[0], "a.pcap"), []byte("changed"), 0600); err != nil {
		t.Fatal(err)
	}
	check(ws, base, 409)
	ws.captureRoots = nil
	check(ws, base, 409)
	if err := ws.db.Close(); err != nil {
		t.Fatal(err)
	}
	check(ws, base, 500)
}

func TestMotionReviewCacheWait(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	cache := motionReviewCache{running: make(chan struct{})}
	if _, err := cache.get(ctx, nil, true); !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
	close(cache.running)
	cache.latest = &capexport.Review{}
	if got, err := cache.get(context.Background(), nil, true); err != nil || got != cache.latest {
		t.Fatal("missed cached result")
	}
}
