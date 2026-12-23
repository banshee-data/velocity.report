package l5tracks

import (
	"math"
	"slices"
	"sort"
)

// PassagePoint is an observed track state in local metres and capture seconds.
// Exclude predictions before constructing a fragment. Keep their lifetime in End.
type PassagePoint struct {
	Box                                    *PassageBox `json:"-"`
	T, X, Y, VX, VY, Length, Width, Height float64
	Class                                  string
}

// PassageFragment holds one source identity in a single recording.
type PassageFragment struct {
	ID       string
	End      float64
	Observed []PassagePoint
}

// PassageLink is a diagnostic, never a replacement for a raw association.
// An accepted edge connects identities only. It adds no intervening state.
type PassageLink struct {
	Competitor *PassageCompetitor `json:"competitor,omitempty"`
	Shadow     *PassageShadow     `json:"shadow,omitempty"`
	From       string             `json:"from"`
	To         string             `json:"to"`
	At         float64            `json:"at_s"`
	Gap        float64            `json:"gap_s"`
	Distance   float64            `json:"distance_m"`
	Decision   string             `json:"decision"`
}

type passageBody struct {
	length, width, height float64
}

func bodyOf(p []PassagePoint) passageBody {
	// Robust to the undersized returns at a new birth.
	v := make([]float64, len(p))
	median := func(field func(PassagePoint) float64) float64 {
		for i, r := range p {
			v[i] = field(r)
		}
		slices.Sort(v)
		return v[len(v)/2]
	}
	return passageBody{
		length: median(func(r PassagePoint) float64 { return r.Length }),
		width:  median(func(r PassagePoint) float64 { return r.Width }),
		height: median(func(r PassagePoint) float64 { return r.Height }),
	}
}

// CarSized is a secondary screening cohort. It does not relabel the object.
func CarSized(p []PassagePoint) bool {
	if len(p) < 6 {
		return false
	}
	return bodyOf(p).carSized()
}

func (b passageBody) carSized() bool {
	return b.length >= 2.5 && b.length <= 6.5 && b.width >= 1.1 && b.width <= 2.8 && b.height >= 0.7 && b.height <= 2.8
}

// Direction over three metres is less sensitive than instantaneous velocity
// to the change of visible face at the end or beginning of a fragment.
func approachVector(p []PassagePoint, tail bool) (float64, float64) {
	start, step := 0, 1
	if tail {
		start, step = len(p)-1, -1
	}
	for i := start + step; i >= 0 && i < len(p); i += step {
		if math.Abs(p[i].T-p[i-step].T) > .85 {
			break
		}
		dx, dy := p[i].X-p[start].X, p[i].Y-p[start].Y
		if math.Hypot(dx, dy) >= 3 {
			return float64(step) * dx, float64(step) * dy
		}
	}
	return 0, 0
}

func aligned(x, y, u, v float64) bool {
	return x*u+y*v > .8*math.Hypot(x, y)*math.Hypot(u, v)
}

func sameDimensions(a, b passageBody) bool {
	return math.Abs(a.length-b.length) <= 1.2 && math.Abs(a.width-b.width) <= .65 && math.Abs(a.height-b.height) <= .45
}

func passageDecision(a, b PassageFragment, dt float64) string {
	if dt <= 0 {
		return "observed_overlap"
	}
	p, q := a.Observed, b.Observed
	last, first := p[len(p)-1], q[0]
	if dt > .8 || first.T > a.End {
		return "outside_coast"
	}
	if len(p) < 6 || len(q) < 6 {
		return "weak_body"
	}
	left, right := bodyOf(p), bodyOf(q)
	if !left.carSized() || !right.carSized() {
		return "weak_body"
	}
	dx, dy := first.X-last.X, first.Y-last.Y
	residual := math.Hypot(dx-last.VX*dt, dy-last.VY*dt)
	// A shift between the two visible ends can be as large as one body.
	if residual > max(left.length, right.length) {
		return "too_far"
	}
	if !sameDimensions(left, right) {
		// Long-range partial views can bias one entire leg. Only consider
		// local dimensions when the prediction already fits within a metre.
		if dt > .4 || residual > 1 {
			return "different_body"
		}
		tail := p[sort.Search(len(p), func(i int) bool { return p[i].T >= last.T-1 }):]
		head := q[:sort.Search(len(q), func(i int) bool { return q[i].T > first.T+1 })]
		if len(tail) < 5 || len(head) < 5 {
			return "different_body"
		}
		l, r := bodyOf(tail), bodyOf(head)
		if !l.carSized() || !r.carSized() || !sameDimensions(l, r) {
			return "different_body"
		}
	}
	ux, uy := approachVector(p, true)
	vx, vy := approachVector(q, false)
	if !aligned(ux, uy, dx, dy) || !aligned(dx, dy, vx, vy) || !aligned(ux, uy, vx, vy) {
		return "direction"
	}
	return "linked"
}

// PassageLinks screens every endpoint within two junction radii, including
// short and unlabelled fragments. Only a unique forward edge in both
// directions can join a chain. Observed overlaps remain separate identities.
func PassageLinks(tracks []PassageFragment, x, y, radius float64) []PassageLink {
	var starts []PassageFragment
	for _, a := range tracks {
		if len(a.Observed) > 0 {
			starts = append(starts, a)
		}
	}
	sort.SliceStable(starts, func(i, j int) bool { return starts[i].Observed[0].T < starts[j].Observed[0].T })
	var links []PassageLink
	in, out := map[string]int{}, map[string]int{}
	for _, a := range starts {
		last := a.Observed[len(a.Observed)-1]
		if math.Hypot(last.X-x, last.Y-y) > 2*radius {
			continue
		}
		i := sort.Search(len(starts), func(i int) bool { return starts[i].Observed[0].T >= last.T-1 })
		for _, b := range starts[i:] {
			first := b.Observed[0]
			dt := first.T - last.T
			if dt > 3 {
				break
			}
			distance := math.Hypot(first.X-last.X, first.Y-last.Y)
			if a.ID == b.ID || distance > 6+math.Hypot(last.VX, last.VY)*math.Abs(dt) {
				continue
			}
			decision := passageDecision(a, b, dt)
			if decision == "linked" {
				in[b.ID]++
				out[a.ID]++
			}
			links = append(links, PassageLink{From: a.ID, To: b.ID, At: first.T, Gap: dt, Distance: distance, Decision: decision})
		}
	}
	for i, l := range links {
		if l.Decision == "linked" && (in[l.To] != 1 || out[l.From] != 1) {
			links[i].Decision = "ambiguous"
		}
	}
	return links
}
