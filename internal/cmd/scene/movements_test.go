package scene

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"io"
	"math"
	"os"
	"path/filepath"
	"slices"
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
		if err := movementReport(dir, j, io.Discard); err == nil {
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
	h.FrameCount = 3
	if _, err = testChunk(""); err == nil {
		t.Fatal("header mismatch")
	}
	index.Chunks[0].ID = 1
	if _, err = testChunk(""); err == nil {
		t.Fatal("missing chunk")
	}
}
