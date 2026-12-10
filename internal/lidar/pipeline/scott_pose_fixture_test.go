package pipeline

import (
	"math"
	"reflect"
	"testing"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l6objects"
)

type poseFrameLog []l5tracks.FilterFrame

func (r *poseFrameLog) ObserveFilterFrame(f l5tracks.FilterFrame) { *r = append(*r, f) }

func TestScottTwoStageFixture(t *testing.T) {
	anchor := time.Unix(0, scottAnchorNS)
	bg := makeTestBgManager(t, t.Name())
	tk := l5tracks.NewTracker(l5tracks.DefaultTrackerConfig())
	var records poseFrameLog
	tk.SetFilterStepObserver(&records)
	cb := (&TrackingPipelineConfig{ScottPoseFixture: true, BackgroundManager: bg, Tracker: tk}).NewFrameCallback()
	cb(makeStableFrame("quiet", anchor.Add(-2*time.Second), 20))
	old := append(bg.Grid.Cells[:0:0], bg.Grid.Cells...)
	for i := -15; i < 100; i++ {
		cb(makeForegroundFrame("bump", anchor.Add(time.Duration(i)*100*time.Millisecond), 19, 5))
		f := records[len(records)-1]
		if f.PoseReason != "pose_suspect:bump" || len(f.Steps) != 0 || !reflect.DeepEqual(bg.Grid.Cells, old) {
			t.Fatalf("offset %d admitted a return, changed L3 or lost event reason", i)
		}
	}
	cb(makeStableFrame("rebuild", anchor.Add(10*time.Second), 18))
	if reflect.DeepEqual(bg.Grid.Cells, old) {
		t.Fatal("stable pose did not rebuild")
	}
	// An object in an immature cell cannot birth a track. Once static
	// returns lock the cell, its next real observation founds a new track.
	cb(makeForegroundFrame("immature", anchor.Add(10100*time.Millisecond), 18, 5))
	if len(tk.GetActiveTracks()) != 0 || records[len(records)-1].PoseReason != "pose_unavailable:unlocked_cells" {
		t.Fatal("unlocked returns became trusted")
	}
	for i := 0; i < 20; i++ {
		cb(makeStableFrame("locking", anchor.Add(time.Duration(102+i)*100*time.Millisecond), 18))
	}
	cb(makeForegroundFrame("resumed", anchor.Add(13*time.Second), 18, 5))
	active := tk.GetActiveTracks()
	if len(active) != 1 || active[0].ObservationCount != 1 || active[0].Speed() != 0 || active[0].MaxSpeedMps != 0 || active[0].TrackLengthMeters != 0 {
		t.Fatal("first supported return failed to found a clean track")
	}
	before := append(bg.Grid.Cells[:0:0], bg.Grid.Cells...)
	cb(makeForegroundFrame("pickup", anchor.Add(32*time.Second), 6, 2))
	if records[len(records)-1].PoseReason != "pose_unavailable:pickup" || !reflect.DeepEqual(bg.Grid.Cells, before) {
		t.Fatal("pickup updated stable epoch")
	}
}

// One 0.09 m displacement in 10 ms implies 9 m/s, between true 1 m/s
// observations. Compare the first later observed row, including lifetime fields,
// against a separate tracker given an explicit missing rotation.
func TestPoseHoldResumedLifetimePeakAndClassEvidence(t *testing.T) {
	anchor := time.Unix(0, scottAnchorNS)
	start := anchor.Add(-3910 * time.Millisecond)
	cfg := l5tracks.DefaultTrackerConfig()
	experiment, reference, unguarded := l5tracks.NewTracker(cfg), l5tracks.NewTracker(cfg), l5tracks.NewTracker(cfg)
	makeCallback := func(tk *l5tracks.Tracker, fixture bool) (func(*l2frames.LiDARFrame), *TrackingPipelineConfig) {
		bg := makeTestBgManager(t, t.Name())
		cfg := &TrackingPipelineConfig{ScottPoseFixture: fixture, Tracker: tk, BackgroundManager: bg, MinClusterDiameter: 0.05}
		cb := cfg.NewFrameCallback()
		for i := 0; i < 5; i++ {
			cb(makeStableFrame("seed", start.Add(time.Duration(i-5)*100*time.Millisecond), 20))
		}
		for i := 0; i < 25; i++ {
			cb(makeForegroundFrame("moving", start.Add(time.Duration(i)*100*time.Millisecond), 20, 10+float64(i)/10))
		}
		if len(tk.GetConfirmedTracks()) != 1 {
			t.Fatalf("failed to seed moving target: %d", len(tk.GetConfirmedTracks()))
		}
		return cb, cfg
	}
	guarded, guardConfig := makeCallback(experiment, true)
	normal, _ := makeCallback(unguarded, false)
	clean, _ := makeCallback(reference, false)
	badAt := anchor.Add(-1500 * time.Millisecond)
	var log poseFrameLog
	experiment.SetFilterStepObserver(&log)
	frame := makeForegroundFrame("bad", badAt, 20, 12.49)
	guarded(frame)
	normal(frame)
	if tr := unguarded.GetConfirmedTracks()[0]; tr.LastObservedUnixNanos != badAt.UnixNano() {
		t.Fatalf("positive control did not apply the unsupported displacement")
	}
	reference.UpdateGap(badAt)
	f := log[len(log)-1]
	if f.PoseReason == "" || len(f.Steps) != 1 || f.Steps[0].Observed {
		t.Fatalf("held rotation: %+v", f)
	}
	// Exercise L5 reacquisition after a single held measurement, using an
	// independently supported rotation. The real two-stage fixture holds longer.
	resumed := makeForegroundFrame("resumed", badAt.Add(10*time.Millisecond), 20, 12.42)
	clean(resumed)
	normal(resumed)
	// End this one-sample hold using the same grid and tracker.
	resumedConfig := *guardConfig
	resumedConfig.ScottPoseFixture = false
	resumedConfig.NewFrameCallback()(resumed)
	got, want := experiment.GetConfirmedTracks()[0], reference.GetConfirmedTracks()[0]
	if peak := unguarded.GetConfirmedTracks()[0].MaxSpeedMps; peak <= got.MaxSpeedMps {
		t.Fatalf("control peak %.3f failed to exceed clean peak %.3f", peak, got.MaxSpeedMps)
	}
	if got.LastObservedUnixNanos != badAt.Add(10*time.Millisecond).UnixNano() || math.Abs(float64(got.Speed()-1)) > 0.15 ||
		got.MaxSpeedMps != want.MaxSpeedMps || got.Speed() != want.Speed() || got.TrackLengthMeters != want.TrackLengthMeters ||
		!reflect.DeepEqual(l6objects.ExtractTrackFeatures(got), l6objects.ExtractTrackFeatures(want)) {
		t.Fatalf("resumed speed %.3f/%.3f peak %.3f/%.3f or class evidence diverged", got.Speed(), want.Speed(), got.MaxSpeedMps, want.MaxSpeedMps)
	}
}

func TestScottRotationCrossingOnset(t *testing.T) {
	var fixture scottPoseReplay
	anchor := time.Unix(0, scottAnchorNS)
	frame := l2frames.LiDARFrame{StartTimestamp: anchor.Add(-1550 * time.Millisecond), EndTimestamp: anchor.Add(-1450 * time.Millisecond)}
	if got := fixture.beforeFrame(&frame, &TrackingPipelineConfig{}); got != "pose_suspect:bump" {
		t.Fatal(got)
	}
}

// A passing object and its short occlusion in the quiet epoch must follow the
// normal tracker, including the unsupported coast and supported reacquisition.
func TestStationaryPosePreservesOccludedRoadUser(t *testing.T) {
	var reference []l6objects.TrackFeatures
	for _, fixture := range []bool{false, true} {
		tk := l5tracks.NewTracker(l5tracks.DefaultTrackerConfig())
		bg := makeTestBgManager(t, t.Name())
		cb := (&TrackingPipelineConfig{Tracker: tk, BackgroundManager: bg, MinClusterDiameter: 0.05, ScottPoseFixture: fixture}).NewFrameCallback()
		start := time.Unix(0, scottAnchorNS).Add(-time.Minute)
		var id string
		var samples []l6objects.TrackFeatures
		for i := 0; i < 35; i++ {
			at := start.Add(time.Duration(i) * 100 * time.Millisecond)
			frame := makeStableFrame("quiet", at, 20)
			visible := i >= 5 && (i < 23 || i >= 26)
			if visible {
				frame = makeForegroundFrame("vehicle", at, 20, 5+float64(i)/10)
			}
			cb(frame)
			if i >= 20 {
				tracks := tk.GetConfirmedTracks()
				if len(tracks) != 1 {
					t.Fatalf("frame %d has %d confirmed tracks", i, len(tracks))
				}
				tr := tracks[0]
				if id == "" {
					id = tr.TrackID
				}
				if tr.TrackID != id || (tr.LastObservedUnixNanos == at.UnixNano()) != visible {
					t.Fatalf("identity or observed support changed at %d", i)
				}
				samples = append(samples, l6objects.ExtractTrackFeatures(tr))
			}
		}
		if fixture && !reflect.DeepEqual(reference, samples) {
			t.Fatal("fixture changed quiet-epoch track features")
		}
		reference = samples
	}
}

func TestScottWindowStartingDuringBumpCannotQualifyRebuild(t *testing.T) {
	anchor := time.Unix(0, scottAnchorNS)
	cfg := TrackingPipelineConfig{BackgroundManager: makeTestBgManager(t, t.Name())}
	var fixture scottPoseReplay
	fixture.beforeFrame(makeStableFrame("late-start", anchor.Add(2*time.Second), 20), &cfg)
	if reason := fixture.beforeFrame(makeStableFrame("stable", anchor.Add(11*time.Second), 20), &cfg); reason != "pose_unavailable:missing_history" || fixture.rebuilt {
		t.Fatalf("late window committed a rebuild: %+v, %q", fixture, reason)
	}
}
