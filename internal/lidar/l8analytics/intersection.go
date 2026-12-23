package l8analytics

import (
	"math"
	"slices"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
)

// Intersection is in the same right-handed local metre frame as the tracks.
// Radius separates the turning area from the approach and departure legs.
type Intersection struct{ X, Y, Radius float64 }

type Movement struct {
	IDs     []string `json:"ids"`
	Start   float64  `json:"start_s"`
	End     float64  `json:"end_s"`
	Cohort  string   `json:"cohort"`
	Kind    string   `json:"movement"`
	Degrees *float64 `json:"signed_degrees,omitempty"`
	Reason  string   `json:"reason,omitempty"`
}

type MovementAudit struct {
	ShadowPassages []Movement                `json:"shadow_passages,omitempty"`
	Links          []l5tracks.PassageLink    `json:"candidates"`
	Raw            []Movement                `json:"raw"`
	Passages       []Movement                `json:"passages"`
	Counts         map[string]map[string]int `json:"counts"`
	Checks         []Movement                `json:"spot_checks"`
	CheckShortfall int                       `json:"spot_check_shortfall"`
}

type observedPoint = l5tracks.PassagePoint

func cohort(p []observedPoint) string {
	cars, other := 0, 0
	for _, r := range p {
		switch r.Class {
		case "car":
			cars++
		case "", "dynamic", "unknown", "unclassified":
		default:
			other++
		}
	}
	if cars > other && cars >= 3 {
		return "car"
	}
	if l5tracks.CarSized(p) {
		if other > 0 {
			return "conflicting_class"
		}
		return "vehicle_like"
	}
	return "other"
}

func (j Intersection) rangeM(p observedPoint) float64 { return math.Hypot(p.X-j.X, p.Y-j.Y) }

// Find sustained motion outside the core on the same visit. The heading is
// over measured displacement, independent of speed source and of box yaw.
func (j Intersection) leg(p []observedPoint, edge, step int) (int, bool) {
	for i := edge + step; i >= 0 && i < len(p); i += step {
		if j.rangeM(p[i]) > 2.5*j.Radius {
			break
		}
		if (i-edge)*step >= 3 && j.rangeM(p[i])-j.rangeM(p[edge]) >= 4 {
			x, y := p[i].X-p[edge].X, p[i].Y-p[edge].Y
			// Reject a path tangential to the junction.
			if x*(p[i].X-j.X)+y*(p[i].Y-j.Y) >= .8*math.Hypot(x, y)*j.rangeM(p[i]) {
				return i, true
			}
		}
	}
	return edge, false
}

func (j Intersection) classify(ids []string, p []observedPoint) Movement {
	m := Movement{IDs: ids, Cohort: cohort(p), Kind: "unknown"}
	if len(p) == 0 {
		m.Reason = "no_observations"
		return m
	}
	m.Start, m.End = p[0].T, p[len(p)-1].T
	first, last := -1, -1
	for i, r := range p {
		if j.rangeM(r) <= j.Radius {
			if first < 0 {
				first = i
			}
			last = i
		}
	}
	if first < 0 {
		m.Reason = "outside"
		return m
	}
	if m.Cohort == "other" {
		m.Reason = "class"
		return m
	}
	if first == 0 || last == len(p)-1 {
		m.Reason = "partial"
		return m
	}
	// Estimate both headings beyond the core. A handoff at the boundary
	// cannot itself supply the measured displacement on either leg.
	ingress, egress := first-1, last+1
	a, entry := j.leg(p, ingress, -1)
	b, exit := j.leg(p, egress, 1)
	if !entry || !exit || last-first < 2 {
		m.Reason = "partial"
		return m
	}
	for i := a + 1; i <= b; i++ {
		dt := p[i].T - p[i-1].T
		if dt <= 0 || dt > .85 {
			m.Reason = "gap"
			return m
		}
		if i > first && i < last && j.rangeM(p[i]) > j.Radius+2 {
			m.Reason = "multiple_visits"
			return m
		}
	}
	ux, uy := p[ingress].X-p[a].X, p[ingress].Y-p[a].Y
	vx, vy := p[b].X-p[egress].X, p[b].Y-p[egress].Y
	angle := math.Atan2(ux*vy-uy*vx, ux*vx+uy*vy) * 180 / math.Pi
	m.Degrees = &angle
	switch {
	case math.Abs(angle) <= 25:
		m.Kind = "straight"
	case math.Abs(angle) >= 50 && math.Abs(angle) <= 135:
		m.Kind = "right"
		if angle > 0 {
			m.Kind = "left"
		}
	default:
		m.Reason = "ambiguous_angle"
	}
	return m
}

// Audit computes both raw and offline identities. No predicted points are
// inserted at a link. IDs and observation order are scoped to this part.
func (j Intersection) Audit(tracks []l5tracks.PassageFragment) MovementAudit {
	return j.auditLinks(tracks, l5tracks.PassageLinks(tracks, j.X, j.Y, j.Radius))
}

// ShadowAudit projects only the affected chains on a copy. Official
// movements, counts, selected checks and baseline decisions stay identical.
func (j Intersection) ShadowAudit(tracks []l5tracks.PassageFragment, windows map[[2]string][10]int) MovementAudit {
	a := j.Audit(tracks)
	a.Links = l5tracks.ShadowPassages(tracks, a.Links, windows)
	return j.project(tracks, a)
}

// TurnAudit keeps the baseline intact and evaluates an additional policy
// after the recovery and competitor checks.
func (j Intersection) TurnAudit(tracks []l5tracks.PassageFragment, windows map[[2]string][10]int, policy l5tracks.TurnPolicy, curves bool) MovementAudit {
	a := j.Audit(tracks)
	a.Links = policy.TurnPassages(tracks, l5tracks.ShadowPassages(tracks, a.Links, windows), curves)
	return j.project(tracks, a)
}

func (j Intersection) project(tracks []l5tracks.PassageFragment, a MovementAudit) MovementAudit {
	projected := slices.Clone(a.Links)
	changed := map[string]bool{}
	for i, l := range projected {
		if l.Competitor != nil {
			if l.Decision == "linked" {
				projected[i].Decision = "withheld"
				changed[l.From], changed[l.To] = true, true
			}
		} else if l.Shadow != nil && l.Shadow.Reason == "would_link" {
			projected[i].Decision = "linked"
			changed[l.To] = true
		}
	}
	if len(changed) > 0 {
		for _, m := range j.auditLinks(tracks, projected).Passages {
			if slices.ContainsFunc(m.IDs, func(id string) bool { return changed[id] }) {
				a.ShadowPassages = append(a.ShadowPassages, m)
			}
		}
	}
	return a
}

func (j Intersection) auditLinks(tracks []l5tracks.PassageFragment, links []l5tracks.PassageLink) MovementAudit {
	a := MovementAudit{Links: links, Counts: map[string]map[string]int{}}
	next, child := map[string]string{}, map[string]bool{}
	for _, l := range a.Links {
		if l.Decision == "linked" {
			next[l.From] = l.To
			child[l.To] = true
		}
	}
	byID := map[string][]observedPoint{}
	for _, t := range tracks {
		byID[t.ID] = t.Observed
		a.Raw = append(a.Raw, j.classify([]string{t.ID}, t.Observed))
	}
	for i, t := range tracks {
		if child[t.ID] {
			continue
		}
		m := a.Raw[i]
		if next[t.ID] != "" {
			var points []observedPoint
			var ids []string
			for id := t.ID; id != ""; id = next[id] {
				ids = append(ids, id)
				points = append(points, byID[id]...)
			}
			m = j.classify(ids, points)
		}
		a.Passages = append(a.Passages, m)
		if a.Counts[m.Cohort] == nil {
			a.Counts[m.Cohort] = map[string]int{}
		}
		a.Counts[m.Cohort][m.Kind]++
	}
	// Review every recovered identity plus a deterministic spread across
	// outcomes. A short recording must not silently count as five checks.
	seen := map[string]bool{}
	for _, m := range a.Passages {
		if len(m.IDs) > 1 {
			a.Checks = append(a.Checks, m)
			seen[m.IDs[0]] = true
		}
	}
	for _, kind := range []string{"left", "right", "straight", "unknown"} {
		for _, m := range a.Passages {
			if m.Kind == kind && m.Cohort == "car" && m.Reason != "outside" && !seen[m.IDs[0]] {
				a.Checks = append(a.Checks, m)
				seen[m.IDs[0]] = true
				break
			}
		}
	}
	const minimumChecks = 5
	for _, m := range a.Passages {
		if len(a.Checks) >= minimumChecks {
			break
		}
		if !seen[m.IDs[0]] && m.Cohort == "car" && m.Reason != "outside" {
			a.Checks = append(a.Checks, m)
		}
	}
	a.CheckShortfall = max(0, minimumChecks-len(a.Checks))
	return a
}
