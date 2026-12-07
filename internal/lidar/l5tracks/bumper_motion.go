package l5tracks

import (
	"math"
	"slices"

	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
)

// BumperMotion is a body-centre estimate constrained longitudinally by a
// supported bumper end. The lateral component comes from the published box.
// Range rate is positive away from the sensor.
type BumperMotion struct {
	Supported, Stopped     bool
	SpeedMps, RangeRateMps float32
	X, Y                   float32
}

type bumperSample struct {
	ns          int64
	along, side float64
}

type bumperMotionState struct {
	active      bool
	ux, uy      float64
	halfLength  float64
	end, streak int
	prior       bumperSample
	priorSpeed  float64
	series      [5]bumperSample
	count       int
	still       bool
	anchor      bumperSample
	motion      BumperMotion
}

const bumperMaxGapNanos = 150_000_000

// BumperMotionEstimate reports whether this track attempted the configured
// bumper estimator and, separately, whether the current estimate has support.
func (track *TrackedObject) BumperMotionEstimate() (BumperMotion, bool) {
	state := &track.bumperMotion
	if track.Misses > 0 || track.TrackState == TrackDeleted {
		return BumperMotion{}, state.active
	}
	return state.motion, state.active
}

func (s *bumperMotionState) clearSeries() {
	s.count = 0
	s.still = false
	s.motion = BumperMotion{}
}

func (s *bumperMotionState) loseEnd() {
	s.clearSeries()
	s.end, s.streak = 0, 0
	s.prior = bumperSample{}
}

// updateBumperMotion reads the matched cluster after the published box
// update. It never feeds back into association or the Kalman state.
func (t *Tracker) updateBumperMotion(track *TrackedObject, cluster *WorldCluster, ns int64) {
	s := &track.bumperMotion
	if !t.Config.BumperMotion {
		return
	}
	if cluster == nil {
		s.loseEnd()
		return
	}
	box := track.PublishedBox()
	if box.Length < 2.6 || box.Width < 1.35 || box.Height < 0.8 {
		s.loseEnd()
		return
	}
	s.active = true
	s.motion = BumperMotion{}
	sin, cos := math.Sincos(float64(box.HeadingRad))
	// Treat the axis as unsigned. A large turn invalidates the local
	// straight-line model. Reinitialise rather than differentiating across it.
	align := cos*s.ux + sin*s.uy
	if math.Abs(align) < 0.978 {
		s.loseEnd()
		s.ux, s.uy = cos, sin
		s.halfLength = float64(box.Length) / 2
	}
	ux, uy := s.ux, s.uy
	x, y := float64(box.X), float64(box.Y)
	along, side := x*ux+y*uy, -x*uy+y*ux
	if !(math.Abs(along) > 0.25*math.Hypot(x, y)) {
		s.loseEnd()
		return
	}

	end := 1
	if along > 0 {
		end = -1
	}
	plane, ok := bumperPlane(cluster.Members, box, ux, uy, side, float64(end))
	if !ok {
		s.loseEnd()
		return
	}
	if s.end != end || (s.prior.ns != 0 && ns-s.prior.ns > 310_000_000) {
		s.loseEnd()
		s.end = end
	}
	// Re-express the bumper as an observation of the same body centre. An
	// end switch never adds the length of the body to a velocity sample.
	current := bumperSample{ns: ns, along: plane - float64(end)*s.halfLength, side: side}
	coarseSpeed := float64(track.VX)*ux + float64(track.VY)*uy
	if !s.accept(current, coarseSpeed) {
		return
	}
	if s.streak < 3 {
		s.streak++
	}
	if s.streak < 3 {
		return
	}
	s.fit(current)
	// A partial face can still drift along the end plane. An estimate
	// markedly at odds with the associated motion remains unsupported.
	if s.motion.Supported && (math.Abs(float64(s.motion.SpeedMps)-math.Abs(coarseSpeed)) > 1.5+0.4*math.Abs(coarseSpeed)) {
		s.clearSeries()
	}
}

func bumperPlane(points []l4perception.WorldPoint, box PublishedBox, ux, uy, centre, end float64) (float64, bool) {
	// L4 already removed the ground. Limit the fit to the lower part of
	// the body and a central strip so mirrors and roof points do not
	// define the longitudinal end.
	strip := make([]l4perception.WorldPoint, 0, len(points))
	top := float64(box.Z - 0.5*box.Height + min(box.Height, max(0.75, 0.72*box.Height)))
	for _, p := range points {
		if math.Abs(-p.X*uy+p.Y*ux-centre) <= float64(box.Width)/3 && p.Z <= top {
			strip = append(strip, p)
		}
	}
	if len(strip) < 12 {
		return 0, false
	}
	// Same projected percentile primitive as the near-edge measurement.
	edge, ok := l4perception.LateralPercentile(strip, end*ux, end*uy, 95)
	if !ok {
		return 0, false
	}
	inliers := make([]float64, 0, len(strip))
	lo, hi := math.Inf(1), math.Inf(-1)
	for _, p := range strip {
		u, v := p.X*ux+p.Y*uy, -p.X*uy+p.Y*ux
		if math.Abs(end*u-edge) <= 0.08 {
			inliers = append(inliers, u)
			lo, hi = min(lo, v), max(hi, v)
		}
	}
	if len(inliers) < 6 || hi-lo < 0.35 {
		return 0, false
	}
	slices.Sort(inliers)
	n := len(inliers)
	return (inliers[(n-1)/2] + inliers[n/2]) / 2, true
}

func (s *bumperMotionState) accept(p bumperSample, coarseSpeed float64) bool {
	if s.prior.ns != 0 {
		delta := p.ns - s.prior.ns
		if delta <= 0 {
			s.loseEnd()
			return false
		}
		travel := s.priorSpeed * float64(delta) / 1e9
		if math.Abs(p.along-s.prior.along-travel) > 0.18+0.3*math.Abs(travel) {
			s.clearSeries()
			s.streak = 0
			return false
		}
		if delta > bumperMaxGapNanos {
			s.clearSeries()
			s.streak = 0
		}
	}
	s.prior, s.priorSpeed = p, coarseSpeed
	return true
}

func (s *bumperMotionState) fit(p bumperSample) {
	if s.count == len(s.series) {
		copy(s.series[:], s.series[1:])
		s.count--
	}
	s.series[s.count] = p
	s.count++
	if s.count < len(s.series) {
		return
	}
	var sumTime, sumPosition, sumSquare, sumProduct float64
	for _, row := range s.series {
		dt := float64(row.ns-s.series[0].ns) / 1e9
		sumTime += dt
		sumPosition += row.along
		sumSquare += dt * dt
		sumProduct += dt * row.along
	}
	speed := (sumProduct - sumTime*sumPosition/5) / (sumSquare - sumTime*sumTime/5)
	a, b, c := s.series[2], s.series[3], s.series[4]
	along := [3]float64{a.along, b.along, c.along}
	side := [3]float64{a.side, b.side, c.side}
	slices.Sort(along[:])
	slices.Sort(side[:])
	if s.still {
		s.still = math.Abs(p.along-s.anchor.along) <= 0.08 && math.Abs(p.side-s.anchor.side) <= 0.12
	} else if along[2]-along[0] <= 0.04 && side[2]-side[0] <= 0.12 && math.Abs(speed) <= 0.06 {
		s.anchor = bumperSample{along: along[1], side: side[1]}
		s.still = true
	}
	u, v := p.along, side[1]
	if s.still {
		u, v, speed = s.anchor.along, s.anchor.side, 0
	}
	x, y := u*s.ux-v*s.uy, u*s.uy+v*s.ux
	var rangeRate float64
	if distance := math.Hypot(u, v); distance > 0 {
		rangeRate = speed * u / distance
	}
	s.motion = BumperMotion{
		Supported:    true,
		Stopped:      s.still,
		SpeedMps:     float32(math.Abs(speed)),
		RangeRateMps: float32(rangeRate),
		X:            float32(x), Y: float32(y),
	}
}
