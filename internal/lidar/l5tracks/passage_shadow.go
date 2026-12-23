package l5tracks

import (
	"math"
	"slices"
)

// PassageShadow is diagnostic only. It never changes a track or an accepted link.
type PassageShadow struct {
	Surface       *SurfaceCheck    `json:"surface,omitempty"`
	Delay         *DelayCheck      `json:"delay,omitempty"`
	Visibility    *VisibilityCheck `json:"visibility,omitempty"`
	Face          *FaceComparison  `json:"face,omitempty"`
	Method        string           `json:"method,omitempty"`
	Reverse       float64          `json:"reverse_error_m,omitempty"`
	Bend          float64          `json:"bend_deg,omitempty"`
	Radius        float64          `json:"radius_m,omitempty"`
	Reason        string           `json:"reason"`
	Original      float64          `json:"original_error_m"`
	Settled       float64          `json:"settled_error_m,omitempty"`
	Lateral       float64          `json:"lateral_error_m,omitempty"`
	BirthFraction float64          `json:"birth_area_fraction,omitempty"`
	ProgressRatio float64          `json:"early_progress_ratio,omitempty"`
}

// ShadowPassages rechecks distance failures. Count windows contain the four
// final observed clusters and six initial clusters, verified by VV. Missing
// evidence can veto a proposal but must never make another edge unique.
func ShadowPassages(tracks []PassageFragment, links []PassageLink, counts map[[2]string][10]int) []PassageLink {
	out := slices.Clone(links)
	byID := make(map[string]PassageFragment, len(tracks))
	for _, t := range tracks {
		byID[t.ID] = t
	}
	next, prev := map[string]int{}, map[string]int{}
	for i, l := range out {
		switch l.Decision {
		case "linked", "ambiguous":
		case "too_far":
			a, b := byID[l.From], byID[l.To]
			if len(a.Observed) == 0 || len(b.Observed) == 0 || passageDecision(a, b, b.Observed[0].T-a.Observed[len(a.Observed)-1].T) != "too_far" {
				continue
			}
			check := rescoreBreak(a.Observed, b.Observed)
			out[i].Shadow = &check
			if check.Reason != "eligible" {
				continue
			}
		default:
			continue
		}
		next[l.From]++
		prev[l.To]++
	}
	for _, l := range out {
		if l.Shadow == nil || l.Shadow.Reason != "eligible" {
			continue
		}
		c := counts[[2]string{l.From, l.To}]
		switch {
		case next[l.From] != 1 || prev[l.To] != 1:
			l.Shadow.Reason = "competing"
		case slices.Min(c[:]) <= 0:
			l.Shadow.Reason = "missing_evidence"
		case float64(c[3]) > .30*float64(slices.Max(c[:4])) || float64(slices.Max(c[4:])) < 3*float64(c[4]):
			l.Shadow.Reason = "weak_return_change"
		default:
			l.Shadow.Reason = "would_link"
		}
	}
	// Preserve the recovery-only verdict so VV can compare both guards.
	for i, l := range out {
		if l.Decision == "linked" || (l.Shadow != nil && l.Shadow.Reason == "would_link") {
			out[i].Competitor = passageCompetitor(tracks, byID[l.From], byID[l.To])
		}
	}
	return out
}

// The first position after a break can be just a corner of the body.
// Fit six earlier observed centres, excluding the final three at risk of
// collapse. Require the new face to settle on the predicted path. No state
// is emitted between the two legs, even for a successful hypothesis.
func rescoreBreak(p, q []PassagePoint) PassageShadow {
	last, first := p[len(p)-1], q[0]
	dt := first.T - last.T
	dx, dy := first.X-last.X, first.Y-last.Y
	s := PassageShadow{Original: math.Hypot(dx-dt*last.VX, dy-dt*last.VY)}
	u, v := approachVector(p, true)
	w, z := approachVector(q, false)
	if !aligned(u, v, dx, dy) || !aligned(dx, dy, w, z) || !aligned(u, v, w, z) {
		s.Reason = "direction"
		return s
	}
	if len(p) < 9 || len(q) < 6 || !densePassage(p[len(p)-9:]) || !densePassage(q[:6]) {
		s.Reason = "sparse"
		return s
	}
	a, b := bodyOf(p), bodyOf(q)
	face := bodyOf(q[2:6])
	if !sameDimensions(a, b) || !sameDimensions(a, face) || !face.carSized() {
		s.Reason = "different_body"
		return s
	}
	fit := p[len(p)-9 : len(p)-3]
	var mx, my, mt float64
	for _, r := range fit {
		mx += r.X
		my += r.Y
		mt += r.T
	}
	mx /= 6
	my /= 6
	mt /= 6
	var vx, vy, sum float64
	for _, r := range fit {
		vx += (r.T - mt) * (r.X - mx)
		vy += (r.T - mt) * (r.Y - my)
		sum += (r.T - mt) * (r.T - mt)
	}
	vx /= sum
	vy /= sum
	speed := math.Hypot(vx, vy)
	if speed < 1 || !aligned(vx, vy, w, z) || !aligned(vx, vy, q[5].X-q[2].X, q[5].Y-q[2].Y) {
		s.Reason = "unstable_motion"
		return s
	}
	var errs [6]float64
	for i, r := range q[:6] {
		x, y := r.X-mx-vx*(r.T-mt), r.Y-my-vy*(r.T-mt)
		errs[i] = math.Hypot(x, y)
		if i >= 2 {
			s.Lateral = max(s.Lateral, math.Abs(x*vy-y*vx)/speed)
		}
	}
	settled := max(errs[4], errs[5])
	slices.Sort(errs[:])
	s.Settled = max(errs[3], settled)
	s.Reason = "eligible"
	if s.Settled > max(a.length, b.length) || s.Lateral > min(a.width, b.width) {
		s.Reason = "off_path"
		return s
	}
	// A following vehicle can converge on the same line. A change of
	// visible face should both shrink the birth footprint and hold back
	// early along-path progress while the box grows. Compare equal numbers
	// of observed intervals on the new leg using the actual capture times.
	s.BirthFraction = first.Length * first.Width / (face.length * face.width)
	if first.Length <= 0 || first.Width <= 0 || s.BirthFraction > .5 {
		s.Reason = "full_birth"
		return s
	}
	along := func(a, b PassagePoint) float64 {
		return ((b.X-a.X)*vx + (b.Y-a.Y)*vy) / (speed * (b.T - a.T))
	}
	late := along(q[3], q[5])
	if late <= 0 {
		s.Reason = "unstable_motion"
		return s
	}
	s.ProgressRatio = along(q[0], q[2]) / late
	if s.ProgressRatio > .5 {
		s.Reason = "no_face_shift"
	}
	return s
}

func densePassage(points []PassagePoint) bool {
	for i := 1; i < len(points); i++ {
		if dt := points[i].T - points[i-1].T; dt <= 0 || dt > .2 {
			return false
		}
	}
	return true
}
