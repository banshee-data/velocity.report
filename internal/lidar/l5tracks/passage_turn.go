package l5tracks

import (
	"math"
	"slices"
)

// TurnPolicy applies only to offline projections. Both extensions need
// observations on each side and may never pre-empt an existing continuation.
type TurnPolicy struct {
	Surface   *SurfacePolicy `json:"surface,omitempty"`
	Delayed   *DelayPolicy   `json:"delayed,omitempty"`
	Partial   *PartialPolicy `json:"partial,omitempty"`
	Face      *FacePolicy    `json:"face,omitempty"`
	MaxGap    float64        `json:"max_gap_s"`
	MaxError  float64        `json:"max_error_m"`
	MinRadius float64        `json:"min_radius_m"`
	MaxBend   float64        `json:"max_bend_deg"`
}

// TurnPassages extends the recovery and competitor projection. Reserve
// existing or ambiguous endpoints, including proposals withheld by a rival.
// Additional competitors can veto a proposal but cannot create uniqueness.
func (policy TurnPolicy) TurnPassages(tracks []PassageFragment, prior []PassageLink, curves bool) []PassageLink {
	out := policy.projectTurns(tracks, prior, curves, nil, "")
	if curves && policy.Face != nil {
		// Reserve every prior decision before considering face recoveries.
		out = policy.projectTurns(tracks, out, curves, prior, "face")
		if policy.Partial != nil {
			out = policy.projectTurns(tracks, out, curves, prior, "partial")
			if policy.Delayed != nil {
				out = policy.projectTurns(tracks, out, curves, prior, "delayed")
				if policy.Surface != nil {
					out = policy.projectTurns(tracks, out, curves, prior, "surface")
				}
			}
		}
	}
	return out
}

func (policy TurnPolicy) recheck(s PassageShadow, stage string) bool {
	if stage == "surface" {
		return s.Method == "delayed" && s.Reason == "delayed_motion" && s.Delay != nil
	}
	if stage == "delayed" {
		return s.Method == "partial" && s.Reason == "no_collapse" && s.Visibility != nil && s.Visibility.Loss >= policy.Partial.MinLoss && s.Visibility.Lateral <= policy.Face.MaxDrift
	}
	if stage == "partial" {
		return s.Method == "face" && (s.Reason == "face_motion" || s.Reason == "face_support")
	}
	return s.Method == "body" && s.Reason == "motion"
}

func (policy TurnPolicy) projectTurns(tracks []PassageFragment, prior []PassageLink, curves bool, original []PassageLink, stage string) []PassageLink {
	out := slices.Clone(prior)
	byID := map[string]PassageFragment{}
	for _, t := range tracks {
		byID[t.ID] = t
	}
	next, prev := map[string]int{}, map[string]int{}
	var eligible []int
	for i, l := range out {
		switch {
		case l.Decision == "linked" || l.Decision == "ambiguous":
		case original != nil && original[i].Shadow == nil && l.Shadow != nil && policy.recheck(*l.Shadow, stage):
			var check PassageShadow
			if stage == "surface" {
				check = policy.compareSurface(byID[l.From], byID[l.To], *l.Shadow)
			} else if stage == "delayed" {
				check = policy.compareDelayed(byID[l.From], byID[l.To], *l.Shadow)
			} else if stage == "partial" {
				check = policy.comparePartial(tracks, byID[l.From], byID[l.To], *l.Shadow)
			} else {
				check = policy.compareFaces(byID[l.From], byID[l.To], *l.Shadow)
			}
			out[i].Shadow = &check
			if check.Reason != "would_link" {
				continue
			}
			eligible = append(eligible, i)
		case l.Shadow != nil:
			if l.Shadow.Reason != "would_link" && l.Shadow.Reason != "competing" {
				continue
			}
		case original != nil:
			continue
		case l.Decision == "weak_body" || l.Decision == "different_body" || l.Decision == "direction" && curves:
			a, b := byID[l.From], byID[l.To]
			check := policy.checkTurn(a, b, curves)
			if check.Reason == "" {
				continue
			}
			out[i].Shadow = &check
			if check.Reason != "would_link" {
				continue
			}
			eligible = append(eligible, i)
		default:
			continue
		}
		next[l.From]++
		prev[l.To]++
	}
	for _, i := range eligible {
		l := &out[i]
		if next[l.From] > 1 || prev[l.To] > 1 {
			l.Shadow.Reason = "competing"
		} else {
			l.Competitor = passageCompetitor(tracks, byID[l.From], byID[l.To])
		}
	}
	return out
}

// Estimate dimensions away from the two most fragile observations on
// either side. Keep only complete measured boxes in a local two-second
// window, with at least three supporting scans per leg.
func supportedBody(p []PassagePoint, tail bool) (passageBody, bool) {
	var good []PassagePoint
	for i := 2; i < len(p); i++ {
		k, end := i, 0
		if tail {
			k, end = len(p)-1-i, len(p)-1
		}
		r := p[k]
		if math.Abs(r.T-p[end].T) > 2 {
			break
		}
		if (passageBody{r.Length, r.Width, r.Height}).carSized() {
			good = append(good, r)
		}
	}
	if len(good) < 3 {
		return passageBody{}, false
	}
	return bodyOf(good), true
}

func (policy TurnPolicy) checkTurn(a, b PassageFragment, curves bool) PassageShadow {
	p, q := a.Observed, b.Observed
	if len(p) < 6 || len(q) < 6 {
		return PassageShadow{}
	}
	last, first := p[len(p)-1], q[0]
	dt := first.T - last.T
	if dt <= 0 || dt > min(.8, policy.MaxGap) || first.T > a.End || !densePassage(p[len(p)-4:]) || !densePassage(q[:4]) {
		return PassageShadow{}
	}
	dx, dy := first.X-last.X, first.Y-last.Y
	// Derive both velocities from positions belonging to the leg. A
	// simulated cut retains a filter velocity that a new birth lacks.
	prev, next := p[len(p)-4], q[3]
	forward, reverse := dt/(last.T-prev.T), dt/(next.T-first.T)
	s := PassageShadow{Method: "body", Reason: "body_support", Original: math.Hypot(dx-(last.X-prev.X)*forward, dy-(last.Y-prev.Y)*forward)}
	left, ok := supportedBody(p, true)
	right, valid := supportedBody(q, false)
	if !ok || !valid || !sameDimensions(left, right) {
		return s
	}
	// Both endpoint states must predict the opposite centre. Requiring
	// agreement in both directions protects adjacent vehicles in queues.
	s.Reason = "motion"
	s.Reverse = math.Hypot(dx-(next.X-first.X)*reverse, dy-(next.Y-first.Y)*reverse)
	if math.Max(s.Original, s.Reverse) > policy.MaxError || math.Hypot(dx, dy) < .1 {
		return s
	}
	ux, uy := approachVector(p, true)
	vx, vy := approachVector(q, false)
	s.Bend = math.Atan2(ux*vy-uy*vx, ux*vx+uy*vy) * 180 / math.Pi
	if aligned(ux, uy, dx, dy) && aligned(dx, dy, vx, vy) && aligned(ux, uy, vx, vy) {
		s.Reason = "would_link"
		return s
	}
	s.Reason = "direction"
	if !curves || math.Hypot(ux, uy) < 3 || math.Hypot(vx, vy) < 3 {
		return s
	}
	s.Method = "curve"
	// For a circular arc the chord bisects the tangent directions. Check
	// signed progression through the bridge and bound curvature from the
	// changes of direction between successive chord midpoints.
	angle := func(x, y, u, v float64) float64 { return math.Atan2(x*v-y*u, x*u+y*v) }
	firstBend, secondBend := angle(ux, uy, dx, dy), angle(dx, dy, vx, vy)
	bend := math.Abs(s.Bend)
	if bend < 15 || bend > policy.MaxBend || firstBend*secondBend <= 0 || math.Abs(firstBend-secondBend) > math.Pi/6 {
		return s
	}
	s.Radius = (math.Hypot(ux, uy)/2 + math.Hypot(dx, dy) + math.Hypot(vx, vy)/2) / (bend * math.Pi / 180)
	if s.Radius < policy.MinRadius {
		s.Reason = "tight_curve"
		return s
	}
	s.Reason = "would_link"
	return s
}

// FacePolicy is used only by the additional offline face arm.
type FacePolicy struct {
	MaxGap       float64 `json:"max_gap_s"`
	MinAlignment float64 `json:"min_alignment"`
	MaxDrift     float64 `json:"max_drift_m"`
}

// PassageBox is the centre and yaw of the published box. A missing box
// must not silently substitute a filtered track position.
type PassageBox struct{ X, Y, Yaw float64 }

type FaceComparison struct {
	Side    string  `json:"side"`
	Drift   float64 `json:"drift_m"`
	Forward float64 `json:"forward_m"`
	Reverse float64 `json:"reverse_m"`
}

type facePoint struct{ x, y float64 }

// Orient the long axis along travel. PCA yaw can flip by pi between scans.
// Score each end using only the two within-leg fits, before seeing its
// across-gap error. Both sides must support the same physical end.
func (f FacePolicy) leg(p []PassagePoint, u, v, side float64) ([4]facePoint, float64, bool) {
	var points [4]facePoint
	for i, r := range p {
		if r.Box == nil || r.Length < 2.5 || r.Length > 6.5 || math.Hypot(r.Box.X-r.X, r.Box.Y-r.Y) > r.Length/2 {
			return points, 0, false
		}
		y, x := math.Sincos(r.Box.Yaw)
		dot := x*u + y*v
		if math.Abs(dot) < f.MinAlignment {
			return points, 0, false
		}
		offset := side * math.Copysign(r.Length/2, dot)
		points[i] = facePoint{r.Box.X + offset*x, r.Box.Y + offset*y}
	}
	a, b := points[0], points[3]
	if (b.x-a.x)*u+(b.y-a.y)*v <= 0 {
		return points, 0, false
	}
	var drift float64
	for i := 1; i < 3; i++ {
		fraction := (p[i].T - p[0].T) / (p[3].T - p[0].T)
		drift = max(drift, math.Hypot(points[i].x-a.x-fraction*(b.x-a.x), points[i].y-a.y-fraction*(b.y-a.y)))
	}
	return points, drift, true
}

// Only motion failures with compatible bodies and dense support from
// checkTurn reach here. Keep the original errors for the VV comparison.
func (policy TurnPolicy) compareFaces(a, b PassageFragment, s PassageShadow) PassageShadow {
	p, q := a.Observed, b.Observed
	f := policy.Face
	s.Method, s.Reason = "face", "face_direction"
	u, v := approachVector(p, true)
	w, z := approachVector(q, false)
	p, q = p[len(p)-4:], q[:4]
	dt := q[0].T - p[3].T
	dx, dy := q[0].X-p[3].X, q[0].Y-p[3].Y
	l, r := math.Hypot(u, v), math.Hypot(w, z)
	// A motion rejection can also mean there was no measurable progress.
	// A shifting box must never manufacture movement for a stopped object.
	if math.Hypot(dx, dy) < .1 {
		s.Reason = "face_stationary"
		return s
	}
	if dt > f.MaxGap || l < 3 || r < 3 || u*w+v*z < f.MinAlignment*l*r || !aligned(u, v, dx, dy) || !aligned(dx, dy, w, z) {
		return s
	}
	s.Reason = "face_support"
	for _, side := range []float64{-1, 1} {
		left, d1, ok := f.leg(p, u/l, v/l, side)
		right, d2, valid := f.leg(q, w/r, z/r, side)
		if !ok || !valid {
			continue
		}
		drift := max(d1, d2)
		if s.Face != nil && drift >= s.Face.Drift {
			continue
		}
		name := "trailing"
		if side > 0 {
			name = "leading"
		}
		x, y := right[0].x-left[3].x, right[0].y-left[3].y
		forward, reverse := dt/(p[3].T-p[0].T), dt/(q[3].T-q[0].T)
		s.Face = &FaceComparison{Side: name, Drift: drift,
			Forward: math.Hypot(x-forward*(left[3].x-left[0].x), y-forward*(left[3].y-left[0].y)),
			Reverse: math.Hypot(x-reverse*(right[3].x-right[0].x), y-reverse*(right[3].y-right[0].y))}
		if drift <= f.MaxDrift && math.Hypot(x, y) >= .1 && aligned(u, v, x, y) && aligned(x, y, w, z) && max(s.Face.Forward, s.Face.Reverse) <= policy.MaxError {
			s.Reason = "would_link"
		} else {
			s.Reason = "face_motion"
		}
	}
	return s
}
