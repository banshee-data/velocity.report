package l5tracks

import (
	"math"
	"slices"
	"testing"
)

func TestSurfaceContinuity(t *testing.T) {
	a, b := passageFixture("a", 0, 0, 0), passageFixture("b", .8, 5.5, 0)
	for i := 3; i < len(a.Observed); i++ {
		a.Observed[i].Width = .5
	}
	tracks := []PassageFragment{a, b}
	edges := PassageLinks(tracks, 0, 0, 30)
	key := [2]string{"a", "b"}
	policy := TurnPolicy{MaxGap: .55, MaxError: .65, Face: &FacePolicy{MaxGap: .15, MinAlignment: .98, MaxDrift: .35},
		Partial: &PartialPolicy{MinLoss: .5, MinGrowth: .75, Clearance: 3.5, Windows: map[[2]string][10]VisibleSpan{}}, Delayed: &DelayPolicy{MaxWait: 2}}
	f := &SurfacePolicy{Band: .25, MinPoints: 8, Width: .4, Height: .35, Incidence: .10}
	var p [10]PassagePoint
	copy(p[:4], a.Observed[4:])
	copy(p[4:], b.Observed[:6])
	var w [10]VisibleSpan
	for i := range w {
		x := .5 * float64(i)
		w[i] = VisibleSpan{Rear: x, Front: x + 4, Count: 100}
	}
	w[3].Front -= 1
	w[3].Count = 30
	w[4].Count = 25
	// The leading extent moves abruptly on the held-out scan.
	w[9].Front += .6
	populate := func() {
		for i, s := range w {
			w[i].Points = make([][3]float64, s.Count)
			for j := range w[i].Points {
				x := s.Rear
				if j >= s.Count/2 {
					x = s.Front
				}
				w[i].Points[j] = [3]float64{p[0].X + x, float64([4]int{0, 1, 2, 1}[j%4]), float64(j / 2 % 2)}
			}
		}
	}
	populate()
	policy.Partial.Windows[key] = w
	if got := policy.TurnPassages(tracks, edges, true)[0].Shadow; got == nil || got.Reason != "delayed_motion" {
		t.Fatal(got)
	}
	policy.Surface = f
	got := policy.TurnPassages(tracks, edges, true)[0]
	if got.Shadow == nil || got.Shadow.Method != "surface" || got.Shadow.Delay == nil || got.Shadow.Reason != "would_link" || got.Shadow.Surface.End != "rear" || math.Abs(got.Shadow.Surface.Errors.Reverse[1]) > 1e-6 || edges[0].Shadow != nil || got.Decision != "weak_body" {
		t.Fatal(got)
	}
	// Hold the approach fixed. Model a different vehicle moving at the
	// same speed beyond the gap, with a permanent longitudinal offset.
	// A constant displacement cancels in the local step error. It must
	// remain visible in both predictions across the break.
	for _, wait := range []int{1, 2} {
		for _, offset := range []float64{0, .75, 1.5} {
			original := w
			if wait == 2 {
				w[5].Count = 25
			}
			for i := 4; i < len(w); i++ {
				w[i].Rear += offset
				w[i].Front += offset
			}
			populate()
			policy.Partial.Windows[key] = w
			h := policy.TurnPassages(tracks, edges, true)[0].Shadow
			if h == nil || h.Delay == nil || h.Delay.Wait != wait || h.Surface == nil || h.Surface.Errors == nil || h.Surface.Errors.Follow > 1e-6 {
				t.Fatalf("missing delayed challenge wait=%d shift=%.2f: %+v", wait, offset, h)
			}
			want := "surface_motion"
			if offset == 0 {
				want = "would_link"
			}
			if h.Reason != want || math.Abs(h.Surface.Errors.Forward[0]-offset) > 1e-6 {
				t.Fatalf("wait=%d shift=%.2f got %+v", wait, offset, h)
			}
			t.Logf("fixed wait=%d offset=%.2f %s", wait, offset, h.Reason)
			rival := PassageFragment{ID: "other", End: 1.4, Observed: []PassagePoint{{T: b.Observed[1].T, X: 6, Y: 3}}}
			if v := policy.TurnPassages(append(tracks, rival), edges, true)[0].Shadow; v.Reason != "nearby_track" {
				t.Fatal(v)
			}
			w = original
		}
	}
	policy.Partial.Windows[key] = w

	prior := append(slices.Clone(edges), PassageLink{From: "a", To: "other", Decision: "ambiguous"})
	if s := policy.TurnPassages(tracks, prior, true)[0].Shadow; s.Reason != "competing" {
		t.Fatal(s)
	}
	check := func(p [10]PassagePoint, w [10]VisibleSpan, wait int, want string) {
		t.Helper()
		d, reason := policy.CompareSurface(p, w, wait)
		if reason != want {
			t.Fatalf("want %s got %s %+v", want, reason, d)
		}
	}
	check(p, w, 0, "surface_window")
	// A millimetre of scene rounding must not pull an extra return
	// across the 25 cm boundary of the full-precision VV band.
	rounded, exact := p, w
	for i := range p {
		exact[i].Centre = &[2]float64{p[i].X, p[i].Y}
		rounded[i].X += .002
	}
	exact[6].Points = slices.Clone(w[6].Points)
	exact[6].Points[50][0] = p[0].X + w[6].Rear + .251
	if d, reason := policy.CompareSurface(rounded, exact, 1); reason != "would_link" || d.Counts[3] != 50 {
		t.Fatalf("rounded origin changed support: %s %+v", reason, d)
	}
	bad := w
	bad[3].Points = make([][3]float64, bad[3].Count)
	check(p, bad, 1, "surface_support")
	bad = w
	bad[3].Points = nil
	check(p, bad, 1, "surface_missing")
	q := p
	q[4].X = -1
	check(q, w, 1, "surface_switch")
	q[4].X = 0
	check(q, w, 1, "surface_grazing")
	q[4].X = .01
	q[4].Y = 9
	check(q, w, 1, "surface_grazing")
	bad = w
	bad[6].Rear += 1
	check(p, bad, 1, "surface_support")
	for i := range w[6].Points {
		w[6].Points[i][1] += .6
	}
	check(p, w, 1, "surface_drift")
	// A translated pair can have perfect local motion and still be wrong.
	w[6].Rear += 1
	w[7].Rear += 1
	populate()
	check(p, w, 2, "surface_motion")
	for i := range p {
		p[i].X -= 30
	}
	w[3].Front += 1
	w[9].Front -= .6
	populate()
	check(p, w, 2, "would_link")
}
