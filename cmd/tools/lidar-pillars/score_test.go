package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l8analytics"
	"github.com/banshee-data/velocity.report/internal/lidar/perframeeval"
	"github.com/banshee-data/velocity.report/internal/lidar/perframeeval/evalfixture"
)

func kirkham(t *testing.T) recipe {
	t.Helper()
	const root = "../../../"
	raw, err := os.ReadFile(root + "config/experiments/pointpillars/kirk0.json")
	if err != nil {
		t.Fatal(err)
	}
	r, err := parseRecipe(raw)
	if err != nil {
		t.Fatal(err)
	}
	r.Tuning = root + r.Tuning
	if err = checkFile(r.Tuning, r.TuningSHA); err != nil {
		t.Fatal(err)
	}
	return r
}

func proposal() detection {
	return detection{[]float32{-3, 10, -1, 4, 2, 1.5, -0.4}, []float64{.8, .02, .03}, 73}
}

func TestProposalGeometry(t *testing.T) {
	r := kirkham(t)
	f := frame{key: key{4, 555, "xyzi"}, Count: 100}
	o := output{f.key, []detection{proposal()}, 1}
	c, err := o.clusters(r, f)
	if err != nil {
		t.Fatal(err)
	}
	b := c[0].OBB
	if c[0].TSUnixNanos != 555 || c[0].PointsCount != 73 || b.CenterX != -3 || b.CenterY != 10 || b.CenterZ != -1 || b.Length != 4 || b.Width != 2 || b.Height != 1.5 || b.HeadingRad != -.4 {
		t.Fatal(c[0], b)
	}
	for name, edit := range map[string]func(*output){
		"wrong payload":     func(o *output) { o.SHA = "other" },
		"wrong time":        func(o *output) { o.NS++ },
		"wrong order":       func(o *output) { o.Index++ },
		"missing inference": func(o *output) { o.Boxes = nil },
		"malformed box":     func(o *output) { o.Boxes[0].Box = []float32{1, 2} },
		"support":           func(o *output) { o.Boxes[0].Support = 101 },
		"negative extent":   func(o *output) { o.Boxes[0].Box[3] = -1 },
		"below threshold":   func(o *output) { o.Boxes[0].Scores[0] = 0 },
		"invalid class":     func(o *output) { o.Boxes[0].Scores = []float64{1} },
	} {
		t.Run(name, func(t *testing.T) {
			o := output{f.key, []detection{proposal()}, 1}
			edit(&o)
			if _, err := o.clusters(r, f); err == nil {
				t.Fatal("accepted invalid proposal")
			}
		})
	}
}

func TestReplayRefusesIncompletePair(t *testing.T) {
	r := kirkham(t)
	r.Rotations, r.First = 1, 0
	header := map[string]string{"recipe": r.Digest, "weights": r.Detector.Weights}
	f := frame{key: key{0, 100, "points"}, Count: 20, Scored: true}
	encoded := func(rows ...any) []byte {
		var b bytes.Buffer
		enc := json.NewEncoder(&b)
		for _, v := range rows {
			if err := enc.Encode(v); err != nil {
				t.Fatal(err)
			}
		}
		return b.Bytes()
	}
	o := output{f.key, []detection{}, 1}
	input := func(d []byte, ns int64) (*trial, error) {
		return replay(r, []int64{ns}, bytes.NewReader(encoded(header, f)), bytes.NewReader(d), l5tracks.NewTracker(l5tracks.TrackerConfig{}))
	}
	valid := encoded(header, o)
	if run, err := input(valid, 100); err != nil || run.empty != 1 {
		t.Fatalf("observed empty: %v %v", run, err)
	}
	if _, err := input(valid, 101); err == nil {
		t.Fatal("mismatched reference clock")
	}
	for _, bad := range [][]byte{encoded(header), encoded(header, o, o), encoded(map[string]string{}, o), append(valid, '{')} {
		if _, err := input(bad, 100); err == nil {
			t.Fatal("accepted invalid cache")
		}
	}
}

func TestSharedSpeedSteps(t *testing.T) {
	ref := &perframeeval.Reference{ObjectClasses: map[string]string{"x": "car"}, Episodes: []perframeeval.EpisodeReference{
		{Frames: []int64{1, 2, 3, 4, 5}, Series: []l8analytics.TrackSeries{{ID: "x", Points: []l8analytics.SeriesPoint{
			{TimestampNanos: 1}, {TimestampNanos: 2}, {TimestampNanos: 3}, {TimestampNanos: 4}, {TimestampNanos: 5}}}}}}}
	a, d := matched{}, matched{}
	for i := int64(1); i <= 5; i++ {
		a[i] = map[string]sample{"x": {Sequence: 3, VX: float32(i)}}
		d[i] = map[string]sample{"x": {Sequence: 8, VY: 2 * float32(i), Class: "car"}}
	}
	delete(d, 3)
	d[5]["x"] = sample{Sequence: 9, VY: 100, Class: "cyclist"}
	b := paired(ref, a, d)["car"]
	if b.Reviewed != 5 || b.Both != 4 || b.Steps != 1 || b.A.RMS != 1 || b.D.RMS != 2 || b.Predicted["cyclist"] != 1 {
		t.Fatalf("gap or identity change treated as a measurement: %+v", b)
	}
}

func TestScoreOnReviewedFixture(t *testing.T) {
	r := kirkham(t)
	dir := t.TempDir()
	f, err := evalfixture.Write(dir)
	if err != nil {
		t.Fatal(err)
	}
	split, err := os.ReadFile(f.SplitManifestPath)
	if err != nil {
		t.Fatal(err)
	}
	r.SplitSHA, r.Split, r.Ignore = digest(split), evalfixture.SplitTuning, nil
	const warm = 6
	r.Rotations, r.First = warm+evalfixture.Samples, warm
	var a, d bytes.Buffer
	native, learned := json.NewEncoder(&a), json.NewEncoder(&d)
	if err = native.Encode(map[string]string{"recipe": r.Digest}); err != nil {
		t.Fatal(err)
	}
	if err = learned.Encode(map[string]string{"recipe": r.Digest, "weights": r.Detector.Weights}); err != nil {
		t.Fatal(err)
	}
	for i := -warm; i < evalfixture.Samples; i++ {
		k := key{i + warm, evalfixture.SampleTime(i), "points"}
		rows := []sample{{Sequence: 1, X: float32(i), Y: 10, VX: 10}}
		if err = native.Encode(frame{k, 100, i >= 0, rows}); err != nil {
			t.Fatal(err)
		}
		p := proposal()
		p.Box[0] = float32(i)
		boxes := []detection{p}
		if i == 4 {
			boxes = []detection{}
		}
		if err = learned.Encode(output{k, boxes, 1}); err != nil {
			t.Fatal(err)
		}
	}
	if err = os.Mkdir(filepath.Join(dir, "native"), 0700); err != nil {
		t.Fatal(err)
	}
	for name, data := range map[string][]byte{"frames.jsonl": a.Bytes(), "detections.jsonl": d.Bytes(), "native/tracking_baseline.json": []byte(`{"steadiness":{}}`)} {
		if err = os.WriteFile(filepath.Join(dir, name), data, 0600); err != nil {
			t.Fatal(err)
		}
	}
	if err = score(r, dir, f.PackDir, f.SplitManifestPath); err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(filepath.Join(dir, "comparison", "scores.json"))
	if err != nil {
		t.Fatal(err)
	}
	var report struct {
		Native, Pillars perframeeval.ArmResult
		Paired          map[string]breakdown
	}
	if err = json.Unmarshal(raw, &report); err != nil {
		t.Fatal(err)
	}
	b := report.Paired["all"]
	if report.Native.Total.CLEARMOT.FN != 0 || report.Pillars.Total.CLEARMOT.FN != 1 || b.Predicted["car"] != b.Pillars || b.Pillars != evalfixture.Samples-1 || b.Steps != 7 || math.Abs(b.A.RMS) > 1e-6 {
		t.Fatalf("warmup, class attribution or gap handling: %+v, %+v", b, report.Pillars.Total.CLEARMOT)
	}
	r.Split = evalfixture.SplitHeldOut
	if err = score(r, dir, f.PackDir, f.SplitManifestPath); err == nil {
		t.Fatal("accepted held out split")
	}
}

func TestUnmaskedL2Bytes(t *testing.T) {
	var pts []l2frames.Point
	for _, angle := range []float64{0, 90} {
		x, y, z := l2frames.SphericalToCartesian(2, angle, 0)
		pts = append(pts, l2frames.Point{X: x, Y: y, Z: z, Intensity: 128})
	}
	data := xyzi([]byte{42}, pts)
	if len(data) != 32 {
		t.Fatal(len(data))
	}
	for i, want := range []float32{0, 2, 0, 128, 2, 0, 0, 128} {
		got := math.Float32frombits(binary.LittleEndian.Uint32(data[i*4:]))
		if math.Abs(float64(got-want)) > 1e-6 {
			t.Fatalf("field %d = %g", i, got)
		}
	}
}

func TestStrictRecipe(t *testing.T) {
	b, err := os.ReadFile("../../../config/experiments/pointpillars/kirk0.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range [][]byte{append(b, '{'), bytes.Replace(b, []byte("score_min"), []byte("threshold"), 1), bytes.Replace(b, []byte("0.3,"), []byte("1.4,"), 1)} {
		if _, err := parseRecipe(bad); err == nil {
			t.Fatal("accepted invalid recipe")
		}
	}
}
