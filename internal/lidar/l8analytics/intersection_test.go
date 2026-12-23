package l8analytics

import (
	"math"
	"reflect"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
)

func movementFixture(id string, angle, rotation float64) l5tracks.PassageFragment {
	var p []observedPoint
	for i := -24; i <= 24; i++ {
		a := rotation
		if i > 0 {
			a += angle
		}
		s, c := math.Sincos(a * math.Pi / 180)
		p = append(p, observedPoint{T: float64(i+24) / 10, X: 7 + float64(i)*c, Y: 14 + float64(i)*s, Length: 4, Width: 2, Height: 1.5, Class: "car"})
	}
	return l5tracks.PassageFragment{ID: id, Observed: p, End: 5}
}

func TestIntersectionMovement(t *testing.T) {
	j := Intersection{7, 14, 13}
	for _, tc := range []struct {
		angle float64
		kind  string
	}{{0, "straight"}, {18, "straight"}, {90, "left"}, {-75, "right"}, {36, "unknown"}, {180, "unknown"}} {
		for _, rotation := range []float64{0, 112, 179, -173} {
			a := movementFixture("a", tc.angle, rotation)
			m := j.classify([]string{"a"}, a.Observed)
			if m.Kind != tc.kind || m.Degrees == nil || math.Abs(math.Abs(*m.Degrees)-math.Abs(tc.angle)) > 1e-6 {
				t.Fatalf("%g at %g: %+v", tc.angle, rotation, m)
			}
		}
	}
}

func TestIntersectionAbstains(t *testing.T) {
	j := Intersection{7, 14, 13}
	for _, tc := range []struct {
		reason string
		change func([]observedPoint) []observedPoint
	}{
		{"no_observations", func(p []observedPoint) []observedPoint { return nil }},
		{"outside", func(p []observedPoint) []observedPoint { return p[:6] }},
		{"partial", func(p []observedPoint) []observedPoint { return p[:25] }},
		{"partial", func(p []observedPoint) []observedPoint { return p[10:] }},
		{"gap", func(p []observedPoint) []observedPoint { return append(p[:20], p[31:]...) }},
		{"multiple_visits", func(p []observedPoint) []observedPoint { p[24].X = 40; return p }},
		{"class", func(p []observedPoint) []observedPoint {
			for i := range p {
				p[i].Class = "cyclist"
				p[i].Width = .6
			}
			return p
		}},
	} {
		p := tc.change(movementFixture("a", 90, 12).Observed)
		if m := j.classify(nil, p); m.Kind != "unknown" || m.Reason != tc.reason {
			t.Errorf("want %s got %+v", tc.reason, m)
		}
	}
	for class, want := range map[string]string{"dynamic": "vehicle_like", "pedestrian": "conflicting_class"} {
		p := movementFixture("a", 90, 0).Observed
		for i := range p {
			p[i].Class = class
		}
		if m := j.classify(nil, p); m.Cohort != want || m.Kind != "left" {
			t.Fatal(m)
		}
	}
}

func TestTurnHandoffAndReview(t *testing.T) {
	j := Intersection{7, 14, 13}
	for _, angle := range []float64{-90, 90} {
		p := movementFixture("a", angle, 37).Observed
		a := l5tracks.PassageFragment{ID: "a", End: 2.4, Observed: p[:15]}
		b := l5tracks.PassageFragment{ID: "b", End: 5, Observed: p[17:]}
		report := j.Audit([]l5tracks.PassageFragment{b, a})
		if len(report.Raw) != 2 || report.Raw[0].Kind != "unknown" || report.Raw[1].Kind != "unknown" || len(report.Passages) != 1 || len(report.Checks) != 1 || report.CheckShortfall != 4 {
			t.Fatal(report)
		}
		m := report.Passages[0]
		if m.IDs[0] != "a" || m.IDs[1] != "b" || math.Abs(*m.Degrees-angle) > .01 || report.Counts["car"][m.Kind] != 1 {
			t.Fatal(m)
		}
	}
	// A single-class site still needs five distinct checks.
	var tracks []l5tracks.PassageFragment
	for _, id := range []string{"a", "b", "c", "d", "e", "f"} {
		tracks = append(tracks, movementFixture(id, 0, 0))
	}
	report := j.Audit(tracks)
	if report.CheckShortfall != 0 || len(report.Checks) != 5 || report.Counts["car"]["straight"] != 6 {
		t.Fatal(report)
	}
}

func TestIntersectionRejectsRemoteLeg(t *testing.T) {
	j := Intersection{X: 7, Y: 14, Radius: 13}
	p := movementFixture("remote", 0, 0).Observed
	for i := range p[:10] {
		p[i].X -= 50
	}
	if m := j.classify(nil, p); m.Reason != "partial" {
		t.Fatal(m)
	}
}

func TestProjectedMovementsLeaveCountsAlone(t *testing.T) {
	j := Intersection{7, 14, 13}
	for _, angle := range []float64{0, -90, 90} {
		p := movementFixture("original", angle, 0).Observed
		p[16].Width = .5
		p[16].X += 1
		p[17].X += .5
		p[18].X -= .2
		tracks := []l5tracks.PassageFragment{
			{ID: "a", End: 2, Observed: p[:12]},
			{ID: "b", End: 5, Observed: p[16:]},
			movementFixture("peer", 0, 0),
		}
		original := j.Audit(tracks)
		a := j.ShadowAudit(tracks, map[[2]string][10]int{{"a", "b"}: {100, 80, 65, 20, 15, 20, 50, 65, 80, 100}})
		if len(a.ShadowPassages) != 1 || a.ShadowPassages[0].Kind != j.classify(nil, p).Kind || a.Links[0].Decision != "too_far" {
			t.Fatalf("expected original movement from projected fragments, got %+v", a)
		}
		for i := range a.Links {
			a.Links[i].Shadow = nil
		}
		a.ShadowPassages = nil
		if !reflect.DeepEqual(a, original) {
			t.Fatal("shadow changed official output")
		}
		if len(j.ShadowAudit(tracks, nil).ShadowPassages) != 0 {
			t.Fatal("missing evidence")
		}
	}
}

func TestCompetitorSeparatesOnlyShadowChain(t *testing.T) {
	j := Intersection{7, 14, 13}
	p := movementFixture("car", 90, 0).Observed
	rival := movementFixture("c", 0, 0)
	rival.Observed = rival.Observed[:12]
	rival.End = rival.Observed[11].T
	for i := range rival.Observed {
		rival.Observed[i].X += 3
		rival.Observed[i].VX = 2.5
	}
	tracks := []l5tracks.PassageFragment{
		{ID: "a", Observed: p[:12], End: 2}, {ID: "b", Observed: p[15:], End: 5}, rival,
	}
	base := j.Audit(tracks)
	shadow := j.ShadowAudit(tracks, nil)
	if len(shadow.ShadowPassages) != 2 || shadow.Counts["car"]["left"] != 1 {
		t.Fatalf("expected hypothetical split, got %+v", shadow)
	}
	for i, l := range shadow.Links {
		if l.From == "a" && l.To == "b" && (l.Competitor == nil || l.Competitor.ID != "c" || l.Decision != "linked") {
			t.Fatal(l)
		}
		shadow.Links[i].Competitor = nil
	}
	shadow.ShadowPassages = nil
	if !reflect.DeepEqual(base, shadow) {
		t.Fatal("changed baseline")
	}
}

func TestCompetitorCanVetoRecoveredLink(t *testing.T) {
	j := Intersection{7, 14, 13}
	p := movementFixture("original", 0, 0).Observed
	p[16].Width = .5
	p[16].X++
	p[17].X += .5
	p[18].X -= .2
	rival := movementFixture("c", 0, 0)
	rival.Observed = rival.Observed[:12]
	rival.End = rival.Observed[11].T
	for i := range rival.Observed {
		rival.Observed[i].X += 3
		rival.Observed[i].VX = 6
	}
	tracks := []l5tracks.PassageFragment{
		{ID: "a", Observed: p[:12], End: 2}, {ID: "b", Observed: p[16:], End: 5}, rival,
	}
	counts := map[[2]string][10]int{{"a", "b"}: {100, 80, 65, 20, 15, 20, 50, 65, 80, 100}}
	if len(j.ShadowAudit(tracks[:2], counts).ShadowPassages) != 1 {
		t.Fatal("control must recover")
	}
	audit := j.ShadowAudit(tracks, counts)
	for _, l := range audit.Links {
		if l.From == "a" && l.To == "b" && l.Decision == "too_far" && l.Shadow != nil && l.Shadow.Reason == "would_link" && l.Competitor != nil && l.Competitor.ID == "c" && len(audit.ShadowPassages) == 0 {
			return
		}
	}
	t.Fatal("rival must withhold only the projected link", audit.Links)
}

func TestTurnAuditPreservesOfficialPassage(t *testing.T) {
	j := Intersection{7, 14, 13}
	p := movementFixture("car", 90, 0).Observed
	for i := 3; i < 9; i++ {
		p[i].Width = .2
	}
	tracks := []l5tracks.PassageFragment{{ID: "a", Observed: p[:9], End: 1}, {ID: "b", Observed: p[9:], End: 5}}
	base := j.Audit(tracks)
	audit := j.TurnAudit(tracks, nil, l5tracks.TurnPolicy{MaxGap: .55, MaxError: .65, MinRadius: 3, MaxBend: 85}, true)
	if len(audit.ShadowPassages) != 1 || audit.ShadowPassages[0].Kind != "left" {
		t.Fatal(audit)
	}
	audit.ShadowPassages = nil
	audit.Links[0].Shadow = nil
	if !reflect.DeepEqual(audit, base) {
		t.Fatal("changed original decision")
	}
}
