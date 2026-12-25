package capexport

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"os"
	"testing"
	"time"
)

func timedPayload(i int) []byte {
	p := append(hesaiPayload(0), 0, 0, 0, 0)
	binary.LittleEndian.PutUint16(p[1248:], 600)
	p[1254] = 0x38
	copy(p[1256:], []byte{26, 12, 31, 23, 59, 59})
	tick := 999700 + i*556
	if tick >= 1000000 {
		copy(p[1256:], []byte{27, 1, 1, 0, 0, 0})
	}
	binary.LittleEndian.PutUint32(p[1250:], uint32(tick%1000000))
	binary.LittleEndian.PutUint32(p[1262:], uint32(i-1))
	return p
}

func TestReviewClock(t *testing.T) {
	ctx := context.Background()
	origin := time.Unix(1800000000, 0)
	var files []ReviewFile
	for i, name := range []string{"a.pcap", "b.pcap"} {
		files = append(files, reviewCapture(t, name, writeClassic, []synthPacket{{ts: origin.Add(time.Duration(i) * 260 * time.Millisecond), data: udpFrame(t, lidarPort, timedPayload(i))}}))
	}
	// The ordinary helper writes the nanosecond variant. The sensor
	// replay only accepts little-endian microsecond receipt stamps.
	if r, err := MotionReview(ctx, files); err != nil || r.Sensor != nil {
		t.Fatal("accepted incompatible layout", err)
	}
	for i, file := range files {
		data, err := os.ReadFile(file.Path)
		if err != nil {
			t.Fatal(err)
		}
		binary.LittleEndian.PutUint32(data, 0xa1b2c3d4)
		binary.LittleEndian.PutUint32(data[28:], uint32(i*260000))
		if err := os.WriteFile(file.Path, data, 0600); err != nil {
			t.Fatal(err)
		}
	}
	idx, err := MotionReview(ctx, files)
	if err != nil || idx.Sensor == nil || idx.ID == idx.Sensor.ID || idx.Sensor.Source.Elapsed != 556000 || idx.Timing.MinUS != 556 || idx.GapCount != 1 || !idx.Activity[0].Gap || idx.Sensor.Activity[0].Gap {
		t.Fatal("bad timing", idx, err)
	}
	data, err := os.ReadFile(files[0].Path)
	if err != nil || fmt.Sprintf("%x", sha256.Sum256(data)) != idx.Source.Captures["a.pcap"] {
		t.Fatal("wrong digest")
	}
	for _, v := range [][3]int64{{0, 556000, 1}, {0, 556001, 2}, {556000, 560000, 1}, {1e9, 2e9, 0}} {
		cloud, err := idx.SensorPreview(ctx, v[0], v[1])
		if err != nil || int64(cloud.Packets) != v[2] {
			t.Fatal(v, cloud.Packets, err)
		}
	}
	if _, err := new(Review).SensorPreview(ctx, 0, 10000); err == nil {
		t.Fatal("allowed missing sensor axis")
	}
	if _, err := MotionReview(ctx, append(files, files[1])); err == nil {
		t.Fatal("duplicate capture")
	}
	files[0].Inode = 1
	if _, err := MotionReview(ctx, files); err == nil {
		t.Fatal("allowed replaced file")
	}
	files[0].Inode = 0
	files[1].First--
	if r, err := MotionReview(ctx, files); err != nil || r.Sensor != nil {
		t.Fatal("wrong first stamp", err)
	}
	files[1].Last--
	if r, err := MotionReview(ctx, files); err != nil || r.Sensor != nil {
		t.Fatal("wrong end stamp", err)
	}
}

func TestReviewClockGates(t *testing.T) {
	for _, change := range []func([]byte){
		func(p []byte) { p[1254] = 0 },
		func(p []byte) { p[1257] = 13 },
		func(p []byte) { p[1249] = 0 },
		func(p []byte) { p[1262] = 1 },
		func(p []byte) { p[3] = 255 },
		func(p []byte) { binary.LittleEndian.PutUint32(p[1250:], 1000000) },
		func(p []byte) { binary.LittleEndian.PutUint32(p[1250:], 311) },
	} {
		var c SensorTiming
		c.next(timedPayload(0))
		p := timedPayload(1)
		change(p)
		if _, ok := c.next(p); ok {
			t.Fatal("invalid sensor timing")
		}
	}
	var r Review
	for i := range 200 {
		r.recordGap(ReceiptGap{DelayUS: int64(200 - i)})
	}
	r.recordGap(ReceiptGap{DelayUS: -300})
	if len(r.ReceiptGaps) != 128 || r.ReceiptGaps[0].DelayUS != -300 {
		t.Fatal("lost worst receipt gap")
	}
}
