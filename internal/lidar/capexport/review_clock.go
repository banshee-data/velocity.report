package capexport

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"time"
)

// MotionSource binds offsets to the ordered PCAP bytes. Keep nanoseconds as
// decimal strings on the wire (the browser cannot represent them as doubles).
type MotionSource struct {
	Start    int64             `json:"start_ns,string"`
	End      int64             `json:"end_ns,string"`
	Size     int64             `json:"size_bytes"`
	Parts    []string          `json:"parts"`
	Captures map[string]string `json:"captures"`
	Clock    string            `json:"motion_clock"`
	Elapsed  int64             `json:"elapsed_ns,string"`
}

func (s MotionSource) ID() string {
	data, _ := json.Marshal(s)
	return fmt.Sprintf("%x", sha256.Sum256(data))
}

type ReceiptGap struct {
	ReceiptMS int64 `json:"receipt_ms"`
	SensorMS  int64 `json:"sensor_ms"`
	DelayUS   int64 `json:"delay_us"`
}

// The sensor calendar is a counter, never an absolute time source. These
// gates are paired with SensorClock in tools/route-slam/stream.py (#1517).
type SensorTiming struct {
	Packets         int   `json:"packets"`
	MinUS           int64 `json:"min_sensor_us"`
	MaxUS           int64 `json:"max_sensor_us"`
	first, previous int64
	seq             uint32
}

func sensorUS(p []byte) int64 {
	if len(p) != payloadSequence || p[1254] != 0x38 {
		return -1
	}
	rpm := binary.LittleEndian.Uint16(p[1248:])
	tick := binary.LittleEndian.Uint32(p[1250:])
	if rpm <= 570 || rpm >= 630 || tick >= 1000000 {
		return -1
	}
	for i := range blocksPerPacket {
		if binary.LittleEndian.Uint16(p[i*blockSize+2:]) >= 36000 {
			return -1
		}
	}
	d := p[1256:1262]
	t := time.Date(2000+int(d[0]), time.Month(d[1]), int(d[2]), int(d[3]), int(d[4]), int(d[5]), 0, time.UTC)
	if t.Year() != 2000+int(d[0]) || byte(t.Month()) != d[1] || byte(t.Day()) != d[2] || byte(t.Hour()) != d[3] || byte(t.Minute()) != d[4] || byte(t.Second()) != d[5] {
		return -1
	}
	return t.UnixMicro() + int64(tick)
}

func (c *SensorTiming) next(p []byte) (int64, bool) {
	us := sensorUS(p)
	if us < 0 {
		return 0, false
	}
	seq := binary.LittleEndian.Uint32(p[1262:])
	if c.Packets == 0 {
		c.first = us
		c.MinUS = 610
	} else {
		dt := us - c.previous
		if seq != c.seq+1 || dt < 500 || dt > 610 {
			return 0, false
		}
		c.MinUS = min(c.MinUS, dt)
		c.MaxUS = max(c.MaxUS, dt)
	}
	c.Packets++
	c.previous, c.seq = us, seq
	return (us - c.first) * 1000, true
}

// Keep the largest transport anomalies even in long captures. Negative
// intervals indicate a backwards receipt clock.
func (r *Review) recordGap(g ReceiptGap) {
	i, _ := slices.BinarySearchFunc(r.ReceiptGaps, g, func(a, b ReceiptGap) int {
		return int(math.Abs(float64(b.DelayUS)) - math.Abs(float64(a.DelayUS)))
	})
	if i < 128 {
		r.ReceiptGaps = slices.Insert(r.ReceiptGaps, i, g)
		r.ReceiptGaps = r.ReceiptGaps[:min(len(r.ReceiptGaps), 128)]
	}
}
