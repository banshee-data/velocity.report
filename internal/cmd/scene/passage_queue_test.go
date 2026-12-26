package scene

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints/recorder"
)

type queueSite struct{ Dir, Frames string }
type queueRules struct {
	Hidden   []int  `json:"hidden_scans"`
	Surface  string `json:"surface_sha256"`
	Metadata string `json:"metadata_sha256"`
	Sites    map[string]queueSite
	Slow     float64 `json:"slow_mps"`
	Moving   float64 `json:"moving_mps"`
	Duration float64 `json:"slow_seconds"`
	Lookback float64 `json:"lookback_s"`
	Reach    float64 `json:"reach_s"`
	MinGap   float64 `json:"min_gap_m"`
	MaxGap   float64 `json:"max_gap_m"`
	Side     float64 `json:"max_side_m"`
	Cos      float64 `json:"min_cos"`
	Clear    float64 `json:"clear_m"`
	Returns  int     `json:"min_returns"`
	Step     float64 `json:"body_step_m"`
	Near     float64 `json:"overlap_m"`
	Overlap  float64 `json:"min_overlap"`
}

func queueFile(t *testing.T, path, digest string) []byte {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil || digest != "" && fmt.Sprintf("%x", sha256.Sum256(data)) != digest {
		t.Fatal("input mismatch", path, err)
	}
	return data
}

func queueConfig(t *testing.T) (queueRules, passageStudy) {
	const dir = "../../../config/experiments/passage/"
	var cfg queueRules
	if err := json.Unmarshal(queueFile(t, dir+"queue-controls.json", ""), &cfg); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(cfg.Hidden, []int{2, 0}) || len(cfg.Sites) == 0 || len(cfg.Surface) != 64 || len(cfg.Metadata) != 64 || cfg.Slow <= 0 || cfg.Moving <= cfg.Slow || cfg.Duration <= 0 || cfg.Reach <= 0 || cfg.Lookback <= cfg.Duration || cfg.MinGap <= 0 || cfg.MaxGap <= cfg.MinGap || cfg.Side <= 0 || cfg.Cos <= 0 || cfg.Cos > 1 || cfg.Clear <= 0 || cfg.Returns < 20 || cfg.Step <= 0 || cfg.Near <= 0 || cfg.Overlap <= 0 || cfg.Overlap > 1 {
		t.Fatal("bad queue control policy")
	}
	for _, site := range cfg.Sites {
		if !filepath.IsLocal(site.Dir) || len(site.Frames) != 64 {
			t.Fatal(site)
		}
	}
	queueFile(t, dir+"surface.json", cfg.Surface)
	study, err := loadPassageStudy(dir + "surface.json")
	if err != nil || study.Surface == nil {
		t.Fatal("missing arm", err)
	}
	return cfg, study
}

// Verify the exact set of consumed files, including the ordered VRLOG chunks.
func queueVerify(t *testing.T, root string, cfg queueRules, site queueSite) {
	expected := map[string]string{}
	for path, digest := range map[string]string{"metadata.sha": cfg.Metadata, filepath.Join(site.Dir, "frames.sha"): site.Frames} {
		for _, line := range strings.Split(strings.TrimSpace(string(queueFile(t, filepath.Join(root, path), digest))), "\n") {
			hash, file, ok := strings.Cut(line, "  ")
			if !ok || expected[file] != "" {
				t.Fatal("bad input manifest", path)
			}
			expected[file] = hash
		}
	}
	frames, err := filepath.Glob(filepath.Join(root, site.Dir, "frames", "chunk_*.pb"))
	if err != nil || len(frames) == 0 {
		t.Fatal("no frames", err)
	}
	for _, name := range []string{"header.json", "execution_config.json", "filter_record.ndjson.gz", "index.bin"} {
		frames = append(frames, filepath.Join(root, site.Dir, name))
	}
	for _, path := range frames {
		rel, err := filepath.Rel(root, path)
		if err != nil || expected[rel] == "" {
			t.Fatal("unpinned input", path)
		}
		f, err := os.Open(path)
		if err != nil {
			t.Fatal(err)
		}
		h := sha256.New()
		_, err = io.Copy(h, f)
		f.Close()
		if err != nil || fmt.Sprintf("%x", h.Sum(nil)) != expected[rel] {
			t.Fatal("changed input", path)
		}
		delete(expected, rel)
	}
	for file := range expected {
		if strings.HasPrefix(file, site.Dir+"/") {
			t.Fatal("missing input", file)
		}
	}
}

type queuePoint struct {
	l5tracks.PassagePoint
	Key      memberKey
	Rotation uint64
	Mean     [2]float64
}
type queueLeg []queuePoint

func (a queueLeg) states() []l5tracks.PassagePoint {
	points := make([]l5tracks.PassagePoint, len(a))
	for i := range a {
		points[i] = a[i].PassagePoint
	}
	return points
}

// Match each recorded box to its applied filter observation. Break a leg
// on any lost rotation. A prediction supplies neither support nor a label.
func queueTracks(t *testing.T, dir string) map[int64]queueLeg {
	type stepKey struct {
		time int64
		id   string
	}
	type hit struct {
		seq int64
		obs l5tracks.FilterObservation
	}
	hits := map[stepKey]hit{}
	_, err := recorder.ReadFilterRecord(dir, func(f l5tracks.FilterFrame) error {
		for _, s := range f.Steps {
			if s.Confirmed && s.Observed && s.Observation.Applied() && !s.UpdateRefused {
				k := stepKey{f.FrameUnixNanos, s.TrackID}
				if _, ok := hits[k]; ok {
					return fmt.Errorf("duplicate observation")
				}
				hits[k] = hit{s.CreationSequence, s.Observation}
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	r, err := recorder.NewReplayer(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	tracks := map[int64]queueLeg{}
	var origin int64
	rotations := 0
	for {
		f, err := r.ReadFrame()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		if f.FrameType == l9endpoints.FrameTypeBackground {
			continue
		}
		rotations++
		if origin == 0 {
			origin = f.TimestampNanos
		}
		if f.Tracks == nil {
			continue
		}
		for _, tr := range f.Tracks.Tracks {
			h, ok := hits[stepKey{f.TimestampNanos, tr.TrackID}]
			if !ok || tr.Misses != 0 {
				continue
			}
			p := l5tracks.PassagePoint{T: float64(f.TimestampNanos-origin) / 1e9, X: float64(tr.X), Y: float64(tr.Y), VX: float64(tr.VX), VY: float64(tr.VY), Length: float64(tr.BBoxLength), Width: float64(tr.BBoxWidth), Height: float64(tr.BBoxHeight), Class: tr.ObjectClass}
			if tr.BBoxCenterValid {
				p.Box = &l5tracks.PassageBox{X: float64(tr.BBoxCenterX), Y: float64(tr.BBoxCenterY), Yaw: float64(tr.BBoxHeadingRad)}
			}
			tracks[h.seq] = append(tracks[h.seq], queuePoint{p, memberKey{f.TimestampNanos, h.obs.ClusterID}, f.FrameID, [2]float64{float64(h.obs.X), float64(h.obs.Y)}})
		}
	}
	t.Log("rotations", rotations, "tracks", len(tracks))
	return tracks
}

// Use twelve approach and twelve departure scans, with either a direct
// cut or two held-out bridge scans. Select pairs without consulting any audit.
type queueCase struct {
	Follower, Leader int64
	A, B             queueLeg
	Slow             bool
	Gap, Side, Reach float64
}

func queueConsecutive(a, b queuePoint) bool {
	return b.Rotation == a.Rotation+1 && b.T > a.T && b.T-a.T <= .15
}

func (c queueRules) movedOff(p queueLeg, i int) bool {
	for j := i - 1; j >= 0 && p[i].T-p[j].T <= c.Lookback; j-- {
		if !queueConsecutive(p[j], p[j+1]) {
			break
		}
		for k := j; k < i; k++ {
			if math.Hypot(p[k].VX, p[k].VY) > c.Slow || math.Hypot(p[k].Mean[0]-p[j].Mean[0], p[k].Mean[1]-p[j].Mean[1]) > c.Slow*c.Duration {
				break
			}
			if p[k].T-p[j].T >= c.Duration {
				return true
			}
		}
	}
	return false
}

func (c queueRules) selectPairs(tracks map[int64]queueLeg) []queueCase {
	type candidate struct {
		seq   int64
		index int
		leg   queueLeg
		u, v  float64
	}
	byTime := map[int64][]candidate{}
	for seq, tr := range tracks {
		run := 0
		for i, p := range tr {
			if i == 0 || !queueConsecutive(tr[i-1], p) {
				run = 0
			}
			run++
			if run < 26 {
				continue
			}
			a := tr[i-25 : i+1]
			dx, dy := a[25].X-a[0].X, a[25].Y-a[0].Y
			d := math.Hypot(dx, dy)
			if math.Hypot(a[11].VX, a[11].VY) < c.Moving || d < c.Moving*(p.T-a[0].T) || !l5tracks.CarSized(a.states()) {
				continue
			}
			byTime[a[11].Key.Time] = append(byTime[a[11].Key.Time], candidate{seq, i - 14, a, dx / d, dy / d})
		}
	}
	var pairs []queueCase
	for _, group := range byTime {
		for _, a := range group {
			for _, b := range group {
				if a.seq == b.seq || a.u*b.u+a.v*b.v < c.Cos {
					continue
				}
				p, q := a.leg[11], b.leg[11]
				dx, dy := q.X-p.X, q.Y-p.Y
				gap, side := a.u*dx+a.v*dy, math.Abs(a.u*dy-a.v*dx)
				if gap < c.MinGap || gap > c.MaxGap || side > c.Side {
					continue
				}
				// Require the following body to visit the leader's actual position.
				tr := tracks[a.seq]
				for j := a.index + 1; j < len(tr) && tr[j].T-p.T <= c.Reach; j++ {
					if !queueConsecutive(tr[j-1], tr[j]) {
						break
					}
					if math.Hypot(tr[j].X-q.X, tr[j].Y-q.Y) > c.Side {
						continue
					}
					slow := c.movedOff(tr, a.index)
					pairs = append(pairs, queueCase{a.seq, b.seq, a.leg, b.leg, slow, gap, side, tr[j].T - p.T})
					break
				}
			}
		}
	}
	// Prioritise starts, then small gaps. Keep one cut per pair.
	slices.SortFunc(pairs, func(a, b queueCase) int {
		if a.Slow != b.Slow {
			if a.Slow {
				return -1
			}
			return 1
		}
		if a.Gap != b.Gap {
			if a.Gap < b.Gap {
				return -1
			}
			return 1
		}
		if a.Follower != b.Follower {
			return int(a.Follower - b.Follower)
		}
		if a.Leader != b.Leader {
			return int(a.Leader - b.Leader)
		}
		return int(a.A[11].Rotation) - int(b.A[11].Rotation)
	})
	seen := map[[2]int64]bool{}
	return slices.DeleteFunc(pairs, func(a queueCase) bool {
		k := [2]int64{min(a.Follower, a.Leader), max(a.Follower, a.Leader)}
		dup := seen[k]
		seen[k] = true
		return dup
	})
}

func queueMembers(t *testing.T, dir, out string, pairs []queueCase) surfaceIndex {
	type request struct {
		Time    int64      `json:"time_ns"`
		Cluster int64      `json:"cluster_id"`
		Mean    [2]float64 `json:"measurement"`
	}
	var rows []request
	seen := map[memberKey]bool{}
	for _, a := range pairs {
		for _, leg := range []queueLeg{a.A, a.B} {
			for _, p := range leg[8:20] {
				if seen[p.Key] {
					continue
				}
				rows = append(rows, request{p.Key.Time, p.Key.Cluster, p.Mean})
				seen[p.Key] = true
			}
		}
	}
	if len(rows) == 0 {
		return nil
	}
	input, err := json.Marshal(rows)
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(out, "members.ndjson")
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command("go", "run", "../../../scripts/lidar_track_defect_clusters.go", dir)
	cmd.Stdin = strings.NewReader(string(input))
	cmd.Stdout = f
	cmd.Stderr = os.Stderr
	err = cmd.Run()
	if closeErr := f.Close(); err != nil || closeErr != nil {
		t.Fatal(err, closeErr)
	}
	m, err := readSurfaceIndex(path)
	if err != nil || len(m) != len(rows) {
		t.Fatal("membership", err)
	}
	return m
}

// Symmetric nearest-neighbour support after translating each cloud by
// its own measured mean. Neither filter speeds nor a proposed join enter.
func queueOverlap(a, b [][3]float64, p, q [2]float64, near float64) float64 {
	n := 0
	for _, v := range a {
		x, y := v[0]-p[0]+q[0], v[1]-p[1]+q[1]
		for _, w := range b {
			dx, dy, dz := x-w[0], y-w[1], v[2]-w[2]
			if dx*dx+dy*dy+dz*dz <= near*near {
				n++
				break
			}
		}
	}
	return float64(n) / float64(len(a))
}

type queueLabel struct {
	Follower, Leader                           int64
	Slow                                       bool
	Rotation                                   uint64
	Gap, Side, Reach, Clearance, Overlap, Step float64
	MinCount                                   int
	Reason                                     string
}

func (c queueRules) verify(a queueCase, m surfaceIndex) queueLabel {
	l := queueLabel{Follower: a.Follower, Leader: a.Leader, Slow: a.Slow, Rotation: a.A[11].Rotation, Gap: a.Gap, Side: a.Side, Reach: a.Reach, Clearance: math.MaxFloat64, Overlap: 1, MinCount: math.MaxInt}
	dx, dy := a.A[19].Mean[0]-a.A[8].Mean[0], a.A[19].Mean[1]-a.A[8].Mean[1]
	d := math.Hypot(dx, dy)
	if d < 1 {
		l.Reason = "little_motion"
		return l
	}
	u, v := dx/d, dy/d
	for i := 8; i < 20; i++ {
		x, y := a.A[i], a.B[i]
		if x.Key.Time != y.Key.Time || x.Rotation != y.Rotation || x.Key == y.Key {
			l.Reason = "shared"
			return l
		}
		// Require a separated central 90% footprint on every scan,
		// including both hidden scans, and continuous support on both legs.
		limits := [2]float64{}
		for j, leg := range []queueLeg{a.A, a.B} {
			p := leg[i]
			hit := m[p.Key]
			pts := hit.points
			if hit.rotation != p.Rotation || len(pts) < c.Returns {
				l.Reason = "sparse"
				return l
			}
			l.MinCount = min(l.MinCount, len(pts))
			along := make([]float64, len(pts))
			var mx, my float64
			for k, r := range pts {
				along[k] = u*r[0] + v*r[1]
				mx += r[0]
				my += r[1]
			}
			if math.Hypot(mx/float64(len(pts))-p.Mean[0], my/float64(len(pts))-p.Mean[1]) > .001 {
				l.Reason = "mean"
				return l
			}
			slices.Sort(along)
			limits[j] = along[(len(pts)-1)*(19-18*j)/20]
			if i > 8 {
				prev := leg[i-1]
				if !queueConsecutive(prev, p) {
					l.Reason = "missing"
					return l
				}
				old := m[prev.Key].points
				l.Step = max(l.Step, math.Hypot(p.Mean[0]-prev.Mean[0], p.Mean[1]-prev.Mean[1]))
				l.Overlap = min(l.Overlap, queueOverlap(old, pts, prev.Mean, p.Mean, c.Near), queueOverlap(pts, old, p.Mean, prev.Mean, c.Near))
			}
		}
		l.Clearance = min(l.Clearance, limits[1]-limits[0])
	}
	switch {
	case l.Clearance < c.Clear:
		l.Reason = "clearance"
	case l.Step > c.Step:
		l.Reason = "jump"
	case l.Overlap < c.Overlap:
		l.Reason = "shape"
	default:
		l.Reason = "verified"
	}
	return l
}

func queueSpan(pts [][3]float64, origin l5tracks.PassagePoint, u, v float64) l5tracks.VisibleSpan {
	var x, y []float64
	for _, p := range pts {
		dx, dy := p[0]-origin.X, p[1]-origin.Y
		x = append(x, u*dx+v*dy)
		y = append(y, u*dy-v*dx)
	}
	slices.Sort(x)
	slices.Sort(y)
	n := len(x) - 1
	return l5tracks.VisibleSpan{Rear: x[n/20], Front: x[n*19/20], Side: y[n/2], Count: n + 1, Points: pts}
}

type queueScore struct {
	Kind                                string
	Mask, Hidden                        int
	Stage                               string
	Rival                               bool
	Base, Delayed, Surface, Direct      string
	Along, Across, Jitter, Gap, Latency float64
}

func queueDecision(l l5tracks.PassageLink) string {
	if l.Competitor != nil {
		return "competitor"
	}
	if l.Shadow != nil {
		return l.Shadow.Reason
	}
	return l.Decision
}

func scoreQueue(policy l5tracks.TurnPolicy, kind string, a, b queueLeg, m surfaceIndex, rival bool, mask, keep, hidden int) queueScore {
	p := a[:12].states()
	birth := 12 + hidden
	q := b[birth : birth+12].states()
	parts := []l5tracks.PassageFragment{{ID: "a", Observed: p, End: q[0].T}, {ID: "b", Observed: q, End: q[11].T}}
	last, first := p[11], q[0]
	dt := first.T - last.T
	dx, dy := last.X-p[8].X, last.Y-p[8].Y
	heading := math.Atan2(dy, dx)
	u, v := math.Cos(heading), math.Sin(heading)
	rx, ry := first.X-last.X-dt*last.VX, first.Y-last.Y-dt*last.VY
	row := queueScore{Kind: kind, Mask: mask, Hidden: hidden, Rival: rival, Along: rx*u + ry*v, Across: ry*u - rx*v, Gap: dt, Latency: q[5].T - first.T}
	for i := 1; i < 5; i++ {
		row.Jitter += math.Abs((q[i-1].X-2*q[i].X+q[i+1].X)*u+(q[i-1].Y-2*q[i].Y+q[i+1].Y)*v) / 4
	}
	edge := l5tracks.PassageLinks(parts, last.X, last.Y, 30)
	if rival {
		parts = append(parts, l5tracks.PassageFragment{ID: "rival", Observed: b[:12].states(), End: last.T})
	}
	var w [10]l5tracks.VisibleSpan
	var points [10]l5tracks.PassagePoint
	var counts [10]int
	dx, dy = q[5].X-p[8].X, q[5].Y-p[8].Y
	size := math.Hypot(dx, dy)
	for i, r := range append(slices.Clone(a[8:12]), b[birth:birth+6]...) {
		points[i] = r.PassagePoint
		pts := m[r.Key].points
		counts[i] = len(pts)
		if size >= 1 {
			w[i] = queueSpan(pts, p[8], dx/size, dy/size)
		}
	}
	if mask != 0 {
		var ok bool
		w, ok = maskProbe(points, w, keep, mask)
		if !ok {
			row.Direct, row.Base, row.Delayed, row.Surface = "unsupported", "unsupported", "unsupported", "unsupported"
			return row
		}
		for i := range w {
			counts[i] = w[i].Count
		}
	}
	key := [2]string{"a", "b"}
	f := *policy.Partial
	f.Windows = map[[2]string][10]l5tracks.VisibleSpan{key: w}
	policy.Partial = &f
	// Diagnostic only. Use the imposed delay, or one scan on untouched input.
	_, row.Direct = policy.CompareSurface(points, w, max(1, mask))
	row.Base, row.Delayed, row.Surface = "outside", "outside", "outside"
	if len(edge) != 1 || edge[0].From != "a" {
		return row
	}
	row.Base = edge[0].Decision
	prior := l5tracks.ShadowPassages(parts, edge, map[[2]string][10]int{key: counts})
	g := policy
	g.Surface = nil
	row.Delayed = queueDecision(g.TurnPassages(parts, prior, true)[0])
	h := policy.TurnPassages(parts, prior, true)[0]
	row.Surface = queueDecision(h)
	if h.Shadow != nil {
		row.Stage = h.Shadow.Method
	}
	return row
}

type queueRecord struct {
	Label  queueLabel
	Scores []queueScore
}

func queueWrite(t *testing.T, path string, data any) {
	t.Helper()
	raw, err := json.Marshal(data)
	if err != nil {
		t.Fatal(err)
	}
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		t.Fatal(err)
	}
	_, err = f.Write(raw)
	if closeErr := f.Close(); err != nil || closeErr != nil {
		t.Fatal(err, closeErr)
	}
	t.Log(filepath.Base(path), fmt.Sprintf("%x", sha256.Sum256(raw)))
}

// Label first. A second pass may score only the identical, frozen cohort.
func TestQueueStudy(t *testing.T) {
	cfg, study := queueConfig(t)
	policy := study.TurnPolicy
	root, name, out := os.Getenv("QUEUE_ROOT"), os.Getenv("QUEUE_SITE"), os.Getenv("QUEUE_OUT")
	if root == "" && name == "" && out == "" {
		t.Skip("requires private VRLOGs")
	}
	site, ok := cfg.Sites[name]
	if !ok || !filepath.IsAbs(root) || !filepath.IsAbs(out) {
		t.Fatal("invalid control input")
	}
	queueVerify(t, root, cfg, site)
	dir := filepath.Join(root, site.Dir)
	pairs := cfg.selectPairs(queueTracks(t, dir))
	if len(pairs) == 0 {
		t.Fatal("no shared paths")
	}
	if err := os.Mkdir(out, 0700); err != nil {
		t.Fatal(err)
	}
	members := queueMembers(t, dir, out, pairs)
	labels := make([]queueLabel, len(pairs))
	used := map[int64]bool{}
	reasons := map[string]int{}
	for i, pair := range pairs {
		l := cfg.verify(pair, members)
		if l.Reason == "verified" {
			if used[pair.Leader] || used[pair.Follower] {
				l.Reason = "reused"
			} else {
				used[pair.Leader], used[pair.Follower] = true, true
			}
		}
		labels[i] = l
		reasons[l.Reason]++
	}
	t.Log(name, "candidates", len(pairs), reasons)
	queueWrite(t, filepath.Join(out, "labels.json"), labels)
	pin := os.Getenv("QUEUE_LABELS")
	if pin == "" {
		return
	}
	queueFile(t, filepath.Join(out, "labels.json"), pin)
	var records []queueRecord
	for i, a := range pairs {
		if labels[i].Reason != "verified" {
			continue
		}
		var rows []queueScore
		for _, hidden := range cfg.Hidden {
			for mask := 0; mask <= policy.Delayed.MaxWait; mask++ {
				rows = append(rows, scoreQueue(policy, "same", a.A, a.A, members, false, mask, study.MaskReturns, hidden))
				for _, visible := range []bool{false, true} {
					rows = append(rows, scoreQueue(policy, "ahead", a.A, a.B, members, visible, mask, study.MaskReturns, hidden), scoreQueue(policy, "behind", a.B, a.A, members, visible, mask, study.MaskReturns, hidden))
				}
			}
		}
		records = append(records, queueRecord{labels[i], rows})
	}
	if len(records) == 0 {
		t.Fatal("no verified controls")
	}
	queueWrite(t, filepath.Join(out, "scores.json"), records)
}

func TestQueueControlEvidence(t *testing.T) {
	cfg, study := queueConfig(t)
	policy := study.TurnPolicy
	m := surfaceIndex{}
	tracks := map[int64]queueLeg{}
	for id := int64(1); id <= 2; id++ {
		for i := 0; i < 60; i++ {
			x := float64(max(0, i-10))*.5 + float64(id-1)*5
			point := l5tracks.PassagePoint{X: x, Y: 5, VX: 5, T: float64(i) / 10, Length: 4, Width: 2, Height: 1.5}
			if i < 16 {
				point.VX = 0
			}
			k := memberKey{int64(i), id}
			tracks[id] = append(tracks[id], queuePoint{point, k, uint64(i), [2]float64{x, 5}})
			var pts [][3]float64
			for j := 0; j < 40; j++ {
				pts = append(pts, [3]float64{x + float64(j%2)*3 - 1.5, 4 + float64(j/2%2)*2, float64(j / 4 % 2)})
			}
			m[k] = memberSet{uint64(i), pts}
		}
	}
	pairs := cfg.selectPairs(tracks)
	if len(pairs) != 1 || !pairs[0].Slow || pairs[0].Follower != 1 {
		t.Fatal("expected one moving queue")
	}
	a := pairs[0]
	if label := cfg.verify(a, m); label.Reason != "verified" {
		t.Fatal(label)
	}
	if score := scoreQueue(policy, "same", a.A, a.A, m, false, 0, study.MaskReturns, 2); score.Surface != "linked" && score.Surface != "would_link" {
		t.Fatal(score)
	}
	// The density gate must withhold a 300 ms gap. The very same
	// encounter, cut at adjacent scans, must exercise the surface test.
	for _, hidden := range cfg.Hidden {
		score := scoreQueue(policy, "same", a.A, a.A, m, false, 0, study.MaskReturns, hidden)
		expected := "would_link"
		if hidden == 2 {
			expected = "surface_window"
		}
		if score.Direct != expected || math.Abs(score.Gap-.1*float64(hidden+1)) > 1e-6 {
			t.Fatal(score)
		}
	}
	for _, v := range []bool{true, false} {
		if score := scoreQueue(policy, "ahead", a.A, a.B, m, v, 0, study.MaskReturns, 2); score.Surface == "linked" || score.Surface == "would_link" {
			t.Fatal(score)
		}
	}
	for _, wait := range []int{1, 2} {
		score := scoreQueue(policy, "ahead", a.A, a.B, m, false, wait, study.MaskReturns, 2)
		if score.Mask != wait || score.Direct == "unsupported" || score.Surface == "would_link" || score.Surface == "linked" {
			t.Fatal(score)
		}
	}
	saved := a.A[12]
	a.A[12] = a.B[12]
	if l := cfg.verify(a, m); l.Reason != "shared" {
		t.Fatal(l)
	}
	a.A[12] = saved
	delete(m, saved.Key)
	if l := cfg.verify(a, m); l.Reason != "sparse" {
		t.Fatal(l)
	}
	if queueConsecutive(a.A[11], a.A[13]) {
		t.Fatal("skipped rotation")
	}
}
