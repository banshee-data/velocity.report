package scene

import (
	"crypto/sha256"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strconv"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints/recorder"
)

// WholeTrackWindow describes selection within the original VRLOG. The end
// names an actual withheld rotation, even if stride hides its neighbour.
type WholeTrackWindow struct {
	EndExclusiveNS string `json:"end_exclusive_ns"`
	FilterSHA256   string `json:"filter_record_sha256"`
	Rotations      int    `json:"rotations"`
	BoundaryIDs    int    `json:"boundary_ids"`
	UnconfirmedIDs int    `json:"no_confirmed_observation_ids"`
	CompleteIDs    int    `json:"complete_ids"`
	Observations   int    `json:"confirmed_observations"`
}

type observedPeak struct {
	speed   float32
	frameNS int64
	source  string
}

type wholeTrack struct {
	first, last  int
	outside      bool
	observations int
	vehicle, car bool
	peak         observedPeak
}

type trackWindow struct {
	clock  []int64
	meta   WholeTrackWindow
	tracks map[string]*wholeTrack
}

// Match the filter and VRLOG in lockstep. In particular, neither a matching
// sensor name nor a plausible timestamp is enough to pair a different run.
func nextRotation(rep *recorder.Replayer) (*l9endpoints.FrameBundle, error) {
	for {
		f, err := rep.ReadFrame()
		if err != nil {
			return nil, err
		}
		if f.FrameType != l9endpoints.FrameTypeBackground {
			return f, nil
		}
	}
}

func (v *wholeTrack) add(t l9endpoints.Track, step l5tracks.FilterStep, frame, start, end int64, rotation int) error {
	p := step.Posterior
	confirmed := t.State == l9endpoints.TrackStateConfirmed
	if step.FrameUnixNanos != frame || step.Confirmed != confirmed || step.Observed != (t.Misses == 0) ||
		(step.Support != l5tracks.SupportUnrecorded && (step.Support == l5tracks.SupportObserved) != step.Observed) ||
		step.UpdateRefused || p.X != t.X || p.Y != t.Y || p.VX != t.VX || p.VY != t.VY ||
		t.FirstSeenNanos <= 0 || t.LastSeenNanos < t.FirstSeenNanos {
		return fmt.Errorf("inconsistent tracker evidence at %d", frame)
	}
	v.last = rotation
	v.outside = v.outside || t.FirstSeenNanos < start || t.LastSeenNanos >= end
	if !step.Observed {
		return nil
	}
	mt := step.Observation.MeasurementUnixNanos
	if mt <= 0 || !step.Observation.Applied() {
		return fmt.Errorf("missing applied measurement at %d", frame)
	}
	v.outside = v.outside || mt < start || mt >= end
	if !confirmed {
		return nil
	}
	v.observations++
	v.car = v.car || t.ObjectClass == "car"
	v.vehicle = v.vehicle || modeOf(t.ObjectClass) == "vehicle"
	speed, source := t.SpeedMps, "tracker"
	if m := t.BumperMotion; m != nil {
		source = "tracker_fallback"
		if m.Supported {
			speed, source = m.SpeedMps, "bumper"
		}
	}
	if speed < 0 || math.IsInf(float64(speed), 0) || math.IsNaN(float64(speed)) {
		return fmt.Errorf("invalid observed speed at %d", frame)
	}
	// Keep the first maximum before rounding. As in the standard export,
	// any supported bumper reading takes precedence over tracker fallbacks.
	bumper, haveBumper := source == "bumper", v.peak.source == "bumper"
	if v.peak.frameNS == 0 || (bumper && !haveBumper) || (bumper == haveBumper && speed > v.peak.speed) {
		v.peak = observedPeak{speed, frame, source}
	}
	return nil
}

func wholeTracks(rep *recorder.Replayer, opts Options) (*trackWindow, error) {
	end := opts.WholeTracksBeforeNS
	if end <= 0 || opts.Kind != KindTracks || opts.FrameCount != 0 || opts.StartFrame < 0 || opts.SmoothedTrail || opts.Following != nil {
		return nil, fmt.Errorf("whole tracks need a positive exclusive end, online tracks, a non-negative start and no frame count or following overlay")
	}
	w := &trackWindow{tracks: make(map[string]*wholeTrack)}
	src := rep.Header()
	var start, prev int64
	rotation, cut := 0, -1
	file, err := os.Open(filepath.Join(opts.VRLOGPath, recorder.FilterRecordFile))
	if err != nil {
		return nil, fmt.Errorf("whole tracks require the filter record: %w", err)
	}
	defer file.Close()
	h := sha256.New()
	hdr, err := recorder.ReadFilterRecordFrom(io.TeeReader(file, h), func(ff l5tracks.FilterFrame) error {
		f, err := nextRotation(rep)
		if err != nil {
			return fmt.Errorf("read rotation %d: %w", rotation, err)
		}
		now := f.TimestampNanos
		if now <= prev || now != ff.FrameUnixNanos {
			return fmt.Errorf("filter and recording clocks disagree or regress at rotation %d", rotation)
		}
		if f.SensorID != src.SensorID || (f.Tracks != nil && (f.Tracks.FrameID != f.FrameID || f.Tracks.TimestampNanos != now)) {
			return fmt.Errorf("rotation and track metadata disagree at %d", now)
		}
		w.clock = append(w.clock, now)
		prev = now
		if rotation == opts.StartFrame {
			start = now
		}
		if now == end {
			cut = rotation
		}
		steps := make(map[string]l5tracks.FilterStep, len(ff.Steps))
		for _, s := range ff.Steps {
			if _, ok := steps[s.TrackID]; ok || s.TrackID == "" {
				return fmt.Errorf("duplicate or empty filter ID at %d", now)
			}
			steps[s.TrackID] = s
		}
		if f.Tracks != nil {
			for _, t := range f.Tracks.Tracks {
				if t.State == l9endpoints.TrackStateDeleted {
					continue
				}
				s, ok := steps[t.TrackID]
				if !ok || (t.SensorID != "" && t.SensorID != src.SensorID) {
					return fmt.Errorf("missing or mismatched filter step at %d", now)
				}
				delete(steps, t.TrackID)
				v := w.tracks[t.TrackID]
				if v == nil {
					v = &wholeTrack{first: rotation}
					w.tracks[t.TrackID] = v
				}
				if err := v.add(t, s, now, start, end, rotation); err != nil {
					return err
				}
			}
		}
		if len(steps) > 0 {
			return fmt.Errorf("unmatched filter steps at %d", now)
		}
		rotation++
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("whole tracks: %w", err)
	}
	if _, err := nextRotation(rep); err != io.EOF || hdr.ScottPoseFixture || src.RotationFrames != uint64(rotation) || hdr.SensorID == "" || hdr.SensorID != src.SensorID || hdr.EstimatorID+"/online" != TrailEstimatorOnline {
		return nil, fmt.Errorf("filter record does not cover this recording and estimator")
	}
	if cut <= opts.StartFrame {
		return nil, fmt.Errorf("end %d must name a withheld rotation after the start", end)
	}
	w.meta.EndExclusiveNS = strconv.FormatInt(end, 10)
	w.meta.Rotations = cut - opts.StartFrame
	for id, v := range w.tracks {
		switch {
		case v.last < opts.StartFrame || v.first >= cut: // outside the selected interval
		case v.first <= opts.StartFrame || v.last >= cut-1 || v.outside:
			w.meta.BoundaryIDs++
		case v.observations == 0:
			w.meta.UnconfirmedIDs++
		default:
			w.meta.CompleteIDs++
			w.meta.Observations += v.observations
			continue
		}
		delete(w.tracks, id)
	}
	if err := rep.Seek(0); err != nil {
		return nil, err
	}
	w.meta.FilterSHA256 = fmt.Sprintf("%x", h.Sum(nil))
	return w, nil
}

// Apply the full-rate observations after frame selection. Only IDs actually
// shown in this part have a local key. No raw tracker ID enters the summary.
func (w *trackWindow) apply(a *timelineAccumulator, keys *trackKeyer, keepIDs bool) {
	a.peakTimes = make(map[string]string)
	clear(a.carTrackMax)
	clear(a.isCar)
	for source, v := range w.tracks {
		id := keys.seen[source]
		if keepIDs {
			id = source
		}
		c := a.cars[id]
		if c == nil {
			continue
		}
		// Apply thresholds and calculate quantiles before display rounding.
		c.maxMPS = float64(v.peak.speed)
		a.replayTracks[id] = replayTrackSpeed{peakMPS: round2(v.peak.speed), vehicle: v.vehicle, source: v.peak.source}
		if v.vehicle {
			a.peakTimes[id] = strconv.FormatInt(v.peak.frameNS, 10)
		}
		if v.car {
			a.isCar[id] = true
			a.carTrackMax[id] = c.maxMPS
		}
	}
}
