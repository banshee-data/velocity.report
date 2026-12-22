package l5tracks

import (
	"slices"
	"testing"
)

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

// A rival may be visible on more scans than the proposed identity. Both legs
// must have the same three boundary timestamps, but need not have adjacent
// observations at the same array indices.
func TestCompetingPassageSharedTimestamps(t *testing.T) {
	for _, tc := range []struct {
		name   string
		before bool
	}{
		{"approach", true},
		{"departure", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			a, b := passageFixture("a", 0, 0, 0), passageFixture("b", 1, 8, 0)
			var rival PassageFragment
			var missing int
			if tc.before {
				rival = passageFixture("rival", 0, 3, 0)
				a.Observed = slices.Delete(a.Observed, 6, 7)
				missing = 5 // a's boundary scans are .4, .5 and .7.
			} else {
				rival = passageFixture("rival", 1, 5, 0)
				b.Observed = slices.Delete(b.Observed, 1, 2)
				missing = 2 // b's boundary scans are 1, 1.2 and 1.3.
			}
			tracks := []PassageFragment{a, b, rival}
			got := passageCompetitor(tracks, a, b)
			if got == nil || got.ID != rival.ID || got.Side != tc.name {
				t.Fatalf("extra rival timestamp should not erase a veto: %+v", got)
			}
			// Removing a genuinely shared scan must still fail closed.
			rival.Observed = slices.Delete(rival.Observed, missing, missing+1)
			got = passageCompetitor([]PassageFragment{a, b, rival}, a, b)
			if got != nil {
				t.Fatalf("missing shared boundary timestamp must not produce a veto: %+v", got)
			}
		})
	}
}
