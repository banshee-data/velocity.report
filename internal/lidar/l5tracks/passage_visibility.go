package l5tracks

import "math"

// VisibleSpan is the fifth and 95th longitudinal percentile and the
// lateral median of one matched cluster in VV's common travel frame.
type VisibleSpan struct {
	Rear, Front, Side float64
	Count             int
	Centre            *[2]float64  `json:"-"`
	Points            [][3]float64 `json:"-"`
}

type PartialPolicy struct {
	MinLoss   float64                       `json:"min_return_loss"`
	MinGrowth float64                       `json:"min_span_growth_m"`
	Clearance float64                       `json:"clearance_m"`
	Windows   map[[2]string][10]VisibleSpan `json:"-"`
}

type VisibilityCheck struct {
	Neighbour string  `json:"neighbour,omitempty"`
	Nearest   float64 `json:"nearest,omitempty"`
	Loss      float64 `json:"loss"`
	Growth    float64 `json:"growth_m"`
	Lateral   float64 `json:"lateral_m"`
	Step      float64 `json:"step_m"`
	Forward   float64 `json:"forward_m"`
	Reverse   float64 `json:"reverse_m"`
	Follow    float64 `json:"follow_m"`
}

// A third identity that remains visible cannot be a competing birth, but
// it can hide the returning surface. Only use simultaneous observed states.
func nearbyVisibility(tracks []PassageFragment, a, b PassageFragment, window [10]PassagePoint, limit float64) (string, float64) {
	id := ""
	nearest := limit
	for _, t := range tracks {
		if t.ID == a.ID || t.ID == b.ID || len(t.Observed) == 0 || t.End < window[0].T || t.Observed[0].T > window[9].T {
			continue
		}
		i := 0
		for _, p := range t.Observed {
			for i < len(window) && window[i].T < p.T {
				i++
			}
			if i == len(window) {
				break
			}
			if window[i].T != p.T {
				continue
			}
			d := math.Hypot(p.X-window[i].X, p.Y-window[i].Y)
			if d < nearest || d == nearest && t.ID < id {
				id, nearest = t.ID, d
			}
		}
	}
	if id == "" {
		return "", 0
	}
	return id, nearest
}

// comparePartial is only called for fresh face failures with a dense,
// aligned, moving pair. Retain the failed face and centre errors in VV.
func (policy TurnPolicy) comparePartial(tracks []PassageFragment, a, b PassageFragment, s PassageShadow) PassageShadow {
	s.Method, s.Reason = "partial", "missing_support"
	var p [10]PassagePoint
	copy(p[:4], a.Observed[len(a.Observed)-4:])
	copy(p[4:], b.Observed[:6])
	if !densePassage(p[:]) {
		return s
	}
	f := policy.Partial
	spans := f.Windows[[2]string{a.ID, b.ID}]
	u, w := p[9].X-p[0].X, p[9].Y-p[0].Y
	length := math.Hypot(u, w)
	if length < 1 {
		return s
	}
	u, w = u/length, w/length
	low, high := spans[0].Side, spans[0].Side
	peak := 0
	for i, v := range spans {
		if v.Count < 20 || !(v.Front > v.Rear) {
			return s
		}
		// A support window has its origin at the first observed centre.
		// Reject a geometrically unrelated span even with matching timestamps.
		x, y := p[i].X-p[0].X, p[i].Y-p[0].Y
		along, side := u*x+w*y, u*y-w*x
		if along < v.Rear-policy.MaxError || along > v.Front+policy.MaxError || math.Abs(side-v.Side) > policy.MaxError {
			return s
		}
		low, high = min(low, v.Side), max(high, v.Side)
		if i < 4 {
			peak = max(peak, v.Count)
		}
	}
	// The leading end shortens as returns disappear. Measure the rear
	// at the break, using approach rear and departure front for independent
	// motion estimates. Require the next rear observation to agree as well.
	v := &VisibilityCheck{
		Loss:   1 - float64(spans[3].Count)/float64(peak),
		Growth: (spans[4].Front - spans[4].Rear) - (spans[3].Front - spans[3].Rear),
		Step:   spans[4].Rear - spans[3].Rear, Lateral: high - low,
	}
	s.Visibility = v
	dt := p[4].T - p[3].T
	incoming := (spans[3].Rear - spans[0].Rear) / (p[3].T - p[0].T)
	outgoing := (spans[9].Front - spans[4].Front) / (p[9].T - p[4].T)
	v.Forward = math.Abs(v.Step - incoming*dt)
	v.Reverse = math.Abs(v.Step - outgoing*dt)
	v.Follow = math.Abs(spans[5].Rear - spans[4].Rear - outgoing*(p[5].T-p[4].T))
	v.Neighbour, v.Nearest = nearbyVisibility(tracks, a, b, p, f.Clearance)
	switch {
	case v.Neighbour != "":
		s.Reason = "nearby_track"
	case v.Loss < f.MinLoss || v.Growth < f.MinGrowth || spans[4].Count <= spans[3].Count:
		s.Reason = "no_collapse"
	case v.Lateral > policy.Face.MaxDrift || v.Step < .1 || incoming <= 0 || outgoing <= 0 || max(v.Forward, v.Reverse, v.Follow) > policy.MaxError:
		s.Reason = "unstable_returns"
	default:
		s.Reason = "would_link"
	}
	return s
}
