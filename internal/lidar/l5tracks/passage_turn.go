package l5tracks

import (
	"math"
	"slices"
)

// TurnPolicy applies only to offline projections. Both extensions need
// observations on each side and may never pre-empt an existing continuation.
type TurnPolicy struct {
	MaxGap    float64 `json:"max_gap_s"`
	MaxError  float64 `json:"max_error_m"`
	MinRadius float64 `json:"min_radius_m"`
	MaxBend   float64 `json:"max_bend_deg"`
}

// TurnPassages extends the recovery and competitor projection. Reserve
// existing or ambiguous endpoints, including proposals withheld by a rival.
// Additional competitors can veto a proposal but cannot create uniqueness.
func (policy TurnPolicy) TurnPassages(tracks []PassageFragment, prior []PassageLink, curves bool) []PassageLink {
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
		case l.Shadow != nil:
			if l.Shadow.Reason != "would_link" && l.Shadow.Reason != "competing" {
				continue
			}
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
