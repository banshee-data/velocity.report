package scene

import (
	"cmp"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
)

func TestSurfaceManifest(t *testing.T) {
	t.Setenv("PASSAGE_DELAYED", "1")
	t.Setenv("PASSAGE_SURFACE", "")
	a := readStudy(t)
	t.Setenv("PASSAGE_SURFACE", "1")
	b := readStudy(t)
	if b.Surface == nil || len(b.WitnessSHA) != 64 || b.MaskReturns != 20 || !slices.Equal(b.Arms, append(a.Arms, "surface")) {
		t.Fatal("missing surface arm")
	}
	b.Surface = nil
	b.MaskReturns = 0
	b.WitnessSHA = ""
	b.Arms = a.Arms
	left, _ := json.Marshal(a)
	right, _ := json.Marshal(b)
	if !slices.Equal(left, right) {
		t.Fatal("surface changed earlier arms or pins")
	}
}

func witnessPath(t *testing.T, study passageStudy, suffix string) string {
	t.Helper()
	root := os.Getenv("PASSAGE_WITNESSES")
	if !filepath.IsAbs(root) {
		t.Fatal("need absolute PASSAGE_WITNESSES")
	}
	data, err := os.ReadFile(filepath.Join(root, "sha256"))
	if err != nil || fmt.Sprintf("%x", sha256.Sum256(data)) != study.WitnessSHA {
		t.Fatal("witness manifest mismatch", err)
	}
	name := os.Getenv("PASSAGE_SITE") + suffix
	if suffix != "" {
		name = "probes/" + name
	}
	for _, line := range strings.Split(string(data), "\n") {
		hash, file, ok := strings.Cut(line, "  ")
		if !ok || !(file == name || suffix == "" && (file == name+"-members.ndjson" || file == name+"-counts.ndjson")) {
			continue
		}
		path := filepath.Join(root, file)
		bytes, err := os.ReadFile(path)
		if err != nil || fmt.Sprintf("%x", sha256.Sum256(bytes)) != hash {
			t.Fatal("witness file mismatch", err)
		}
		return path
	}
	t.Fatal("missing witness", name)
	return ""
}

type probePoint struct {
	T, X, Y float64
	ID      string
	Time    int64
	C       int64
}

func probeMembers(t *testing.T, study passageStudy, probes []visibilityProbe, rows [][]l5tracks.VisibleSpan) {
	t.Helper()
	members, err := readSurfaceIndex(witnessPath(t, study, "-l4.ndjson"))
	if err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(witnessPath(t, study, "-p.json"))
	var keys []struct {
		From, To      string
		Before, After []probePoint
	}
	if err != nil || json.Unmarshal(data, &keys) != nil || len(keys) != len(probes) {
		t.Fatal("missing control assignments")
	}
	for i, r := range probes {
		k := keys[i]
		if k.From != r.From || k.To != r.To || len(k.Before) != len(r.Before) || len(k.After) != len(r.After) || len(rows[i]) != 10 {
			t.Fatal("control order changed")
		}
		obs := append(slices.Clone(k.Before[len(k.Before)-4:]), k.After[:6]...)
		leg := probeWindow(r)
		for j, p := range obs {
			if p.T != leg[j].T || p.X != leg[j].X || p.Y != leg[j].Y || p.ID == "" || (p.ID == obs[0].ID) != (j < 4) || j >= 4 && p.ID != obs[4].ID {
				t.Fatal("unbound negative leg")
			}
			set, ok := members[memberKey{p.Time, p.C}]
			if !ok || len(set.points) != rows[i][j].Count {
				t.Fatal("negative membership mismatch", r.From, r.To, j)
			}
			rows[i][j].Points = set.points
		}
	}
}

func probeWindow(r visibilityProbe) (p [10]l5tracks.PassagePoint) {
	copy(p[:4], r.Before[len(r.Before)-4:])
	copy(p[4:], r.After[:6])
	return
}

// Remove returns without moving one. At the approach cut keep the
// central strip nearest the measured centre. Thin the first one or two
// departure clusters across their entire extent. Never substitute a point.
func maskProbe(p [10]l5tracks.PassagePoint, w [10]l5tracks.VisibleSpan, n, wait int) ([10]l5tracks.VisibleSpan, bool) {
	for _, s := range w {
		if len(s.Points) < n {
			return w, false
		}
	}
	u, v := p[9].X-p[0].X, p[9].Y-p[0].Y
	length := math.Hypot(u, v)
	if length < 1 {
		return w, false
	}
	u, v = u/length, v/length
	along := func(m [3]float64) float64 { return (m[0]-p[0].X)*u + (m[1]-p[0].Y)*v }
	for i := 3; i < 4+wait; i++ {
		points := slices.Clone(w[i].Points)
		rank := func(m [3]float64) float64 {
			if i == 3 {
				return math.Abs(along(m) - ((p[3].X-p[0].X)*u + (p[3].Y-p[0].Y)*v))
			}
			return along(m)
		}
		slices.SortStableFunc(points, func(a, b [3]float64) int { return cmp.Compare(rank(a), rank(b)) })
		picked := make([][3]float64, n)
		var x, y []float64
		for k := range picked {
			j := k
			if i != 3 {
				j = k * (len(points) - 1) / (n - 1)
			}
			m := points[j]
			picked[k] = m
			x = append(x, along(m))
			y = append(y, u*(m[1]-p[0].Y)-v*(m[0]-p[0].X))
		}
		slices.Sort(x)
		slices.Sort(y)
		w[i] = l5tracks.VisibleSpan{Count: n, Rear: x[(n-1)/20], Front: x[(n-1)*19/20], Side: y[(n-1)/2], Points: picked}
	}
	return w, true
}

func delayedControls(t *testing.T, policy l5tracks.TurnPolicy, r visibilityProbe, parts []l5tracks.PassageFragment, rival l5tracks.PassageFragment, n int) {
	key := [2]string{"a", "b"}
	p := probeWindow(r)
	for _, wait := range []int{1, 2} {
		w, ok := maskProbe(p, policy.Partial.Windows[key], n, wait)
		if !ok {
			t.Logf("mask %s/%s %.6f %d insufficient", r.From, r.To, r.After[0].T, wait)
			continue
		}
		partial := *policy.Partial
		partial.Windows = map[[2]string][10]l5tracks.VisibleSpan{key: w}
		q := policy
		q.Partial = &partial
		// Separately challenge the surface measurement with a known delay.
		// This bypasses upstream checks and never counts as an accepted link.
		_, isolated := q.CompareSurface(p, w, wait)
		low, high := w[0].Side, w[0].Side
		for _, s := range w {
			low, high = min(low, s.Side), max(high, s.Side)
		}
		k := 4 + wait
		t.Logf("masked support %s/%s wait=%d before=%d birth=%d pair=%d,%d lateral=%.3f", r.From, r.To, wait, w[3].Count, w[4].Count, w[k].Count, w[k+1].Count, high-low)
		for _, tracks := range [][]l5tracks.PassageFragment{parts, append(parts, rival)} {
			edges := l5tracks.PassageLinks(parts, 0, 0, 30)
			prior := l5tracks.ShadowPassages(tracks, edges, nil)
			base := q
			base.Surface = nil
			g := base.TurnPassages(tracks, prior, true)[0]
			h := q.TurnPassages(tracks, prior, true)[0]
			t.Logf("mask %s/%s %.6f %d rival=%t isolated=%s G=%s H=%s", r.From, r.To, r.After[0].T, wait, len(tracks) > 2, isolated, g.Shadow.Reason, h.Shadow.Reason)
			if h.Shadow.Reason == "would_link" && h.Competitor == nil {
				t.Error("masked adverse link", r.From, r.To)
			}
		}
	}
}
