package pcapanalyse

import (
	"math"
	"reflect"
	"testing"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
)

func TestSequenceSpans(t *testing.T) {
	var s sequenceSpans
	for _, seq := range []uint32{math.MaxUint32 - 2, 2, 3, 6, 0, 1, math.MaxUint32, math.MaxUint32 - 1, 8, 8, 10, 5} {
		s.add(seq)
	}
	w := int64(math.MaxUint32)
	want := []sequenceRange{{w - 2, w + 4}, {w + 6, w + 7}, {w + 9, w + 9}, {w + 11, w + 11}}
	if !reflect.DeepEqual(s.ranges, want) || s.duplicates != 1 || s.reordered != 5 {
		t.Fatalf("range set = %+v", s)
	}
}

func TestAccumulatorSeparatesSensorAndCaptureClocks(t *testing.T) {
	start := time.Unix(1000, 0)
	a := accumulator{stream: Stream{ReturnModes: make(map[uint8]uint64)}, wrapsByBucket: make(map[int64]uint64)}
	first := parse.PacketMetadata{Azimuths: [10]uint16{35950, 35970, 35990, 10, 30, 50, 70, 90, 110, 130},
		HasSequence: true, Sequence: 40, MotorRPM: 600, ReturnMode: 0x38, SensorTime: start}
	second := parse.PacketMetadata{Azimuths: [10]uint16{10000, 20000, 30000, 35990, 10, 30, 50, 70, 90, 110},
		HasSequence: true, Sequence: 43, MotorRPM: 600, ReturnMode: 0x38, SensorTime: start.Add(100 * time.Millisecond)}
	a.observe(first, start)
	a.observe(second, start.Add(300*time.Millisecond))
	s := a.finish()
	if s.AzimuthWraps != 2 || s.CompleteRotations != 1 || s.CaptureRotationMS.Max != 300 ||
		s.SensorRotationMS.Max != 100 || s.CaptureGaps10MS != 1 || a.wrapsByBucket[0] != 2 {
		t.Fatalf("clock stats = %+v", s)
	}
	if *s.Expected != 4 || *s.Missing != 2 || s.SequenceGaps != 1 || s.LargestSequenceGap != 2 || s.AzimuthStepsOverOneDeg != 4 {
		t.Fatalf("gap stats = %+v", s)
	}
	first.HasSequence, first.SensorTime = false, time.Time{}
	a.observe(first, start.Add(250*time.Millisecond))
	s = a.finish()
	if s.Expected != nil || s.Missing != nil || s.CaptureTimeBackwards != 1 || s.InvalidSensorTime != 1 || s.AzimuthBackwards != 1 {
		t.Fatalf("mixed capture stats = %+v", s)
	}
	if s.CaptureSeconds != 0.3 {
		t.Errorf("capture span = %g s after a backwards timestamp, want 0.3 s", s.CaptureSeconds)
	}
}

func TestAccumulatorIncludesBackwardStepInMaximum(t *testing.T) {
	a := accumulator{stream: Stream{ReturnModes: make(map[uint8]uint64)}}
	m := parse.PacketMetadata{Azimuths: [10]uint16{10000, 10020, 10040, 5040, 5060, 5080, 5100, 5120, 5140, 5160}}
	a.observe(m, time.Unix(1000, 0))
	s := a.finish()
	if s.LargestAzimuthStepDeg != 50 || s.AzimuthBackwards != 1 || s.AzimuthStepsOverOneDeg != 0 || s.AzimuthWraps != 0 {
		t.Fatalf("azimuth stats = %+v", s)
	}
}

func TestAccumulatorCountsBackwardSensorClock(t *testing.T) {
	a := accumulator{stream: Stream{ReturnModes: make(map[uint8]uint64)}}
	start := time.Unix(1000, 0)
	m := parse.PacketMetadata{SensorTime: start}
	a.observe(m, start)
	m.SensorTime = start.Add(-time.Millisecond)
	a.observe(m, start.Add(time.Millisecond))
	s := a.finish()
	if s.SensorTimeBackwards != 1 || s.CaptureTimeBackwards != 0 || s.SensorPacketMS.Min != -1 {
		t.Fatalf("clock stats = %+v", s)
	}
}
