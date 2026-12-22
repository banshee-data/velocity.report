package l5tracks

import (
	"slices"
	"testing"
)

func passageFixture(id string, t, x, y float64) PassageFragment {
	a := PassageFragment{ID: id, End: t + 2}
	for i := 0; i < 8; i++ {
		a.Observed = append(a.Observed, PassagePoint{T: t + float64(i)/10, X: x + float64(i)*.5, Y: y, VX: 5, Length: 4, Width: 2, Height: 1.4, Class: "car"})
	}
	return a
}

func TestPassageLinks(t *testing.T) {
	for _, tc := range []struct {
		name, want string
		change     func(*PassageFragment, *PassageFragment)
	}{
		{"new birth on visible face", "linked", func(a, b *PassageFragment) { b.Observed[0].Length = 1 }},
		{"overlap", "observed_overlap", func(a, b *PassageFragment) { b.Observed[0].T = .6 }},
		{"expired", "outside_coast", func(a, b *PassageFragment) { a.End = .7 }},
		{"weak body", "weak_body", func(a, b *PassageFragment) { b.Observed = b.Observed[:5] }},
		{"different height", "different_body", func(a, b *PassageFragment) {
			for i := range b.Observed {
				b.Observed[i].Height = 2.3
			}
		}},
		{"impossible reach", "too_far", func(a, b *PassageFragment) {
			for i := range b.Observed {
				b.Observed[i].X += 3
			}
		}},
		{"parallel lane", "direction", func(a, b *PassageFragment) {
			for i := range b.Observed {
				b.Observed[i].Y += 3
			}
		}},
		{"opposing", "direction", func(a, b *PassageFragment) {
			for i := range b.Observed {
				b.Observed[i].X -= float64(i)
			}
		}},
		{"stopped", "direction", func(a, b *PassageFragment) {
			for i := range b.Observed {
				b.Observed[i].X = 6
			}
		}},
		{"time hole", "direction", func(a, b *PassageFragment) {
			for i := 1; i < len(b.Observed); i++ {
				b.Observed[i].T += 2
			}
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			a, b := passageFixture("a", 0, 0, 0), passageFixture("b", .9, 6, 0)
			tc.change(&a, &b)
			before := slices.Clone(a.Observed)
			links := PassageLinks([]PassageFragment{b, a, {}, passageFixture("far", 20, 120, 1)}, 0, 0, 13)
			if len(links) != 1 || links[0].Decision != tc.want || links[0].From != "a" || links[0].To != "b" || !slices.Equal(before, a.Observed) {
				t.Fatalf("links: %+v", links)
			}
		})
	}
}

func TestPassageRejectsContestedBirths(t *testing.T) {
	a, b := passageFixture("a", 0, 0, 0), passageFixture("b", .9, 6, 0)
	for _, c := range []PassageFragment{passageFixture("c", .9, 6, .5), passageFixture("c", 0, 0, .5)} {
		n := 0
		for _, link := range PassageLinks([]PassageFragment{a, b, c}, 0, 0, 13) {
			if link.Decision == "linked" {
				t.Fatal(link)
			}
			if link.Decision == "ambiguous" {
				n++
			}
		}
		if n != 2 {
			t.Fatal(n)
		}
	}
}

func TestPassageLocalDimensions(t *testing.T) {
	a := passageFixture("a", 0, 0, 0)
	b := passageFixture("b", .9, 4.5, 0)
	// At distance the departing body looks lower. At the break it agrees.
	for i := 1; i <= 12; i++ {
		p := b.Observed[7]
		p.X += float64(i)
		p.T += 1 + float64(i)/10
		p.Height = .9
		b.Observed = append(b.Observed, p)
	}
	check := func(want string) {
		t.Helper()
		if got := passageDecision(a, b, .2); got != want {
			t.Fatalf("got %s want %s", got, want)
		}
	}
	check("linked")
	for i := 0; i < 8; i++ {
		b.Observed[i].Height = .9
	}
	check("different_body")
	b.Observed = b.Observed[4:]
	check("different_body")
}

func TestPassageBodySupport(t *testing.T) {
	a := passageFixture("a", 0, 0, 0)
	b := passageFixture("b", .9, 4.5, 0)
	if !CarSized(a.Observed) || CarSized(nil) {
		t.Fatal("support")
	}
	for i := range b.Observed {
		b.Observed[i].Width = .5
	}
	if passageDecision(a, b, .2) != "weak_body" {
		t.Fatal("linked narrow track")
	}
	for i := range b.Observed {
		b.Observed[i].Width = 2
		b.Observed[i].Height = .9
		if i >= 4 {
			b.Observed[i].T += 2
		}
	}
	if passageDecision(a, b, .2) != "different_body" {
		t.Fatal("sparse local comparison")
	}
}
