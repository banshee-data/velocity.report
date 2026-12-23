package l5tracks

import "math"

type DelayPolicy struct {
	MaxWait int `json:"max_wait_rotations"`
}

type DelayCheck struct {
	Wait    int        `json:"wait_rotations"`
	Elapsed float64    `json:"elapsed_s"`
	Forward [2]float64 `json:"forward_m"`
	Reverse [2]float64 `json:"reverse_m"`
	Follow  float64    `json:"follow_m"`
}

// Only an intact ten-sample partial window can reach this check. Keep its
// lateral, loss and neighbour vetoes. Never retry a failed immediate rebound.
func (policy TurnPolicy) compareDelayed(a, b PassageFragment, s PassageShadow) PassageShadow {
	f := policy.Partial
	w := f.Windows[[2]string{a.ID, b.ID}]
	if w[4].Count > w[3].Count {
		return s
	}
	s.Method, s.Reason = "delayed", "no_rebound_pair"
	p, q := a.Observed[len(a.Observed)-4:], b.Observed[:6]
	// At 10 Hz a skipped scan can still pass the broader density test.
	// Do not count a coast as one of the two consecutive measurements.
	for _, leg := range [][]PassagePoint{p, q} {
		for i := 1; i < len(leg); i++ {
			if leg[i].T-leg[i-1].T > policy.Face.MaxGap {
				s.Reason = "delayed_gap"
				return s
			}
		}
	}
	// The last two front observations are held out for an independent
	// velocity. Neither can be part of the pair selected below.
	incoming := (w[3].Rear - w[0].Rear) / (p[3].T - p[0].T)
	outgoing := (w[9].Front - w[8].Front) / (q[5].T - q[4].T)
	recovered := func(v VisibleSpan) bool {
		return v.Count > w[3].Count && v.Front-v.Rear-(w[3].Front-w[3].Rear) >= f.MinGrowth
	}
	for i := 1; i <= min(2, policy.Delayed.MaxWait); i++ {
		u, v := w[i+4], w[i+5]
		if !recovered(u) || !recovered(v) {
			continue
		}
		// Freeze the first pair before measuring motion. Both predictions use
		// the last observed approach rear as its origin, even across a long wait.
		d := &DelayCheck{Wait: i, Elapsed: q[i].T - q[0].T}
		s.Delay = d
		s.Reason = "delayed_motion"
		for j := range d.Forward {
			dt := q[i+j].T - p[3].T
			step := w[i+j+4].Rear - w[3].Rear
			d.Forward[j] = math.Abs(step - incoming*dt)
			d.Reverse[j] = math.Abs(step - outgoing*dt)
		}
		step := v.Rear - u.Rear
		d.Follow = math.Abs(step - outgoing*(q[i+1].T-q[i].T))
		if incoming > 0 && outgoing > 0 && u.Rear-w[3].Rear >= .1 && step >= .1 &&
			max(d.Forward[0], d.Forward[1], d.Reverse[0], d.Reverse[1], d.Follow) <= policy.MaxError {
			s.Reason = "would_link"
		}
		return s
	}
	return s
}
