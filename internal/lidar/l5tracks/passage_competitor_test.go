package l5tracks

import "testing"

func TestCompetingPassage(t *testing.T) {
	a, b := passageFixture("a", 0, 0, 0), passageFixture("b", 1, 8, 0)
	c := passageFixture("c", 0, 3, 0)
	check := func(want string, others ...PassageFragment) {
		t.Helper()
		tracks := append([]PassageFragment{a, b}, others...)
		got := passageCompetitor(tracks, a, b)
		if want == "" && got == nil {
			return
		}
		if got == nil || got.ID != want || got.Separation < 2.5 || got.gain() < 1 {
			t.Fatalf("want %q, got %+v", want, got)
		}
	}
	check("c", c)
	check("c", passageFixture("z", 0, 3, 0), c)
	check("c", c, passageFixture("z", 0, 3, 0))
	check("d", passageFixture("d", 1, 5, 0))
	check("", passageFixture("overlap", .5, 2, 0))
	check("", passageFixture("near", 0, 2, 0))
	check("", passageFixture("far", 0, 7, 0))
	check("", passageFixture("missing", .01, 3, 0))
	check("", passageFixture("late", .6, 3, 0))
	check("", passageFixture("lane", 0, 0, 3))
	c.Observed[7].VX = -5
	check("", c)
	c.Observed[6].Length = 1
	c.Observed[7].Length = 1
	check("", c)
	a.Observed[5].T -= .15
	check("", passageFixture("c", 0, 3, 0))
	a.Observed = a.Observed[:1]
	check("", c)
}
