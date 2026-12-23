package l5tracks

import (
	"math"
	"testing"
)

func TestPartialVisibility(t *testing.T) {
	a, b := passageFixture("a", 0, 0, 0), passageFixture("b", .8, 5.5, 0)
	// A collapsing width defeats the full-track body test. The observed
	// positions shift forward one and a half metres at birth.
	for i := 3; i < len(a.Observed); i++ {
		a.Observed[i].Width = .5
	}
	tracks := []PassageFragment{a, b}
	edges := PassageLinks(tracks, 0, 0, 30)
	key := [2]string{"a", "b"}
	var window [10]VisibleSpan
	for i := range window {
		x := float64(i) * .5
		window[i] = VisibleSpan{Rear: x, Front: x + 4, Count: 100}
	}
	window[3].Front -= 1
	window[3].Count = 25
	p := TurnPolicy{MaxGap: .55, MaxError: .65, Face: &FacePolicy{MaxGap: .15, MinAlignment: .98, MaxDrift: .35}}
	if d := p.TurnPassages(tracks, edges, true)[0].Shadow; d == nil || d.Reason != "face_support" {
		t.Fatal(d)
	}
	p.Partial = &PartialPolicy{MinLoss: .5, MinGrowth: .75, Clearance: 3.5, Windows: map[[2]string][10]VisibleSpan{}}
	check := func(want string) *VisibilityCheck {
		t.Helper()
		l := p.TurnPassages(tracks, edges, true)[0]
		if l.Shadow == nil || l.Shadow.Reason != want || l.Shadow.Method != "partial" || l.Decision != "weak_body" || edges[0].Shadow != nil {
			t.Fatalf("wanted %s got %+v", want, l.Shadow)
		}
		return l.Shadow.Visibility
	}
	check("missing_support")
	badSide := window
	badSide[0].Side = 2
	p.Partial.Windows[key] = badSide
	check("missing_support")
	p.Partial.Windows[key] = window
	short := b
	short.Observed = append([]PassagePoint(nil), b.Observed...)
	short.Observed[5].X = a.Observed[4].X
	if p.comparePartial(tracks, a, short, PassageShadow{}).Reason != "missing_support" {
		t.Fatal("no axis")
	}
	v := check("would_link")
	if v.Loss != .75 || v.Growth != 1 || math.Max(v.Forward, v.Reverse) > 1e-6 || v.Step != .5 {
		t.Fatal(v)
	}
	// Return change without a stable next scan, a fully visible vehicle,
	// lateral scatter and sparse frames are all invalid evidence.
	for _, tt := range []struct {
		i     int
		field string
		value float64
		want  string
	}{
		{5, "rear", 7, "missing_support"}, {5, "rear", 4, "unstable_returns"},
		{2, "side", .5, "unstable_returns"}, {3, "count", 90, "no_collapse"},
		{4, "count", 12, "missing_support"}, {4, "rear", 1.5, "unstable_returns"},
	} {
		bad := window
		switch tt.field {
		case "rear":
			bad[tt.i].Rear = tt.value
		case "side":
			bad[tt.i].Side = tt.value
		case "count":
			bad[tt.i].Count = int(tt.value)
		}
		p.Partial.Windows[key] = bad
		check(tt.want)
	}
	p.Partial.Windows[key] = window
	b.Observed[5].T += .4
	check("missing_support")
	b.Observed[5].T = 1.3
	tracks = append(tracks, PassageFragment{ID: "z", End: 1.9, Observed: []PassagePoint{{T: .31}, {T: .7, X: 3.5, Y: 3}, {T: 1.8}}})
	if v = check("nearby_track"); v.Neighbour != "z" || v.Nearest != 3 {
		t.Fatal(v)
	}
	tracks[2].Observed[1].T = .71
	check("would_link")
	edges = append(edges, PassageLink{From: "a", To: "other", Decision: "ambiguous"})
	check("competing")
}
