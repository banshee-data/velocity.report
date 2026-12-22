package l5tracks

import (
	"math"
	"testing"
)

func TestTurnPassages(t *testing.T) {
	policy := TurnPolicy{MaxGap: .55, MaxError: .65, MinRadius: 3, MaxBend: 85}
	// A short fragment with a collapsed visible face. Only its three
	// earlier complete observations agree with the departure.
	a := passageFixture("a", 0, 0, 0)
	b := passageFixture("b", .8, 4, 0)
	for i := 3; i < len(a.Observed); i++ {
		a.Observed[i].Width = .4
	}
	b.Observed[0].VX = -100 // the birth velocity must not leak into the bridge
	tracks := []PassageFragment{a, b}
	edges := PassageLinks(tracks, 0, 0, 30)
	if len(edges) != 1 || edges[0].Decision != "weak_body" {
		t.Fatal(edges)
	}
	got := policy.TurnPassages(tracks, edges, false)
	if s := got[0].Shadow; s == nil || s.Method != "body" || s.Reason != "would_link" || edges[0].Shadow != nil {
		t.Fatal(got)
	}
	if policy.TurnPassages(tracks, got, true)[0].Shadow != got[0].Shadow {
		t.Fatal("replaced prior proposal")
	}
	for _, l := range []PassageLink{
		{From: "a", To: "other", Decision: "linked"},
		{From: "other", To: "b", Decision: "ambiguous"},
		{From: "a", To: "other", Shadow: &PassageShadow{Reason: "would_link"}},
	} {
		if policy.TurnPassages(tracks, append(edges, l), true)[0].Shadow.Reason != "competing" {
			t.Fatal(l)
		}
	}
	for _, l := range []PassageLink{
		{From: "a", To: "other", Decision: "outside_coast"},
		{From: "other", To: "b", Shadow: &PassageShadow{Reason: "weak_return_change"}},
		{From: "a", To: "unknown", Decision: "weak_body"},
	} {
		if policy.TurnPassages(tracks, append(edges, l), true)[0].Shadow.Reason != "would_link" {
			t.Fatal(l)
		}
	}
	a.End = .7
	if policy.checkTurn(a, b, true).Reason != "" {
		t.Fatal("outside coast")
	}
	a.End = 2
	a.Observed[2].Width = .4
	if policy.checkTurn(a, b, true).Reason != "body_support" {
		t.Fatal("only two boxes")
	}
	a.Observed[2].Width = 2
	b.Observed[0].Y = 1.5
	if policy.TurnPassages(tracks, edges, true)[0].Shadow.Reason != "motion" {
		t.Fatal("lateral jump")
	}
	a.Observed[0].T = -3
	if _, ok := supportedBody(a.Observed, true); ok {
		t.Fatal("stale body")
	}
}

func TestSignedCurvedPassages(t *testing.T) {
	policy := TurnPolicy{MaxGap: .55, MaxError: .65, MinRadius: 3, MaxBend: 85}
	for _, sign := range []float64{-1, 1} {
		a, b := passageFixture("a", 0, 0, 0), passageFixture("b", .8, 0, 0)
		for _, leg := range []PassageFragment{a, b} {
			for i, p := range leg.Observed {
				angle := (p.T - .75) * 1.2
				leg.Observed[i].X = 4 * math.Sin(angle)
				leg.Observed[i].Y = sign * 4 * (1 - math.Cos(angle))
			}
		}
		tracks := []PassageFragment{a, b}
		edges := PassageLinks(tracks, 0, 0, 30)
		if len(edges) != 1 || edges[0].Decision != "direction" {
			t.Fatal(edges)
		}
		if policy.TurnPassages(tracks, edges, false)[0].Shadow != nil {
			t.Fatal("body arm changed direction gate")
		}
		s := policy.TurnPassages(tracks, edges, true)[0].Shadow
		if s == nil || s.Reason != "would_link" || s.Method != "curve" || s.Bend*sign <= 0 || math.Abs(s.Radius-4) > .25 {
			t.Fatal(s)
		}
		tight := policy
		tight.MinRadius = 5
		if tight.checkTurn(a, b, true).Reason != "tight_curve" {
			t.Fatal("radius")
		}
		tight.MaxBend = 20
		if tight.checkTurn(a, b, true).Reason != "direction" || policy.checkTurn(a, b, false).Reason != "direction" {
			t.Fatal("bend")
		}
	}
}
