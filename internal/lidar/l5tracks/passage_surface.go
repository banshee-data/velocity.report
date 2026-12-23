package l5tracks

import (
	"math"
	"slices"
)

// SurfacePolicy is only enabled for the offline, delayed shadow arm.
type SurfacePolicy struct {
	Band      float64 `json:"end_band_m"`
	MinPoints int     `json:"min_points"`
	Width     float64 `json:"min_width_m"`
	Height    float64 `json:"min_height_m"`
	Incidence float64 `json:"min_abs_cosine"`
}

type SurfaceCheck struct {
	End       string      `json:"end"`
	MinCosine float64     `json:"min_abs_cosine"`
	Counts    [6]int      `json:"end_counts"`
	Width     float64     `json:"min_width_m,omitempty"`
	Height    float64     `json:"min_height_m,omitempty"`
	Drift     *float64    `json:"lateral_drift_m,omitempty"`
	Errors    *DelayCheck `json:"errors,omitempty"`
}

type surfacePatch struct {
	along, side, width, height float64
	n                          int
}

// The visible extent alone cannot establish a face. Look for a patch
// spanning both horizontal and vertical directions at the chosen end.
func (f SurfacePolicy) measure(s VisibleSpan, origin PassagePoint, u, v float64, front bool) surfacePatch {
	end := s.Rear
	if front {
		end = s.Front
	}
	var xs, ys, zs []float64
	for _, m := range s.Points {
		x, y := m[0]-origin.X, m[1]-origin.Y
		along := u*x + v*y
		if math.Abs(along-end) > f.Band {
			continue
		}
		xs = append(xs, along)
		ys = append(ys, u*y-v*x)
		zs = append(zs, m[2])
	}
	if len(xs) < 3 {
		return surfacePatch{n: len(xs)}
	}
	slices.Sort(xs)
	slices.Sort(ys)
	slices.Sort(zs)
	n := len(xs) - 1
	lo, hi := n/10, n*9/10
	return surfacePatch{xs[n/2], ys[n/2], ys[hi] - ys[lo], zs[hi] - zs[lo], len(xs)}
}

// CompareSurface evaluates an isolated, fixed pair. Only TurnPassages
// can promote the result to a proposal after the other gates have run.
// Index 4 is birth. The two held-out observations are always 8 and 9.
func (policy TurnPolicy) CompareSurface(p [10]PassagePoint, w [10]VisibleSpan, wait int) (*SurfaceCheck, string) {
	f := policy.Surface
	d := &SurfaceCheck{}
	// VV computed its percentiles relative to the unrounded observations.
	// Reusing the rounded scene origin can admit a point outside the band.
	// Synthetic controls already use their own measurement frame.
	for i, s := range w {
		if s.Centre != nil {
			p[i].X, p[i].Y = s.Centre[0], s.Centre[1]
		}
	}
	u, v := p[9].X-p[0].X, p[9].Y-p[0].Y
	length := math.Hypot(u, v)
	if f == nil || policy.Face == nil || length < 1 || wait < 1 || wait > 2 || !densePassage(p[:]) {
		return d, "surface_window"
	}
	u, v = u/length, v/length
	// In sensor coordinates a positive dot product means receding.
	// Pick once, before computing either error. Never try the other end.
	front := p[0].X*u+p[0].Y*v < 0
	d.End = "rear"
	if front {
		d.End = "front"
	}
	d.MinCosine = 1
	for i, r := range p {
		if len(w[i].Points) != w[i].Count || w[i].Count < 20 {
			return d, "surface_missing"
		}
		radial := r.X*u + r.Y*v
		if (radial < 0) != front {
			return d, "surface_switch"
		}
		radius := math.Hypot(r.X, r.Y)
		if radius == 0 {
			return d, "surface_grazing"
		}
		d.MinCosine = min(d.MinCosine, math.Abs(radial)/radius)
	}
	k := 4 + wait
	var along [10]float64
	low, high := math.Inf(1), math.Inf(-1)
	d.Width, d.Height = math.Inf(1), math.Inf(1)
	for n, i := range []int{0, 3, k, k + 1, 8, 9} {
		m := f.measure(w[i], p[0], u, v, front)
		d.Counts[n] = m.n
		along[i] = m.along
		low, high = min(low, m.side), max(high, m.side)
		d.Width, d.Height = min(d.Width, m.width), min(d.Height, m.height)
	}
	if d.MinCosine < f.Incidence {
		return d, "surface_grazing"
	}
	if slices.Min(d.Counts[:]) < f.MinPoints || d.Width < f.Width || d.Height < f.Height {
		return d, "surface_support"
	}
	drift := high - low
	d.Drift = &drift
	if drift > policy.Face.MaxDrift {
		return d, "surface_drift"
	}
	incoming := (along[3] - along[0]) / (p[3].T - p[0].T)
	outgoing := (along[9] - along[8]) / (p[9].T - p[8].T)
	e := &DelayCheck{Wait: wait, Elapsed: p[k].T - p[4].T}
	d.Errors = e
	for j := range e.Forward {
		dt := p[k+j].T - p[3].T
		dx := along[k+j] - along[3]
		e.Forward[j] = math.Abs(dx - incoming*dt)
		e.Reverse[j] = math.Abs(dx - outgoing*dt)
	}
	step := along[k+1] - along[k]
	e.Follow = math.Abs(step - outgoing*(p[k+1].T-p[k].T))
	if incoming <= 0 || outgoing <= 0 || along[k]-along[3] < .1 || step < .1 || max(e.Forward[0], e.Forward[1], e.Reverse[0], e.Reverse[1], e.Follow) > policy.MaxError {
		return d, "surface_motion"
	}
	return d, "would_link"
}

func (policy TurnPolicy) compareSurface(a, b PassageFragment, s PassageShadow) PassageShadow {
	var p [10]PassagePoint
	copy(p[:4], a.Observed[len(a.Observed)-4:])
	copy(p[4:], b.Observed[:6])
	s.Method = "surface"
	s.Surface, s.Reason = policy.CompareSurface(p, policy.Partial.Windows[[2]string{a.ID, b.ID}], s.Delay.Wait)
	return s
}
