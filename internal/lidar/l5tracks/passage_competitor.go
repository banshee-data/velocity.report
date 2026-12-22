package l5tracks

import (
	"math"
	"sort"
)

// PassageCompetitor is evidence for withholding a link in shadow only.
// The rival ID is local to this part. Never transfer the link to the rival.
type PassageCompetitor struct {
	ID          string  `json:"id"`
	Side        string  `json:"side"`
	Separation  float64 `json:"min_separation_m"`
	Original    float64 `json:"original_error_m"`
	Alternative float64 `json:"alternative_error_m"`
}

// Check both ends. A third identity may have approached alongside A and
// disappeared before B, or emerged after A and travelled alongside B.
// An adjacent vehicle still observed on both sides is not an alternative.
func passageCompetitor(tracks []PassageFragment, a, b PassageFragment) *PassageCompetitor {
	p, q := a.Observed, b.Observed
	if len(p) < 3 || len(q) < 3 {
		return nil
	}
	last, first := p[len(p)-1], q[0]
	var best *PassageCompetitor
	for _, t := range tracks {
		r := t.Observed
		if t.ID == a.ID || t.ID == b.ID || len(r) < 3 {
			continue
		}
		var current *PassageCompetitor
		if end := r[len(r)-1].T; end >= last.T && end < first.T {
			current = competingLeg(t, p[len(p)-3:], q, true)
		} else if r[0].T > last.T && r[0].T <= first.T {
			current = competingLeg(t, q[:3], p, false)
		}
		if current == nil {
			continue
		}
		if best == nil || current.gain() > best.gain() || (current.gain() == best.gain() && current.ID < best.ID) {
			best = current
		}
	}
	return best
}

func (c *PassageCompetitor) gain() float64 { return c.Original - c.Alternative }

// Compare predictions in the same direction and over exactly the same
// interval. Both sources must be separately observed on three common scans.
// The hidden interval contributes no positions to either track.
func competingLeg(t PassageFragment, shared, target []PassagePoint, before bool) *PassageCompetitor {
	r := t.Observed
	i := sort.Search(len(r), func(i int) bool { return r[i].T >= shared[0].T })
	if !densePassage(shared) {
		return nil
	}
	// Match the boundary observations by timestamp, not by adjacent
	// indices. The rival may be observed on an intervening scan where
	// the proposed identity was not; that extra evidence is not a gap.
	var common [3]PassagePoint
	gap := math.Inf(1)
	for k, p := range shared {
		for i < len(r) && r[i].T < p.T {
			i++
		}
		if i == len(r) || r[i].T != p.T {
			return nil
		}
		other := r[i]
		common[k] = other
		i++
		gap = min(gap, math.Hypot(p.X-other.X, p.Y-other.Y))
	}
	if gap < 2.5 {
		return nil
	}
	body, other := bodyOf(common[:]), bodyOf(target)
	if !body.carSized() || !sameDimensions(body, other) {
		return nil
	}
	side, idx, dest := "approach", 2, target[0]
	if !before {
		side, idx, dest = "departure", 0, target[len(target)-1]
	}
	u, v := approachVector(target, !before)
	rival := common[idx]
	if !aligned(rival.VX, rival.VY, u, v) {
		return nil
	}
	errorM := func(p PassagePoint) float64 {
		dt := dest.T - p.T
		return math.Hypot(dest.X-p.X-p.VX*dt, dest.Y-p.Y-p.VY*dt)
	}
	alt, original := errorM(rival), errorM(shared[idx])
	if alt > other.width || original-alt < 1 {
		return nil
	}
	return &PassageCompetitor{ID: t.ID, Side: side, Separation: gap, Original: original, Alternative: alt}
}
