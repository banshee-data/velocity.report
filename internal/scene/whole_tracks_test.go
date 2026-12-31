package scene

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints/recorder"
)

const windowStart int64 = 1788302796580583330

func windowNS(i int) int64 { return windowStart + int64(i)*100000000 }

// The large tentative, coasted and post-cut speeds must not become peaks.
// The measured maximum is between displayed samples at stride two.
func windowRecording(t *testing.T, fault string) Options {
	t.Helper()
	path := filepath.Join(t.TempDir(), "recording")
	rec, err := recorder.NewRecorder(path, "sensor")
	if err != nil {
		t.Fatal(err)
	}
	header := recorder.FilterRecordHeader{EstimatorID: "cv_kf_v1", SensorID: "sensor"}
	header.ScottPoseFixture = fault == "fixture"
	if fault == "sensor" {
		header.SensorID = "other"
	}
	w, err := recorder.NewFilterRecordWriter(path, header)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 10; i++ {
		stamp := windowNS(i)
		tracks := &l9endpoints.TrackSet{FrameID: uint64(i), TimestampNanos: stamp}
		frame := l5tracks.FilterFrame{FrameUnixNanos: stamp}
		add := func(id string, speed float32) {
			tr := l9endpoints.Track{TrackID: id, SensorID: "sensor", X: float32(i), SpeedMps: speed, MaxSpeedMps: 99, State: l9endpoints.TrackStateConfirmed, ObjectClass: "car", FirstSeenNanos: stamp, LastSeenNanos: stamp}
			obs := l5tracks.FilterObservation{MeasurementUnixNanos: stamp}
			if id == "source-A" {
				tr.FirstSeenNanos = windowNS(1)
				switch i {
				case 1:
					tr.State = l9endpoints.TrackStateTentative
					tr.SpeedMps = 55
				case 4:
					tr.Misses = 1
					tr.SpeedMps = 80
					obs = l5tracks.FilterObservation{}
				}
				switch fault {
				case "before":
					tr.FirstSeenNanos = windowNS(-1)
				case "late":
					obs.MeasurementUnixNanos = windowNS(8)
				case "seen":
					tr.LastSeenNanos = windowNS(8)
				case "bumper":
					tr.BumperMotion = &l9endpoints.BumperMotion{Supported: i == 3 || i == 4, SpeedMps: float32(i)}
				}
			}
			s := l5tracks.FilterStep{TrackID: id, FrameUnixNanos: stamp, StateUnixNanos: stamp, Posterior: l5tracks.FilterMoments{X: tr.X}, Confirmed: tr.State == l9endpoints.TrackStateConfirmed, Observed: tr.Misses == 0, Observation: obs}
			if id == "source-idle" {
				tr.State = l9endpoints.TrackStateTentative
				s.Confirmed = false
			}
			if i == 2 {
				switch fault {
				case "support":
					s.Support = l5tracks.SupportCoasted
				case "mixed sensor":
					tr.SensorID = "other"
				case "frame":
					tracks.TimestampNanos++
				case "posterior":
					s.Posterior.X++
				case "time":
					s.Observation.MeasurementUnixNanos = 0
				case "bad speed":
					tr.SpeedMps = -1
				case "refused":
					s.UpdateRefused = true
				case "duplicate":
					frame.Steps = append(frame.Steps, s)
				}
			}
			tracks.Tracks = append(tracks.Tracks, tr)
			if fault != "missing" || i != 2 {
				frame.Steps = append(frame.Steps, s)
			}
		}
		if i == 0 {
			add("source-open", 41)
		}
		if i == 2 {
			add("source-idle", 31)
		}
		if i >= 1 && i <= 5 {
			add("source-A", map[int]float32{2: 0, 3: 9.123, 5: 9.121}[i])
		}
		if i == 6 {
			tracks.Tracks = append(tracks.Tracks, l9endpoints.Track{TrackID: "source-A", State: l9endpoints.TrackStateDeleted})
		}
		if i == 7 || i == 8 {
			add("source-end", 33)
		}
		if i >= 8 {
			add("source-after", 44)
		}
		if i == 9 && fault == "reappears" {
			add("source-A", 51)
		}
		if i == 3 {
			if err := rec.Record(&l9endpoints.FrameBundle{FrameType: l9endpoints.FrameTypeBackground, TimestampNanos: windowNS(12), SensorID: "sensor", Background: &l9endpoints.BackgroundSnapshot{X: []float32{1}, Y: []float32{2}, Z: []float32{3}}}); err != nil {
				t.Fatal(err)
			}
		}
		if err := rec.Record(&l9endpoints.FrameBundle{FrameID: uint64(i), TimestampNanos: stamp, SensorID: "sensor", FrameType: l9endpoints.FrameTypeForeground, Tracks: tracks}); err != nil {
			t.Fatal(err)
		}
		if i == 2 && fault == "clock" {
			frame.FrameUnixNanos++
		}
		if i == 2 && fault == "extra" {
			frame.Steps = append(frame.Steps, l5tracks.FilterStep{TrackID: "extra"})
		}
		if fault != "short" || i != 9 {
			w.ObserveFilterFrame(frame)
		}
	}
	if fault == "long" {
		w.ObserveFilterFrame(l5tracks.FilterFrame{FrameUnixNanos: windowNS(10)})
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	if err := rec.Close(); err != nil {
		t.Fatal(err)
	}
	return Options{VRLOGPath: path, OutDir: filepath.Join(t.TempDir(), "part"), Stride: 2, WholeTracksBeforeNS: windowNS(8)}
}

func TestWholeTracksUsesNativeMeasurements(t *testing.T) {
	for _, tc := range []struct {
		fault, source string
		peak          float64
		local         bool
	}{{"", "tracker", 9.12, false}, {"bumper", "bumper", 3, true}} {
		t.Run(tc.source, func(t *testing.T) {
			opts := windowRecording(t, tc.fault)
			opts.KeepTrackIDs = tc.local
			if _, err := Export(opts); err != nil {
				t.Fatal(err)
			}
			file := filepath.Join(opts.VRLOGPath, recorder.FilterRecordFile)
			b, err := os.ReadFile(file)
			if err != nil {
				t.Fatal(err)
			}
			hdr := readHeader(t, opts.OutDir)
			want := WholeTrackWindow{EndExclusiveNS: fmt.Sprint(windowNS(8)), Rotations: 8, BoundaryIDs: 2, UnconfirmedIDs: 1, CompleteIDs: 1, Observations: 3, FilterSHA256: fmt.Sprintf("%x", sha256.Sum256(b))}
			if hdr.WholeTracks == nil || *hdr.WholeTracks != want || hdr.FrameCount != 4 || hdr.SourceVRLOGSHA256 == "" {
				t.Fatalf("header %+v window %+v", hdr, hdr.WholeTracks)
			}
			frames := readFrames(t, opts.OutDir)
			if len(frames) != 4 || len(frames[0].Tracks) != 0 || len(frames[3].Tracks) != 0 || len(frames[1].Tracks) != 1 || len(frames[2].Tracks) != 1 {
				t.Fatalf("frames %+v", frames)
			}
			a, c := frames[1].Tracks[0], frames[2].Tracks[0]
			id := "0"
			if tc.local {
				id = "source-A"
			}
			if a.ID != id || a.Speed != 0 || a.Support != "observed" || a.MaxSpeed != 0 || c.ID != id || !c.Coasted || c.Support != "coasted" || c.SpeedSource != "coasted" {
				t.Fatalf("rows %+v %+v", a, c)
			}
			data, err := os.ReadFile(filepath.Join(opts.OutDir, "timeline.json"))
			if err != nil {
				t.Fatal(err)
			}
			var tl TimelineSummary
			if err := json.Unmarshal(data, &tl); err != nil {
				t.Fatal(err)
			}
			if len(tl.ReplayVehiclePeaksMPS) != 1 || tl.ReplayVehiclePeaksMPS[id] != tc.peak || tl.ReplayVehiclePeakSources[id] != tc.source || tl.ReplayVehiclePeakFrameNS[id] != fmt.Sprint(windowNS(3)) || tl.VehicleSpeed == nil || len(tl.VehicleSpeed.TrackPeaks) != 1 || tl.MaxSpeed != 0 {
				t.Fatalf("timeline %s", data)
			}
			if !tc.local && strings.Contains(string(data), "source-") {
				t.Fatal("raw ID in output")
			}
		})
	}
}

func TestWholeTracksRejectsUnpairedEvidence(t *testing.T) {
	for _, fault := range []string{"sensor", "frame", "support", "mixed sensor", "fixture", "posterior", "time", "bad speed", "refused", "duplicate", "missing", "clock", "extra", "short", "long"} {
		t.Run(fault, func(t *testing.T) {
			opts := windowRecording(t, fault)
			if _, err := Export(opts); err == nil {
				t.Fatal("accepted bad evidence")
			}
			if _, err := os.Stat(opts.OutDir); !os.IsNotExist(err) {
				t.Fatalf("opened output: %v", err)
			}
		})
	}
}

func TestWholeTracksBoundaries(t *testing.T) {
	for _, fault := range []string{"before", "late", "seen", "reappears"} {
		t.Run(fault, func(t *testing.T) {
			opts := windowRecording(t, fault)
			r, err := Export(opts)
			if err != nil {
				t.Fatal(err)
			}
			if r.Header.WholeTracks.BoundaryIDs != 3 || r.Header.WholeTracks.CompleteIDs != 0 {
				t.Fatal(r.Header.WholeTracks)
			}
			for _, f := range readFrames(t, opts.OutDir) {
				if len(f.Tracks) > 0 {
					t.Fatal(f)
				}
			}
		})
	}
	opts := windowRecording(t, "")
	opts.StartFrame = 1
	if r, err := Export(opts); err != nil || r.Header.WholeTracks.CompleteIDs != 0 || r.Header.StartNs != fmt.Sprint(windowNS(1)) {
		t.Fatalf("result %v err %v", r, err)
	}
	opts.WholeTracksBeforeNS++
	if _, err := Export(opts); err == nil {
		t.Fatal("end between rotations")
	}
	opts.FrameCount = 3
	if _, err := Export(opts); err == nil {
		t.Fatal("mixed cut options")
	}
	if _, err := ExportBackground(opts); err == nil {
		t.Fatal("background received a tracks-only cut")
	}
	opts = Options{VRLOGPath: writeVRLOG(t, evenTimestamps(4)), OutDir: t.TempDir(), WholeTracksBeforeNS: 1}
	if _, err := Export(opts); err == nil || !strings.Contains(err.Error(), "filter record") {
		t.Fatal(err)
	}
}

func TestWholeTrackBumperFallback(t *testing.T) {
	v := &wholeTrack{}
	tr := l9endpoints.Track{SpeedMps: 5, FirstSeenNanos: 1, LastSeenNanos: 1, State: l9endpoints.TrackStateConfirmed, BumperMotion: &l9endpoints.BumperMotion{}}
	s := l5tracks.FilterStep{FrameUnixNanos: 1, Confirmed: true, Observed: true, Observation: l5tracks.FilterObservation{MeasurementUnixNanos: 1}}
	s.Support = l5tracks.SupportObserved
	if err := v.add(tr, s, 1, 1, 3, 0); err != nil || v.peak.source != "tracker_fallback" {
		t.Fatal(err, v.peak)
	}
	tr.SpeedMps = float32(math.Inf(1))
	if err := v.add(tr, s, 1, 1, 3, 0); err == nil {
		t.Fatal("accepted nonfinite fallback")
	}
	w := trackWindow{tracks: map[string]*wholeTrack{"not drawn": v}}
	w.apply(newTimelineAccumulator(1), newTrackKeyer(), false)
	// A peak just below 5 mph rounds to 2.24 m/s. It must not enter the distribution.
	v.car = true
	v.vehicle = true
	v.peak.speed = 2.2351
	a := newTimelineAccumulator(1)
	a.observeAt(Frame{Tracks: []TrackJSON{{ID: "not drawn", Class: "car", Speed: 2.24}}}, 1)
	w.apply(a, newTrackKeyer(), true)
	if a.vehicleSpeedSummary() != nil {
		t.Fatal("display rounding admitted a sub-threshold car")
	}
}
