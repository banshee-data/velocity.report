package scene

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

func TestModeOfGroupsClassifierLabels(t *testing.T) {
	for label, want := range map[string]string{
		"car":           "vehicle",
		"bus":           "vehicle",
		"truck":         "vehicle",
		"pedestrian":    "person",
		"cyclist":       "cycle",
		"motorcyclist":  "cycle",
		"bird":          "other",
		"dynamic":       "other",
		"noise":         "other",
		"":              "other",
		"something-new": "other",
	} {
		if got := modeOf(label); got != want {
			t.Errorf("modeOf(%q) = %q, want %q", label, got, want)
		}
	}
}

// Counts are means, not totals, so a bucket's height means the same thing
// whatever the stride or the number of frames that landed in it.
func TestTimelineCountsAreMeanConcurrent(t *testing.T) {
	acc := newTimelineAccumulator(5)
	for i := 0; i < 10; i++ {
		acc.observe(Frame{
			TimeUs: int64(i) * 100_000,
			Tracks: []TrackJSON{{Class: "car", Speed: 5}, {Class: "car", Speed: 9}},
		})
	}
	s := acc.summary()
	if len(s.Buckets) != 1 {
		t.Fatalf("got %d buckets, want 1", len(s.Buckets))
	}
	if got := s.Buckets[0].Vehicle; got != 2 {
		t.Errorf("vehicle = %v, want 2 (mean concurrent, not 20 total)", got)
	}
	if got := s.Buckets[0].MaxSpeed; got != 9 {
		t.Errorf("max speed = %v, want 9", got)
	}
	if s.Buckets[0].Frames != 10 {
		t.Errorf("frames = %d, want 10", s.Buckets[0].Frames)
	}
}

func TestTimelineSplitsModes(t *testing.T) {
	acc := newTimelineAccumulator(5)
	acc.observe(Frame{TimeUs: 0, Tracks: []TrackJSON{
		{Class: "car"}, {Class: "bus"},
		{Class: "pedestrian"}, {Class: "pedestrian"}, {Class: "pedestrian"},
		{Class: "cyclist"},
		{Class: "bird"}, {Class: ""},
	}})
	b := acc.summary().Buckets[0]
	if b.Vehicle != 2 || b.Person != 3 || b.Cycle != 1 || b.Other != 2 {
		t.Errorf("veh/ped/cyc/oth = %v/%v/%v/%v, want 2/3/1/2",
			b.Vehicle, b.Person, b.Cycle, b.Other)
	}
}

// A quiet stretch must still occupy its slot, or the strip would compress time
// and stop lining up with the scrubber.
func TestTimelineKeepsEmptyBuckets(t *testing.T) {
	acc := newTimelineAccumulator(5)
	acc.observe(Frame{TimeUs: 0, Tracks: []TrackJSON{{Class: "car"}}})
	acc.observe(Frame{TimeUs: 20_000_000, Tracks: []TrackJSON{{Class: "car"}}})

	s := acc.summary()
	if len(s.Buckets) != 5 {
		t.Fatalf("got %d buckets, want 5 covering 0-20 s at 5 s each", len(s.Buckets))
	}
	for i, b := range s.Buckets {
		if want := float64(i) * 5; b.StartSec != want {
			t.Errorf("bucket %d starts at %v, want %v", i, b.StartSec, want)
		}
	}
	if s.Buckets[1].Frames != 0 || s.Buckets[1].Vehicle != 0 {
		t.Errorf("the quiet bucket should be empty, got %+v", s.Buckets[1])
	}
}

func TestTimelineReportsPeaks(t *testing.T) {
	acc := newTimelineAccumulator(5)
	acc.observe(Frame{TimeUs: 0, Tracks: []TrackJSON{{Class: "car", Speed: 4}}})
	acc.observe(Frame{TimeUs: 10_000_000, Tracks: []TrackJSON{
		{Class: "car", Speed: 17.8}, {Class: "pedestrian"}, {Class: "cyclist"},
	}})
	s := acc.summary()
	if s.MaxSpeed != 17.8 {
		t.Errorf("max_speed = %v, want 17.8", s.MaxSpeed)
	}
	if s.MaxTotal != 3 {
		t.Errorf("max_total = %v, want 3", s.MaxTotal)
	}
}

func TestTimelineVehicleSpeedsUseEachCarTrackOnce(t *testing.T) {
	acc := newTimelineAccumulator(5)
	for i := 0; i < 55; i++ {
		id := string(rune('a' + i))
		speedMPS := float64(i+1) / mphPerMPS
		acc.observe(Frame{TimeUs: int64(i) * 100_000, Tracks: []TrackJSON{{
			ID: id, Class: "car", Speed: speedMPS / 2, MaxSpeed: speedMPS,
		}}})
		// Repeated frames and a later uncertain label must update the track,
		// not add another sample.
		acc.observe(Frame{TimeUs: int64(i)*100_000 + 50_000, Tracks: []TrackJSON{{
			ID: id, Class: "dynamic", Speed: speedMPS, MaxSpeed: speedMPS,
		}}})
	}

	stats := acc.summary().VehicleSpeed
	if stats == nil {
		t.Fatal("vehicle speed summary is nil")
	}
	if stats.TrackCount != 50 {
		t.Fatalf("track_count = %d, want 50", stats.TrackCount)
	}
	if stats.P50 == nil || *stats.P50 != 30 {
		t.Errorf("p50 = %v, want 30 mph", stats.P50)
	}
	if stats.P85 == nil || *stats.P85 != 48 {
		t.Errorf("p85 = %v, want 48 mph", stats.P85)
	}
	if stats.P98 == nil || *stats.P98 != 54 {
		t.Errorf("p98 = %v, want 54 mph", stats.P98)
	}
	if stats.Max != 55 {
		t.Errorf("max = %v, want 55 mph", stats.Max)
	}
	if got := stats.Histogram[1]; got.StartMPH != 10 || got.Count != 5 {
		t.Errorf("10-15 mph bucket = %+v, want 5 tracks", got)
	}
}

// A viewer highlights the tracks behind one histogram bucket from
// track_peaks, so the list must name exactly the counted tracks and
// reproduce every bucket count.
func TestTimelineTrackPeaksReproduceHistogram(t *testing.T) {
	acc := newTimelineAccumulator(5)
	// 9.999 mph rounds to 10.00 for display but belongs to the 5-10 bucket.
	mphs := []float64{4, 9.999, 10, 12.5, 24.99, 25, 31, 31}
	for i, mph := range mphs {
		id := fmt.Sprintf("t%02d", i)
		acc.observe(Frame{TimeUs: int64(i) * 100_000, Tracks: []TrackJSON{{
			ID: id, Class: "car", Speed: mph / mphPerMPS / 2, MaxSpeed: mph / mphPerMPS,
		}}})
	}
	acc.observe(Frame{Tracks: []TrackJSON{{ID: "walker", Class: "pedestrian", MaxSpeed: 3}}})

	stats := acc.summary().VehicleSpeed
	if len(stats.TrackPeaks) != stats.TrackCount {
		t.Fatalf("track_peaks has %d entries, want track_count %d", len(stats.TrackPeaks), stats.TrackCount)
	}
	counts := map[int]int{}
	for i, p := range stats.TrackPeaks {
		if p.ID == "t00" || p.ID == "walker" {
			t.Errorf("track %s is not counted in the histogram but is listed", p.ID)
		}
		if i > 0 && stats.TrackPeaks[i-1].ID >= p.ID {
			t.Errorf("track_peaks not sorted by id at %d", i)
		}
		counts[p.StartMPH]++
	}
	for _, b := range stats.Histogram {
		if counts[b.StartMPH] != b.Count {
			t.Errorf("bucket %d: track_peaks count %d, histogram %d", b.StartMPH, counts[b.StartMPH], b.Count)
		}
	}
	for _, p := range stats.TrackPeaks {
		if p.ID == "t01" && (p.StartMPH != 5 || p.MPH != 10) {
			t.Errorf("t01 = %+v, want 10 mph shown in the 5 mph bucket", p)
		}
	}
}

func TestTimelineVehicleSpeedPercentilesRemainAvailableForSmallScenes(t *testing.T) {
	acc := newTimelineAccumulator(5)
	acc.observe(Frame{Tracks: []TrackJSON{{ID: "a", Class: "car", MaxSpeed: 3}}})
	acc.observe(Frame{Tracks: []TrackJSON{{ID: "b", Class: "car", MaxSpeed: 4}}})
	stats := acc.summary().VehicleSpeed
	if stats.P50 == nil || stats.P85 == nil || stats.P98 == nil {
		t.Fatalf("two tracks should publish radar-compatible percentiles: %+v", stats)
	}
	if got := newTimelineAccumulator(5).summary().VehicleSpeed; got != nil {
		t.Fatalf("empty scene vehicle_speed = %+v, want nil", got)
	}
}

// The summary is written beside the frames it describes, so a viewer can fetch
// it without knowing how the chunks are laid out.
func TestExportWritesTimelineSummary(t *testing.T) {
	src := writeVRLOG(t, evenTimestamps(60))
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: src, OutDir: out, BucketSeconds: 2}); err != nil {
		t.Fatalf("Export: %v", err)
	}

	b, err := os.ReadFile(filepath.Join(out, "timeline.json"))
	if err != nil {
		t.Fatalf("timeline.json missing: %v", err)
	}
	var s TimelineSummary
	if err := json.Unmarshal(b, &s); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if s.BucketSeconds != 2 {
		t.Errorf("bucket_seconds = %v, want 2", s.BucketSeconds)
	}
	if len(s.Buckets) == 0 {
		t.Fatal("summary has no buckets")
	}
	if got := s.Buckets[0].Vehicle; got != 3 {
		t.Errorf("first bucket vehicle = %v, want 3 (the fixture writes three cars)", got)
	}
}

func TestReplayPeaksOnlyUseRetainedFrameSpeeds(t *testing.T) {
	a := newTimelineAccumulator(2)
	a.observe(Frame{Tracks: []TrackJSON{
		{ID: "late-car", Speed: 12, MaxSpeed: 40},
		{ID: "bus", Class: "bus", Speed: 1.5, MaxSpeed: 20},
		{ID: "bike", Class: "cyclist", Speed: 8},
	}})
	a.observe(Frame{TimeUs: 100000, Tracks: []TrackJSON{
		{ID: "late-car", Class: "car", Speed: 5, MaxSpeed: 40},
		{ID: "stopped", Class: "truck", Speed: 0},
	}})

	peaks := a.summary().ReplayVehiclePeaksMPS
	if len(peaks) != 3 || peaks["late-car"] != 12 || peaks["bus"] != 1.5 {
		t.Fatalf("replay peaks = %v, want car 12, bus 1.5 and stopped truck 0", peaks)
	}
	if speed, ok := peaks["stopped"]; !ok || speed != 0 {
		t.Errorf("stopped truck missing or moving: %v", peaks)
	}
}
