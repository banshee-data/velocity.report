package l5tracks

import (
	"math"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
)

func bumperFixture(x, y float32, points int) (*TrackedObject, *WorldCluster) {
	track := &TrackedObject{
		TrackState: TrackConfirmed,
		BoxX:       x, BoxY: y, BoxLength: 4, BoxWidth: 2, BoxHeight: 1.5,
	}
	p := make([]l4perception.WorldPoint, points)
	end := math.Copysign(2, -float64(x))
	for i := range p {
		p[i] = l4perception.WorldPoint{X: float64(x) + end, Y: float64(y) - .6 + .1*float64(i%13), Z: .5}
	}
	return track, &WorldCluster{Members: p}
}

func stepBumperFixture(tracker *Tracker, track *TrackedObject, x, y float32, ns int64) BumperMotion {
	fresh, cluster := bumperFixture(x, y, 26)
	track.BoxX, track.BoxY = fresh.BoxX, fresh.BoxY
	tracker.updateBumperMotion(track, cluster, ns)
	motion, _ := track.BumperMotionEstimate()
	return motion
}

func TestBumperMotionStopAndDeparture(t *testing.T) {
	tracker := NewTracker(TrackerConfig{BumperMotion: true})
	track, _ := bumperFixture(20, 3, 26)
	track.X, track.Y = 18.2, 3.2
	var motion BumperMotion
	for i := int64(1); i <= 12; i++ {
		motion = stepBumperFixture(tracker, track, 20+float32(i%3)*.005, 3, i*100_000_000)
	}
	if !motion.Supported || !motion.Stopped || motion.SpeedMps != 0 || math.Abs(float64(motion.X-20)) > .02 {
		t.Fatalf("unsteady stop: %+v", motion)
	}
	if track.X != 18.2 || track.Y != 3.2 {
		t.Fatal("bumper estimate moved the association state")
	}
	track.VX = 1
	motion = stepBumperFixture(tracker, track, 20.12, 3, 1_300_000_000)
	if !motion.Supported || motion.Stopped || motion.SpeedMps <= 0 || motion.RangeRateMps <= 0 {
		t.Fatalf("departure was lost: %+v", motion)
	}
	tracker.updateBumperMotion(track, nil, 1_400_000_000)
	track.Misses = 1
	if estimate, active := track.BumperMotionEstimate(); !active || estimate.Supported {
		t.Fatal("coasting retained measured bumper speed")
	}
	track.Misses = 0
	if estimate := stepBumperFixture(tracker, track, 20.3, 3, 1_500_000_000); estimate.Supported {
		t.Fatal("published a speed across a coast")
	}
}

func TestBumperMotionHandOffAndCreep(t *testing.T) {
	tracker := NewTracker(TrackerConfig{BumperMotion: true})
	track, _ := bumperFixture(-12, 3, 26)
	track.VX = 8
	var approaching, departing, unsupported bool
	for i := int64(1); i <= 31; i++ {
		x := -12 + .8*float32(i)
		motion := stepBumperFixture(tracker, track, x, 3, i*100_000_000)
		if !motion.Supported {
			if math.Abs(float64(x)) < .8 {
				unsupported = true
			}
			continue
		}
		if math.Abs(float64(motion.SpeedMps-8)) > .01 || math.Abs(float64(motion.X-x)) > .01 {
			t.Fatalf("handoff spike or centre jump at x %v: %+v", x, motion)
		}
		approaching = approaching || motion.RangeRateMps < 0
		departing = departing || motion.RangeRateMps > 0
	}
	if !approaching || !departing || !unsupported {
		t.Fatalf("approach=%t departure=%t side-on gap=%t", approaching, departing, unsupported)
	}
	track, _ = bumperFixture(20, 3, 26)
	track.VX = .1
	for i := int64(1); i <= 14; i++ {
		stepBumperFixture(tracker, track, 20+.01*float32(i), 3, i*100_000_000)
	}
	motion, _ := track.BumperMotionEstimate()
	if !motion.Supported || motion.Stopped || math.Abs(float64(motion.SpeedMps-.1)) > .001 {
		t.Fatalf("creep was hidden: %+v", motion)
	}
}

func TestBumperMotionRejectsUnreliableEvidence(t *testing.T) {
	tracker := NewTracker(TrackerConfig{})
	track, cluster := bumperFixture(20, 3, 26)
	tracker.updateBumperMotion(track, cluster, 100_000_000)
	if _, active := track.BumperMotionEstimate(); active {
		t.Fatal("bumper estimate was enabled by default")
	}

	tracker.Config.BumperMotion = true
	track.BoxWidth = 1
	tracker.updateBumperMotion(track, cluster, 100_000_000)
	track, cluster = bumperFixture(20, 3, 5)
	tracker.updateBumperMotion(track, cluster, 200_000_000)
	for i := int64(3); i <= 12; i++ {
		stepBumperFixture(tracker, track, 20, 3, i*100_000_000)
	}
	if motion := stepBumperFixture(tracker, track, 20.7, 3, 1_300_000_000); motion.Supported {
		t.Fatal("published a jump in the fitted end")
	}
	if motion := stepBumperFixture(tracker, track, 20, 3, 1_250_000_000); motion.Supported {
		t.Fatal("a backward timestamp did not reset the window")
	}
	for i := int64(20); i <= 29; i++ {
		stepBumperFixture(tracker, track, 20, 3, i*100_000_000)
	}
	if motion := stepBumperFixture(tracker, track, 20, 3, 3_100_000_000); motion.Supported {
		t.Fatal("published a speed across missing frames")
	}
	track.TrackState = TrackDeleted
	if motion, _ := track.BumperMotionEstimate(); motion.Supported {
		t.Fatal("published a speed for a deleted track")
	}
	fresh, points := bumperFixture(20, 3, 13)
	for i := range points.Members {
		points.Members[i].Y = 3
	}
	if _, ok := bumperPlane(points.Members, fresh.PublishedBox(), 1, 0, 3, -1); ok {
		t.Fatal("accepted a narrow patch as a bumper")
	}

	track, _ = bumperFixture(20, 3, 26)
	track.VX = 9
	for i := int64(1); i <= 12; i++ {
		stepBumperFixture(tracker, track, 20, 3, i*100_000_000)
	}
	if motion, _ := track.BumperMotionEstimate(); motion.Supported {
		t.Fatal("accepted a bumper pose inconsistent with the associated motion")
	}
	var centred bumperMotionState
	for i := int64(1); i <= 5; i++ {
		centred.fit(bumperSample{ns: i * 100_000_000})
	}
	if math.IsNaN(float64(centred.motion.RangeRateMps)) {
		t.Fatal("zero range wrote a non-finite speed")
	}
}

func TestBumperMotionRequiresChronologyAndComparableVelocity(t *testing.T) {
	track, cluster := bumperFixture(20, 3, 26)
	if _, ok := bumperPlane(cluster.Members, track.PublishedBox(), 0, 0, 0, 1); ok {
		t.Fatal("accepted a zero measurement axis")
	}

	var state bumperMotionState
	if !state.accept(bumperSample{ns: 100, along: 20}, 0) {
		t.Fatal("rejected the first observation")
	}
	if state.accept(bumperSample{ns: 100, along: 20}, 0) || state.prior.ns != 0 {
		t.Fatal("duplicate timestamp left an active geometry window")
	}

	tracker := NewTracker(TrackerConfig{BumperMotion: true})
	// Each step is smaller than the position innovation limit. Only the
	// multi-sample comparison should reject the false 1.7 m/s motion.
	for i := int64(1); i < 7; i++ {
		stepBumperFixture(tracker, track, 20+.17*float32(i), 3, i*100_000_000)
	}
	if estimate := stepBumperFixture(tracker, track, 21.19, 3, 700_000_000); estimate.Supported ||
		track.bumperMotion.count != 0 {
		t.Fatalf("velocity inconsistent with the associated state entered the published series: %+v", estimate)
	}
}
