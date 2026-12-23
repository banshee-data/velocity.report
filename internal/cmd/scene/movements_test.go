package scene

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l8analytics"
	sceneexport "github.com/banshee-data/velocity.report/internal/scene"
)

func TestSceneMovements(t *testing.T) {
	part := filepath.Join(t.TempDir(), "part")
	if Main([]string{"export", "--vrlog", recordedVRLOG(t), "--out", part}) != 0 {
		t.Fatal("export")
	}
	if Main([]string{"movements", "--x", "0", "--y", "0", part}) != 0 {
		t.Fatal("audit")
	}
	for _, args := range [][]string{{"movements", part}, {"movements", "--x", "NaN", "--y", "0", part}, {"movements", "--x", "0", "--y", "0", "--radius", "-1", part}} {
		if Main(args) != 2 {
			t.Fatal(args)
		}
	}
	if Main([]string{"movements", "--help"}) != 0 || Main([]string{"movements", "--oops"}) != 2 {
		t.Fatal("usage")
	}
	if err := os.WriteFile(filepath.Join(part, "frames", "chunk_0000.ndjson.gz"), []byte("broken"), 0600); err != nil {
		t.Fatal(err)
	}
	if Main([]string{"movements", "--x", "0", "--y", "0", part}) != 1 {
		t.Fatal("accepted truncated scene")
	}
}

func TestMarinaMovements(t *testing.T) {
	part := os.Getenv("MARINA_MOVEMENT_PART")
	if part == "" {
		t.Skip("set MARINA_MOVEMENT_PART to the original, shadow, bumper or survey Marina tracks part")
	}
	var buf bytes.Buffer
	if movementsMain([]string{"--x", "7", "--y", "14", part}, &buf) != 0 {
		t.Fatal("audit")
	}
	var a struct {
		Header sceneexport.Header `json:"header"`
		l8analytics.MovementAudit
	}
	if err := json.Unmarshal(buf.Bytes(), &a); err != nil {
		t.Fatal(err)
	}
	if a.Header.Site != "marina-broderick" || a.Header.StartNs != "1788368604602530330" || len(a.Raw) != 1939 || len(a.Passages) != 1931 || a.CheckShortfall != 0 {
		t.Fatal("unexpected recording or coverage")
	}
	if a.Counts["car"]["left"] != 9 || a.Counts["car"]["right"] != 14 {
		t.Fatal(a.Counts)
	}
	// Compact IDs differ by replay. Check the capture window and both
	// source IDs were partial before the offline link.
	raw := map[string]string{}
	for _, m := range a.Raw {
		raw[m.IDs[0]] = m.Kind
	}
	handoff := map[string]float64{}
	for _, l := range a.Links {
		if l.Decision == "linked" {
			handoff[l.To] = l.At
		}
	}
	recovered := map[string]bool{}
	for _, m := range a.Passages {
		if len(m.IDs) == 1 || (m.Kind != "left" && m.Kind != "right") {
			continue
		}
		if len(m.IDs) != 2 || raw[m.IDs[0]] != "unknown" || raw[m.IDs[1]] != "unknown" {
			t.Fatal(m)
		}
		if m.Kind == "left" && math.Abs(handoff[m.IDs[1]]-26.024) < .01 && math.Abs(m.End-34.22) < .25 || m.Kind == "right" && math.Abs(handoff[m.IDs[1]]-117.624) < .01 && math.Abs(m.End-121.82) < .25 {
			recovered[m.Kind] = true
		}
	}
	if len(recovered) != 2 {
		t.Fatal(recovered)
	}
	t.Log(a.Counts)
	if a.Header.FrameStride == 1 {
		if a.Counts["car"]["straight"] != 225 || a.Counts["car"]["unknown"] != 42 {
			t.Fatal(a.Counts)
		}
		testLaterPasses(t, part, a.Header, a.Raw, 0)
		testLaterPasses(t, part, a.Header, a.Raw, 5)
	}
}

// Split each later intact turn in memory at closest approach. Mask two
// observations and retain a coasting tail. All other traffic remains present.
func testLaterPasses(t *testing.T, part string, h sceneexport.Header, raw []l8analytics.Movement, offset int) {
	data, err := os.ReadFile(filepath.Join(part, "index.json"))
	if err != nil {
		t.Fatal(err)
	}
	var index sceneexport.ChunkIndex
	if err = json.Unmarshal(data, &index); err != nil {
		t.Fatal(err)
	}
	tracks, err := movementTracks(part, h, index)
	if err != nil {
		t.Fatal(err)
	}
	j := l8analytics.Intersection{X: 7, Y: 14, Radius: 13}
	seen, recovered := 0, 0
	for i, m := range raw {
		if m.Start < 600 || (m.Kind != "left" && m.Kind != "right") {
			continue
		}
		seen++
		p := tracks[i].Observed
		closest := 0
		for n, r := range p {
			if math.Hypot(r.X-j.X, r.Y-j.Y) < math.Hypot(p[closest].X-j.X, p[closest].Y-j.Y) {
				closest = n
			}
		}
		closest += offset
		if closest < 2 || closest+2 >= len(p) {
			t.Fatal(m)
		}
		cut := slices.Clone(tracks)
		cut[i].Observed = p[:closest-1]
		cut[i].End = p[closest+1].T + .2
		cut = append(cut, l5tracks.PassageFragment{ID: "split", Observed: p[closest+1:], End: tracks[i].End})
		a := j.Audit(cut)
		status := "unresolved"
		for _, l := range a.Links {
			if l.To == "split" && l.From == m.IDs[0] {
				status = l.Decision
			}
		}
		for _, x := range a.Passages {
			if slices.Contains(x.IDs, "split") && len(x.IDs) > 1 {
				if !slices.Equal(x.IDs, []string{m.IDs[0], "split"}) || x.Kind != m.Kind {
					t.Fatalf("wrong recovery %+v", x)
				}
				recovered++
				status = "recovered"
			}
		}
		t.Log(m.IDs[0], p[closest].T, m.Kind, status)
	}
	t.Logf("later split controls %d/%d", recovered, seen)
	if seen != 9 || recovered != seen {
		t.Fatal(seen)
	}
}

func TestMovementReader(t *testing.T) {
	dir := t.TempDir()
	j := l8analytics.Intersection{Radius: 13}
	invalid := func() {
		t.Helper()
		if err := movementReport(dir, j, io.Discard, "", "", l5tracks.TurnPolicy{}, ""); err == nil {
			t.Fatal("partial report accepted")
		}
	}
	invalid()
	write := func(name, body string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0600); err != nil {
			t.Fatal(err)
		}
	}
	write("header.json", "{")
	write("index.json", "{}")
	invalid()
	write("header.json", "{}")
	invalid()
	h := sceneexport.Header{FrameCount: 2}
	index := sceneexport.ChunkIndex{Chunks: []sceneexport.ChunkEntry{{Frames: 2, EndUs: 100000}}}
	path := filepath.Join(dir, "frames", "chunk_0000.ndjson.gz")
	testChunk := func(body string) ([]l5tracks.PassageFragment, error) {
		t.Helper()
		if body != "" {
			var buf bytes.Buffer
			w := gzip.NewWriter(&buf)
			if _, err := w.Write([]byte(body)); err != nil {
				t.Fatal(err)
			}
			if err := w.Close(); err != nil {
				t.Fatal(err)
			}
			write("frames/chunk_0000.ndjson.gz", buf.String())
		}
		return movementTracks(dir, h, index)
	}
	if _, err := testChunk(""); !os.IsNotExist(errors.Unwrap(err)) {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Dir(path), 0700); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{`{"t":0}`, `{"t":1}{"t":100000}`, `{"t":0,"tr":[{"id":"a"},{"id":"a"}]}`, `{"t":0}{"t":0}`} {
		if _, err := testChunk(bad); err == nil {
			t.Fatalf("accepted %q", bad)
		}
	}
	tracks, err := testChunk(`{"t":0,"tr":[{"id":"a","x":1}]}{"t":100000,"tr":[{"id":"a","x":2,"coasted":true}]}`)
	if err != nil || len(tracks) != 1 || len(tracks[0].Observed) != 1 || tracks[0].Observed[0].X != 1 || tracks[0].End != .1 {
		t.Fatal(tracks, err)
	}
	tracks, err = testChunk(`{"t":0,"tr":[{"id":"a","x":1,"bx":0,"by":2,"bh":3}]}{"t":100000,"tr":[{"id":"a","x":2,"bx":1}]}`)
	if err != nil || tracks[0].Observed[0].Box == nil || *tracks[0].Observed[0].Box != (l5tracks.PassageBox{X: 0, Y: 2, Yaw: 3}) || tracks[0].Observed[1].Box != nil {
		t.Fatal("missing or partial box", err)
	}
	h.FrameCount = 3
	if _, err = testChunk(""); err == nil {
		t.Fatal("header mismatch")
	}
	index.Chunks[0].ID = 1
	if _, err = testChunk(""); err == nil {
		t.Fatal("missing chunk")
	}
}

func TestVVSplitEvidence(t *testing.T) {
	h := sceneexport.Header{SourceVRLOGSHA256: strings.Repeat("a", 64), StartNs: "1", FrameStride: 1, TrailEstimator: "cv_kf_v1/online"}
	var samples []map[string]any
	tracks := []l5tracks.PassageFragment{{ID: "a"}, {ID: "b"}}
	for i := range 10 {
		k := 0
		if i >= 4 {
			k = 1
		}
		tracks[k].Observed = append(tracks[k].Observed, l5tracks.PassagePoint{T: float64(i) / 10, X: float64(i), Y: 1})
		samples = append(samples, map[string]any{"time": 1 + i*100000000, "source": tracks[k].ID, "x": i, "y": 1, "returns": 4, "reconstructed": i != 3})
	}
	data, err := json.Marshal(map[string]any{"recording": h.SourceVRLOGSHA256, "from": "a", "to": "b", "decision": "too_far", "evidence": map[string]any{"boundary": 4, "samples": samples}})
	if err != nil {
		t.Fatal(err)
	}
	raw := string(data)
	partial := &l5tracks.PartialPolicy{}
	sample := strings.Replace(raw, "too_far", "weak_body", 1)
	sample = strings.ReplaceAll(sample, `"returns":4`, `"support":{"rear":1,"front":5,"side":0},"returns":40`)
	sample = strings.ReplaceAll(sample, `"returns":40`, `"cluster":2,"rotation":11,"returns":40`)
	points := make([][3]float64, 40)
	index := surfaceIndex{
		{1, 2}:         {11, points},
		{100000001, 2}: {12, points},
		{200000001, 2}: {11, points[:39]},
		{300000001, 2}: {11, points},
	}
	w, err := readPassageWindows(strings.NewReader(sample), h, tracks, partial, index)
	spans := partial.Windows[[2]string{"a", "b"}]
	if spans[0].Centre == nil || len(spans[0].Points) != 40 || spans[1].Points != nil || spans[2].Points != nil || spans[3].Points != nil {
		t.Fatal("wrong cluster binding")
	}
	if err != nil || len(w) != 0 || spans[0].Count != 40 || spans[0].Front != 5 || spans[3].Count != 0 {
		t.Fatal("unverified membership", err, spans)
	}
	if _, err = readPassageWindows(strings.NewReader(sample+"\n"+sample), h, tracks, partial, nil); err == nil {
		t.Fatal("duplicate partial")
	}
	windows, err := readSplitWindows(strings.NewReader(raw), h, tracks)
	if err != nil || windows[[2]string{"a", "b"}] != [10]int{4, 4, 4, 0, 4, 4, 4, 4, 4, 4} {
		t.Fatal(err, windows)
	}
	for _, bad := range []string{"{", raw + "\n" + raw, strings.Replace(raw, h.SourceVRLOGSHA256, "wrong", 1), strings.Replace(raw, "\"time\":1", "\"time\":9999", 1), strings.Replace(raw, "\"x\":0", "\"x\":2", 1), strings.Replace(raw, "\"source\":\"b\"", "\"source\":\"a\"", 1)} {
		if _, err := readSplitWindows(strings.NewReader(bad), h, tracks); err == nil {
			t.Fatal("accepted mismatched evidence", bad)
		}
	}
	h.FrameStride = 2
	if _, err := readSplitWindows(strings.NewReader(raw), h, tracks); err == nil {
		t.Fatal("stride")
	}
}

func TestShadowCommand(t *testing.T) {
	part := filepath.Join(t.TempDir(), "part")
	if exportMain([]string{"--vrlog", recordedVRLOG(t), "--out", part}) != 0 {
		t.Fatal("export")
	}
	path := filepath.Join(t.TempDir(), "case.ndjson")
	run := func() int {
		return movementsMain([]string{"--x", "0", "--y", "0", "--shadow-splits", path, part}, io.Discard)
	}
	if run() != 1 {
		t.Fatal("missing file")
	}
	if err := os.WriteFile(path, []byte("{"), 0600); err != nil || run() != 1 {
		t.Fatal("invalid file", err)
	}
	var h sceneexport.Header
	data, err := os.ReadFile(filepath.Join(part, "header.json"))
	if err != nil || json.Unmarshal(data, &h) != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(`{"decision":"linked","recording":"`+h.SourceVRLOGSHA256+`"}`), 0600); err != nil || run() != 0 {
		t.Fatal("shadow", err)
	}
	config := "../../../config/experiments/passage/study.json"
	for _, arm := range []string{"baseline", "recovery_competitor", "body", "curve", "face", "partial", "delayed", "surface", "bogus"} {
		manifest := config
		if arm == "face" || arm == "partial" || arm == "delayed" || arm == "surface" {
			manifest = "../../../config/experiments/passage/" + arm + ".json"
		}
		args := []string{"--x", "0", "--y", "0", "--passage-study", manifest, "--arm", arm}
		var out bytes.Buffer
		if arm != "baseline" {
			if movementsMain(append(args, part), io.Discard) != 2 {
				t.Fatal("accepted missing evidence")
			}
			args = append(args, "--shadow-splits", path)
		}
		if arm == "surface" {
			if movementsMain(append(args, part), io.Discard) != 2 {
				t.Fatal("missing surface witness")
			}
			args = append(args, "--surface-witness", path+".members")
			if movementsMain(append(args, part), io.Discard) != 1 {
				t.Fatal("missing witness file")
			}
			if err := os.WriteFile(path+".members", nil, 0600); err != nil {
				t.Fatal(err)
			}
		}
		code := movementsMain(append(args, part), &out)
		if arm == "bogus" {
			if code != 2 {
				t.Fatal(arm)
			}
			continue
		}
		var report movementEnvelope
		if code != 0 || json.Unmarshal(out.Bytes(), &report) != nil || report.Arm != arm {
			t.Fatal(arm, code)
		}
	}
	if movementsMain([]string{"--x", "0", "--y", "0", "--passage-study", part + "/missing", part}, io.Discard) != 1 {
		t.Fatal("missing policy")
	}
	for _, bad := range []string{"{}", "{", "{} {}", `{"face":{"max_gap_s":1.5}}`, `{"partial":{"min_return_loss":0.5}}`, `{"surface":{}}`} {
		if err := os.WriteFile(path, []byte(bad), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := loadPassageStudy(path); err == nil {
			t.Fatal("bad config")
		}
	}

}

func shadowControlTracks(t *testing.T) []l5tracks.PassageFragment {
	t.Helper()
	dir := os.Getenv("SHADOW_CONTROL_PART")
	if dir == "" {
		t.Skip("requires a full-rate survey tracks part")
	}
	var h sceneexport.Header
	var index sceneexport.ChunkIndex
	for file, dst := range map[string]any{"header.json": &h, "index.json": &index} {
		data, err := os.ReadFile(filepath.Join(dir, file))
		if err != nil || json.Unmarshal(data, dst) != nil {
			t.Fatal(file, err)
		}
	}
	tracks, err := movementTracks(dir, h, index)
	if err != nil || h.FrameStride != 1 {
		t.Fatal("expected full-rate tracks", err)
	}
	return tracks
}

// TestShadowCoexistence supplies an adverse synthetic loss cue to pairs
// which were actually observed together at both ends of the masked gap.
// Each side keeps its own measured positions, times and dimensions.
func TestShadowCoexistence(t *testing.T) {
	tracks := shadowControlTracks(t)
	visible, blocked := 0, 0
	n, failed, base, extra, masked := 0, 0, 0, 0, 0
	seen, original, added := map[[2]int]bool{}, map[[2]int]bool{}, map[[2]int]bool{}
	visitCoexisting(tracks, func(k, r, i, j int) {
		track := tracks[k]
		p, q := track.Observed, tracks[r].Observed
		key := [2]int{k, r}
		legs := []l5tracks.PassageFragment{
			{ID: "a", Observed: p[i-11 : i+1], End: p[i+5].T},
			{ID: "b", Observed: q[j+5 : j+17], End: q[j+16].T},
		}
		links := l5tracks.PassageLinks(legs, 0, 0, 30)
		if len(links) != 1 || links[0].From != "a" || links[0].Decision == "weak_body" {
			return
		}
		seen[key] = true
		n++
		if links[0].Decision == "linked" {
			base++
			original[key] = true
			// Compare a blind cut with a cut retaining the other vehicle's
			// observed approach as a separate, expired identity. Never
			// supply its future observations or a truth label to the rule.
			blind := l5tracks.ShadowPassages(legs, links, nil)
			if blind[0].Competitor != nil {
				t.Fatal("invented competitor")
			}
			if j >= 2 {
				prefix := l5tracks.PassageFragment{ID: "c", Observed: q[max(0, j-11) : j+1], End: q[j].T}
				context := append(legs, prefix)
				with := l5tracks.ShadowPassages(context, links, nil)
				visible++
				if with[0].Competitor != nil {
					blocked++
				}
			}
		}
		if links[0].Decision != "too_far" {
			return
		}
		failed++
		out := l5tracks.ShadowPassages(legs, links, map[[2]string][10]int{{"a", "b"}: {100, 75, 50, 20, 10, 20, 30, 40, 50, 60}})
		// Stress the early motion check even if the first footprint
		// also looks partial. Preserve the original survey geometry.
		legs[1].Observed = slices.Clone(legs[1].Observed)
		legs[1].Observed[0].Width *= .25
		altered := l5tracks.ShadowPassages(legs, links, map[[2]string][10]int{{"a", "b"}: {100, 75, 50, 20, 10, 20, 30, 40, 50, 60}})
		if altered[0].Shadow != nil && altered[0].Shadow.Reason == "would_link" {
			t.Log("masked collision", track.ID, tracks[r].ID, p[i].T)
			masked++
		}
		if out[0].Shadow.Reason == "would_link" {
			t.Log("false join", track.ID, tracks[r].ID, p[i].T)
			extra++
			added[key] = true
		}
	})
	t.Logf("distinct pairs %d original %d added %d", len(seen), len(original), len(added))
	t.Logf("control windows %d distance failures %d baseline links %d added links %d", n, failed, base, extra)
	t.Log("masked links", masked)
	t.Logf("visible %d blocked %d", visible, blocked)
	if failed == 0 || extra != 0 || masked != 0 {
		t.Fatal("no eligible controls or new false joins")
	}
}

// Cut intact observed turning tracks at each eligible position. The
// reference is continuity of the original ID, not a physical truth label.
func TestShadowTurnContinuations(t *testing.T) {
	tracks := shadowControlTracks(t)
	var j l8analytics.Intersection
	if _, err := fmt.Sscan(os.Getenv("SHADOW_JUNCTION"), &j.X, &j.Y, &j.Radius); err != nil || j.Radius <= 0 {
		t.Fatal("set SHADOW_JUNCTION to x y radius")
	}
	total, links, lost, turns, eligible := 0, 0, 0, 0, 0
	seen := map[string]bool{}
	visitTurnCuts(j, tracks, func(id string, nearby, parts []l5tracks.PassageFragment, edges []l5tracks.PassageLink) {
		total++
		if _, ok := seen[id]; !ok {
			turns++
			seen[id] = false
		}
		if len(edges) != 1 || edges[0].Decision != "linked" {
			return
		}
		if !seen[id] {
			eligible++
			seen[id] = true
		}
		links++
		out := l5tracks.ShadowPassages(append(nearby, parts...), edges, nil)
		if c := out[0].Competitor; c != nil {
			lost++
			t.Log("turn veto", id, edges[0].At, *c)
		}
	})
	t.Logf("turns %d eligible %d cuts %d linked %d withheld %d", turns, eligible, total, links, lost)
	if links == 0 || lost != 0 {
		t.Fatal("no accepted turn controls or a lost continuation")
	}
}

func visitCoexisting(tracks []l5tracks.PassageFragment, visit func(k, r, i, j int)) {
	type sample struct{ track, index int }
	byTime := map[float64][]sample{}
	for k, a := range tracks {
		for i, p := range a.Observed {
			if p.Class == "car" && math.Hypot(p.X, p.Y) < 60 {
				byTime[p.T] = append(byTime[p.T], sample{k, i})
			}
		}
	}
	for k, track := range tracks {
		p := track.Observed
		for i := 11; i+5 < len(p); i++ {
			if p[i].Class != "car" || p[i+5].T-p[i].T > .6 {
				continue
			}
			for _, r := range byTime[p[i].T] {
				q, j := tracks[r.track].Observed, r.index

				if k == r.track || j+16 >= len(q) || q[j+5].T != p[i+5].T {
					continue
				}
				separate := true
				for m := 0; m <= 5; m++ {
					if p[i+m].T != q[j+m].T || math.Hypot(p[i+m].X-q[j+m].X, p[i+m].Y-q[j+m].Y) < 2.5 {
						separate = false
					}
				}
				if !separate {
					continue
				}
				visit(k, r.track, i, j)
			}
		}
	}
}

func visitTurnCuts(j l8analytics.Intersection, tracks []l5tracks.PassageFragment, visit func(string, []l5tracks.PassageFragment, []l5tracks.PassageFragment, []l5tracks.PassageLink)) {
	audit := j.Audit(tracks)
	byID := map[string]int{}
	for i, track := range tracks {
		byID[track.ID] = i
	}
	for _, m := range audit.Passages {
		if len(m.IDs) != 1 || m.Cohort != "car" || (m.Kind != "left" && m.Kind != "right") {
			continue
		}

		k := byID[m.IDs[0]]
		p := tracks[k].Observed

		var nearby []l5tracks.PassageFragment
		for n, track := range tracks {
			if k != n && len(track.Observed) > 0 && track.End >= p[0].T && track.Observed[0].T <= p[len(p)-1].T {
				nearby = append(nearby, track)
			}
		}
		for i := 5; i+6 < len(p); i++ {
			for step := 1; step <= 5 && i+step+6 <= len(p); step++ {
				b := i + step
				if p[b].T-p[i].T > .6 || math.Hypot(p[i].X-j.X, p[i].Y-j.Y) > j.Radius {
					continue
				}

				parts := []l5tracks.PassageFragment{{ID: "cut-a", Observed: p[:i+1], End: p[b].T}, {ID: "cut-b", Observed: p[b:], End: tracks[k].End}}
				edges := l5tracks.PassageLinks(parts, j.X, j.Y, j.Radius)
				visit(m.IDs[0], nearby, parts, edges)
			}
		}
	}
}
