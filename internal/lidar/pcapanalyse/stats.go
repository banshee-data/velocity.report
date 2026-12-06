// Package pcapanalyse measures Pandar40P capture integrity before frame assembly.
package pcapanalyse

import (
	"math"
	"sort"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
)

const bucketDuration = 10 * time.Second

// Range summarises a measurement without retaining an entry per packet.
type Range struct {
	Samples uint64  `json:"samples"`
	Min     float64 `json:"min"`
	Mean    float64 `json:"mean"`
	Max     float64 `json:"max"`
}

func (r *Range) add(x float64) {
	if r.Samples == 0 {
		r.Min, r.Max = x, x
	}
	r.Min, r.Max = min(r.Min, x), max(r.Max, x)
	r.Samples++
	r.Mean += (x - r.Mean) / float64(r.Samples)
}

// Stream describes one UDP flow. All time differences are in milliseconds.
// Expected/Missing describe the observed 32-bit sequence span and assume the
// sensor ran a continuous counter over that span.
type Stream struct {
	Source                 string           `json:"source"`
	Destination            string           `json:"destination"`
	Datagrams              uint64           `json:"datagrams"`
	Valid                  uint64           `json:"valid_packets"`
	Invalid                uint64           `json:"invalid_packets"`
	PayloadBytes           map[int]uint64   `json:"payload_bytes"`
	ReturnModes            map[uint8]uint64 `json:"return_modes"`
	CaptureSeconds         float64          `json:"capture_seconds"`
	Numbered               uint64           `json:"numbered"`
	Expected               *uint64          `json:"expected"`
	Missing                *uint64          `json:"missing"`
	Duplicates             uint64           `json:"duplicates"`
	Reordered              uint64           `json:"reordered"`
	SequenceGaps           int              `json:"sequence_gaps"`
	LargestSequenceGap     uint64           `json:"largest_sequence_gap"`
	CapturePacketMS        Range            `json:"capture_packet_ms"`
	SensorPacketMS         Range            `json:"sensor_packet_ms"`
	CaptureGaps10MS        uint64           `json:"capture_gaps_at_least_10_ms"`
	CaptureTimeBackwards   uint64           `json:"capture_time_backwards"`
	SensorTimeBackwards    uint64           `json:"sensor_time_backwards"`
	InvalidSensorTime      uint64           `json:"invalid_sensor_time"`
	RPM                    Range            `json:"rpm"`
	AzimuthWraps           uint64           `json:"azimuth_wraps"`
	CompleteRotations      uint64           `json:"complete_rotations"`
	CaptureRotationMS      Range            `json:"capture_rotation_ms"`
	SensorRotationMS       Range            `json:"sensor_rotation_ms"`
	LargestAzimuthStepDeg  float64          `json:"largest_azimuth_step_deg"`
	AzimuthStepsOverOneDeg uint64           `json:"azimuth_steps_over_one_deg"`
	AzimuthBackwards       uint64           `json:"azimuth_backwards"`
}

type sequenceRange struct{ low, high int64 }

// Sequences are retained as contiguous ranges. A healthy capture of any
// duration needs one range, and late packets can fill gaps in earlier ranges.
type sequenceSpans struct {
	ranges     []sequenceRange
	highest    int64
	duplicates uint64
	reordered  uint64
}

func (s *sequenceSpans) add(value uint32) {
	if len(s.ranges) == 0 {
		s.highest = int64(value)
		s.ranges = append(s.ranges, sequenceRange{s.highest, s.highest})
		return
	}
	key := s.highest + int64(int32(value-uint32(s.highest)))
	i := sort.Search(len(s.ranges), func(i int) bool { return s.ranges[i].high >= key-1 })
	if i < len(s.ranges) && s.ranges[i].low <= key && key <= s.ranges[i].high {
		s.duplicates++
		return
	}
	if key < s.highest {
		s.reordered++
	}
	s.highest = max(s.highest, key)
	if i == len(s.ranges) {
		s.ranges = append(s.ranges, sequenceRange{key, key})
	} else if s.ranges[i].high == key-1 {
		s.ranges[i].high = key
		if i+1 < len(s.ranges) && s.ranges[i+1].low == key+1 {
			s.ranges[i].high = s.ranges[i+1].high
			s.ranges = append(s.ranges[:i+1], s.ranges[i+2:]...)
		}
	} else if s.ranges[i].low == key+1 {
		s.ranges[i].low = key
	} else {
		s.ranges = append(s.ranges, sequenceRange{})
		copy(s.ranges[i+1:], s.ranges[i:])
		s.ranges[i] = sequenceRange{key, key}
	}
}

type accumulator struct {
	stream                          Stream
	sequences                       sequenceSpans
	captureFirst, captureLast       time.Time
	captureEnd                      time.Time
	sensorLast                      time.Time
	wrapCaptureLast, wrapSensorLast time.Time
	lastAzimuth                     uint16
	seenAzimuth                     bool
	wrapsByBucket                   map[int64]uint64
}

func (a *accumulator) observe(m parse.PacketMetadata, received time.Time) {
	s := &a.stream
	s.Valid++
	s.RPM.add(float64(m.MotorRPM))
	s.ReturnModes[m.ReturnMode]++
	if m.HasSequence {
		s.Numbered++
		a.sequences.add(m.Sequence)
	}
	if a.captureFirst.IsZero() {
		a.captureFirst = received
	}
	if !a.captureLast.IsZero() {
		dt := received.Sub(a.captureLast)
		s.CapturePacketMS.add(milliseconds(dt))
		if dt >= 10*time.Millisecond {
			s.CaptureGaps10MS++
		} else if dt < 0 {
			s.CaptureTimeBackwards++
		}
	}
	a.captureLast = received
	if received.After(a.captureEnd) {
		a.captureEnd = received
	}
	if m.SensorTime.IsZero() {
		s.InvalidSensorTime++
	} else if !a.sensorLast.IsZero() {
		dt := m.SensorTime.Sub(a.sensorLast)
		s.SensorPacketMS.add(milliseconds(dt))
		if dt < 0 {
			s.SensorTimeBackwards++
		}
	}
	a.sensorLast = m.SensorTime
	for _, angle := range m.Azimuths {
		if a.seenAzimuth {
			const turn = parse.ROTATION_MAX_UNITS
			step := (int(angle)-int(a.lastAzimuth)+turn+turn/2)%turn - turn/2
			s.LargestAzimuthStepDeg = max(s.LargestAzimuthStepDeg, math.Abs(float64(step))*parse.AZIMUTH_RESOLUTION)
			if step > 100 {
				s.AzimuthStepsOverOneDeg++
			} else if step < 0 {
				s.AzimuthBackwards++
			}
			if step > 0 && angle < a.lastAzimuth {
				a.observeWrap(received, m.SensorTime)
			}
		}
		a.seenAzimuth, a.lastAzimuth = true, angle
	}
}

func (a *accumulator) observeWrap(received, sensor time.Time) {
	a.stream.AzimuthWraps++
	if !a.wrapCaptureLast.IsZero() {
		a.stream.CompleteRotations++
		a.stream.CaptureRotationMS.add(milliseconds(received.Sub(a.wrapCaptureLast)))
		if !sensor.IsZero() && !a.wrapSensorLast.IsZero() {
			a.stream.SensorRotationMS.add(milliseconds(sensor.Sub(a.wrapSensorLast)))
		}
	}
	a.wrapCaptureLast, a.wrapSensorLast = received, sensor
	if a.wrapsByBucket != nil && !received.Before(a.captureFirst) {
		a.wrapsByBucket[int64(received.Sub(a.captureFirst)/bucketDuration)]++
	}
}

func (a *accumulator) finish() Stream {
	s := a.stream
	s.CaptureSeconds = a.captureEnd.Sub(a.captureFirst).Seconds()
	s.Duplicates, s.Reordered = a.sequences.duplicates, a.sequences.reordered
	if spans := a.sequences.ranges; s.Numbered > 0 && s.Numbered == s.Valid {
		expected := uint64(spans[len(spans)-1].high-spans[0].low) + 1
		missing := expected - (s.Numbered - s.Duplicates)
		s.Expected, s.Missing = &expected, &missing
		s.SequenceGaps = len(spans) - 1
		for i := 1; i < len(spans); i++ {
			s.LargestSequenceGap = max(s.LargestSequenceGap, uint64(spans[i].low-spans[i-1].high-1))
		}
	}
	return s
}

func milliseconds(dt time.Duration) float64 { return float64(dt) / float64(time.Millisecond) }
