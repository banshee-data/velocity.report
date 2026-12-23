package l5tracks

import (
	"math"
	"testing"
)

func TestDelayedRecovery(t *testing.T) {
	a, b := passageFixture("a", 0, 0, 0), passageFixture("b", .8, 5.5, 0)
	for i := 3; i < len(a.Observed); i++ {
		a.Observed[i].Width = .5
	}
	tracks := []PassageFragment{a, b}
	edges := PassageLinks(tracks, 0, 0, 30)
	key := [2]string{"a", "b"}
	var w [10]VisibleSpan
	for i := range w {
		x := float64(i) * .5
		w[i] = VisibleSpan{Rear: x, Front: x + 4, Count: 100}
	}
	w[3].Front -= 1
	w[3].Count = 30
	w[4].Count = 25
	p := TurnPolicy{MaxGap: .55, MaxError: .65, Face: &FacePolicy{MaxGap: .15, MinAlignment: .98, MaxDrift: .35},
		Partial: &PartialPolicy{MinLoss: .5, MinGrowth: .75, Clearance: 3.5, Windows: map[[2]string][10]VisibleSpan{}}}
	check := func(spans [10]VisibleSpan, method, want string) *DelayCheck {
		t.Helper()
		p.Partial.Windows[key] = spans
		got := p.TurnPassages(tracks, edges, true)[0]
		if got.Shadow == nil || got.Shadow.Method != method || got.Shadow.Reason != want || got.Decision != "weak_body" || edges[0].Shadow != nil {
			t.Fatalf("want %s/%s got %+v", method, want, got.Shadow)
		}
		return got.Shadow.Delay
	}
	check(w, "partial", "no_collapse")
	p.Delayed = &DelayPolicy{MaxWait: 2}
	if d := check(w, "delayed", "would_link"); d.Wait != 1 || math.Abs(d.Elapsed-.1) > 1e-6 {
		t.Fatal(d)
	}
	saved := b.Observed[2].T
	b.Observed[2].T += .07
	check(w, "delayed", "delayed_gap")
	b.Observed[2].T = saved
	slow := w
	slow[5].Count = 25
	if d := check(slow, "delayed", "would_link"); d.Wait != 2 {
		t.Fatal(d)
	}
	p.Delayed.MaxWait = 1
	check(slow, "delayed", "no_rebound_pair")
	p.Delayed.MaxWait = 2
	bad := slow
	bad[7].Count = 23
	check(bad, "delayed", "no_rebound_pair")
	bad = w
	bad[5].Rear += .9
	bad[5].Front += .9
	if d := check(bad, "delayed", "delayed_motion"); d.Wait != 1 || d.Forward[0] < .89 {
		t.Fatal("retried after failure", d)
	}
	bad = slow
	bad[6].Rear += 1.5
	bad[7].Rear += 1.5
	bad[6].Front += 1.5
	bad[7].Front += 1.5
	if d := check(bad, "delayed", "delayed_motion"); d.Follow > 1e-6 || d.Reverse[1] < 1.49 {
		t.Fatal("stable translated pair", d)
	}
	bad = w
	bad[9].Front += .6
	check(bad, "delayed", "delayed_motion")
	bad = w
	bad[4].Count = 8
	check(bad, "partial", "missing_support")
	bad = w
	bad[4].Count = 50
	check(bad, "partial", "would_link")
	bad[4].Front -= 1
	check(bad, "partial", "no_collapse")
	bad = w
	bad[5].Side = .4
	check(bad, "partial", "no_collapse")
	tracks = append(tracks, PassageFragment{ID: "c", End: 1.4, Observed: []PassagePoint{{T: b.Observed[1].T, X: 6, Y: 3}}})
	check(w, "partial", "nearby_track")
	tracks = tracks[:2]
	edges = append(edges, PassageLink{From: "a", To: "other", Decision: "ambiguous"})
	check(w, "delayed", "competing")
}
