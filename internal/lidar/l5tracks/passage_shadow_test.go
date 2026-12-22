package l5tracks

import (
	"slices"
	"testing"
)

func TestShadowPassages(t *testing.T) {
	fixture := func() (PassageFragment, PassageFragment) {
		a, b := passageFixture("a", 0, 0, 0), passageFixture("b", 1.3, 7.8, 0)
		p := a.Observed[7]
		p.T = .8
		p.X = 4
		p.VX = 0
		a.Observed = append(a.Observed, p)
		b.Observed[0].X = 8.2
		b.Observed[0].Width = 0.5
		b.Observed[1].X = 8.2
		b.Observed[2].X = 8.6
		return a, b
	}
	counts := [10]int{100, 75, 50, 30, 10, 17, 26, 30, 28, 27}
	run := func(a, b PassageFragment, c [10]int, want string, extra ...PassageFragment) {
		t.Helper()
		tracks := append([]PassageFragment{a, b}, extra...)
		links := PassageLinks(tracks, 0, 0, 13)
		before := slices.Clone(links)
		shadow := ShadowPassages(tracks, links, map[[2]string][10]int{{"a", "b"}: c})
		for i, l := range shadow {
			if links[i] != before[i] || links[i].Decision != l.Decision {
				t.Fatalf("mutated baseline %+v", l)
			}
			if l.From == "a" && l.To == "b" {
				if want == "" && l.Shadow == nil {
					return
				}
				if l.Shadow == nil || l.Shadow.Reason != want {
					t.Fatalf("want %q, got %+v (%s)", want, l.Shadow, l.Decision)
				}
				return
			}
		}
		t.Fatal("fixture did not reach screen")
	}
	if ShadowPassages(nil, []PassageLink{{Decision: "too_far"}}, nil)[0].Shadow != nil {
		t.Fatal("unknown IDs")
	}
	a, b := fixture()
	run(a, b, counts, "would_link")
	a, b = fixture()
	b.Observed[0].Width = 2
	run(a, b, counts, "full_birth")
	a, b = fixture()
	b.Observed[2].X = 8.9
	run(a, b, counts, "no_face_shift")
	a, b = fixture()
	b.Observed[3].X = b.Observed[5].X
	run(a, b, counts, "unstable_motion")
	a, b = fixture()
	weak := counts
	weak[3] = 31
	run(a, b, weak, "weak_return_change")
	weak = counts
	weak[4] = 11
	run(a, b, weak, "weak_return_change")
	weak[6] = 0
	run(a, b, weak, "missing_evidence")
	rival := b
	rival.ID = "other"
	run(a, b, counts, "competing", rival)
	run(a, b, counts, "competing", passageFixture("already", 1.3, 6, 0))
	rival = a
	rival.ID = "earlier"
	run(a, b, counts, "competing", rival)
	a.End = .9
	run(a, b, counts, "")
	a, b = fixture()
	for i := range b.Observed {
		b.Observed[i].X = 9 - float64(i)*.5
	}
	run(a, b, counts, "direction")
	a, b = fixture()
	a.Observed[1].T = a.Observed[0].T
	run(a, b, counts, "sparse")
	a, b = fixture()
	for i := range b.Observed {
		b.Observed[i].Height = 2
	}
	run(a, b, counts, "different_body")
	a, b = fixture()
	for i := 0; i < 6; i++ {
		a.Observed[i].X = 0
	}
	run(a, b, counts, "unstable_motion")
	a, b = fixture()
	for i := range b.Observed {
		b.Observed[i].Y = 2.2
	}
	run(a, b, counts, "off_path")
	a, b = fixture()
	for i := range b.Observed {
		b.Observed[i].X += 3
	}
	b.Observed[0].X = 9.8
	run(a, b, counts, "off_path")
}
