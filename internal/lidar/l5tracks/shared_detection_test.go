package l5tracks

import (
	"math"
	"reflect"
	"testing"
	"time"

	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
)

var testSharedDetectionConfig = config.L5SharedDetectionShadow{
	MaxPriorAgeSeconds: .8, FootprintMarginMetres: .25, MinSpanGrowthMetres: .6,
	MinExclusiveReturns: 4, MinExclusiveFraction: .08,
}

func sharedTestCluster(id int64, y float64) WorldCluster {
	c := WorldCluster{ClusterID: id, CentroidX: 10, CentroidY: float32(y), BoundingBoxLength: 3, BoundingBoxWidth: 1, BoundingBoxHeight: 1.4}
	for _, x := range []float64{8.6, 9.3, 10, 10.7, 11.4} {
		for _, offset := range []float64{-.4, 0, .4} {
			c.Members = append(c.Members, l4perception.WorldPoint{X: x, Y: y + offset})
		}
	}
	c.PointsCount = len(c.Members)
	return c
}

func joinedSharedTestCluster() WorldCluster {
	c := sharedTestCluster(3, 10)
	c.Members = append(c.Members, sharedTestCluster(2, 13).Members...)
	c.CentroidY = 10.5
	c.BoundingBoxWidth = 3.8
	c.PointsCount = len(c.Members)
	return c
}

type sharedFrameObserver struct{ frames []FilterFrame }

func (r *sharedFrameObserver) ObserveFilterFrame(frame FilterFrame) {
	r.frames = append(r.frames, frame)
}

func TestSharedDetectionShadowPreservesBaseline(t *testing.T) {
	start := time.Unix(1_785_000_000, 0)
	inputs := [][]WorldCluster{
		{sharedTestCluster(1, 10), sharedTestCluster(2, 13)},
		{sharedTestCluster(1, 10), sharedTestCluster(2, 13)},
		{sharedTestCluster(1, 10), sharedTestCluster(2, 13)},
		{joinedSharedTestCluster()}, {joinedSharedTestCluster()},
		{sharedTestCluster(1, 10), sharedTestCluster(2, 13)},
	}
	run := func(shadow bool) []FilterFrame {
		cfg := DefaultTrackerConfig()
		cfg.HitsToConfirm = 2
		if shadow {
			cfg.SharedDetectionShadow = testSharedDetectionConfig
		}
		tracker := NewTracker(cfg)
		log := &sharedFrameObserver{}
		tracker.SetFilterStepObserver(log)
		for i, clusters := range inputs {
			tracker.Update(clusters, start.Add(time.Duration(i)*100*time.Millisecond))
		}
		tracker.Reset()
		if len(tracker.filterSteps.sharedPriors) != 0 {
			t.Fatal("reset left old footprint priors")
		}
		return log.frames
	}
	baseline, shadow := run(false), run(true)
	if len(baseline) != len(shadow) {
		t.Fatalf("filter frame counts differ: %d vs %d", len(baseline), len(shadow))
	}
	for i, frame := range shadow {
		before := baseline[i]
		if i == 3 || i == 4 {
			if len(frame.SharedDetections) != 1 {
				t.Fatalf("frame %d: want one shared detection, got %+v", i, frame.SharedDetections)
			}
			flag := frame.SharedDetections[0]
			if flag.AssignedTrackID != frame.Steps[0].TrackID || flag.PeerTrackID != frame.Steps[1].TrackID || flag.PeerClusterID != nil || flag.PriorWidthMetres > 1.5 {
				t.Fatalf("frame %d: wrong association or absorbed prior: %+v", i, flag)
			}
		} else if len(frame.SharedDetections) > 0 {
			t.Fatalf("frame %d: separate detections produced flags: %+v", i, frame.SharedDetections)
		}
		frame.SharedDetections = nil
		for j := range frame.Steps {
			frame.Steps[j].TrackID = "" // Runtime UUIDs differ between runs.
			before.Steps[j].TrackID = ""
		}
		for j := range frame.Ended {
			frame.Ended[j].TrackID = ""
			before.Ended[j].TrackID = ""
		}
		if !reflect.DeepEqual(frame, before) {
			t.Fatalf("frame %d: shadow changed a baseline filter step", i)
		}
	}
}

func TestSharedDetectionRequiresFreshDistinctFootprints(t *testing.T) {
	tracker := NewTracker(TrackerConfig{SharedDetectionShadow: testSharedDetectionConfig})
	joined := joinedSharedTestCluster()
	clusters := []WorldCluster{joined, sharedTestCluster(4, 13), sharedTestCluster(5, 30)}
	assignments := []string{"owner", "peer", "far"}
	if got := tracker.observeSharedDetections(clusters, assignments, 0); got != nil {
		t.Fatalf("diagnostics were enabled without an observer: %+v", got)
	}
	tracker.refreshSharedDetectionPriors(nil, nil, 0)
	tracker.SetFilterStepObserver(&sharedFrameObserver{})
	tracker.filterSteps.sharedPriors = make(map[string]sharedDetectionPrior)
	for i, id := range assignments {
		y := []float64{10, 13, 30}[i]
		d := drawnRect{id: id, x: 10, y: y, length: 3, wd: 1}
		tracker.Tracks[id] = &TrackedObject{TrackID: id, CreationSequence: int64(i + 1), TrackMeasurement: TrackMeasurement{TrackState: TrackConfirmed}}
		tracker.filterSteps.sharedPriors[id] = sharedDetectionPrior{box: d}
	}
	got := tracker.observeSharedDetections(clusters, assignments, int64(500*time.Millisecond))
	if len(got) != 1 || got[0].PeerClusterID == nil || *got[0].PeerClusterID != 4 || got[0].AssignedOnlyReturns != 15 || got[0].PeerOnlyReturns != 15 {
		t.Fatalf("wanted a shared flag with a peer alternative, got %+v", got)
	}
	for _, tc := range []struct {
		name    string
		cluster WorldCluster
		when    int64
		peer    TrackState
	}{
		{"stale", joined, int64(time.Second), TrackConfirmed},
		{"reverse clock", joined, -1, TrackConfirmed},
		{"tentative", joined, 1, TrackTentative},
		{"no full membership", WorldCluster{}, 1, TrackConfirmed},
		{"normal span", sharedTestCluster(1, 10), 1, TrackConfirmed},
	} {
		t.Run(tc.name, func(t *testing.T) {
			tracker.Tracks["peer"].TrackState = tc.peer
			if got := tracker.observeSharedDetections([]WorldCluster{tc.cluster}, []string{"owner"}, tc.when); len(got) != 0 {
				t.Fatalf("unexpected flags %+v", got)
			}
		})
	}
	tracker.refreshSharedDetectionPriors(nil, nil, int64(time.Second))
	if len(tracker.filterSteps.sharedPriors) != 0 {
		t.Fatal("expired priors were retained")
	}
}

func TestSharedDetectionDoesNotCountUnownedOrOverlappingReturns(t *testing.T) {
	owner := sharedDetectionPrior{box: drawnRect{id: "a", x: 10, y: 10, length: 3, wd: 1}}.at(0)
	for _, y := range []float64{10, 12} {
		peer := sharedDetectionPrior{box: drawnRect{id: "b", x: 10, y: y, length: 3, wd: 1}}.at(0)
		if got := sharedDetectionFlags(newJoinedClusterWithNoise(), owner, []string{"b"}, map[string]sharedFootprint{"b": peer}, nil, testSharedDetectionConfig); len(got) != 0 {
			t.Fatalf("a wide cluster with no distinct peer support yielded %+v", got)
		}
	}
}

func newJoinedClusterWithNoise() *WorldCluster {
	c := sharedTestCluster(1, 10)
	c.Members = append(c.Members, l4perception.WorldPoint{X: 10, Y: 13})
	return &c
}

func TestSharedDetectionPriorUsesCaptureTimeAndRejectsInvalidShapes(t *testing.T) {
	p := sharedDetectionPrior{box: drawnRect{x: 10, y: 10}, vx: 2, vy: -1, nanos: 1234}
	predicted := p.at(1234 + int64(500*time.Millisecond))
	if predicted.x != 11 || predicted.y != 9.5 {
		t.Fatalf("wrong capture-time prediction: %+v", predicted)
	}
	tracker := NewTracker(TrackerConfig{SharedDetectionShadow: testSharedDetectionConfig})
	tracker.SetFilterStepObserver(&sharedFrameObserver{})
	track := &TrackedObject{TrackID: "a", TrackMeasurement: TrackMeasurement{TrackState: TrackConfirmed}, LastResidual: FilterResidual{Valid: true}}
	tracker.Tracks["a"] = track
	matched := map[string]bool{"a": true}
	tracker.refreshSharedDetectionPriors(matched, nil, 1) // no box
	track.BoxLength, track.BoxWidth = 1, 1
	track.BoxX = float32(math.NaN())
	tracker.refreshSharedDetectionPriors(matched, nil, 2)
	track.BoxX = 10
	track.LastResidual.Valid = false
	tracker.refreshSharedDetectionPriors(matched, nil, 3)
	track.LastResidual.Valid = true
	track.LastResidual.Disposition = ResidualNotApplied
	tracker.refreshSharedDetectionPriors(matched, nil, 4)
	if len(tracker.filterSteps.sharedPriors) != 0 {
		t.Fatal("unsupported geometry seeded a prior")
	}
}
