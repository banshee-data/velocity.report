package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"math"
	"os"
	"path/filepath"
	"slices"
	"time"

	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/annotation"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l8analytics"
	"github.com/banshee-data/velocity.report/internal/lidar/perframeeval"
	"github.com/banshee-data/velocity.report/internal/version"
)

type detection struct {
	Box     []float32
	Scores  []float64
	Support int
}

type output struct {
	key
	Boxes   []detection
	Seconds float64
}

func (d detection) class() string {
	return []string{"car", "pedestrian", "cyclist"}[slices.Index(d.Scores, slices.Max(d.Scores))]
}

// The detector predicts a body centre once per rotation, not a return time.
// Keep velocity and class out of assignment and the Kalman update.
func (o output) clusters(r recipe, f frame) ([]l5tracks.WorldCluster, error) {
	if o.key != f.key || o.Boxes == nil || len(o.Boxes) > r.Detector.MaxBoxes || o.Seconds <= 0 {
		return nil, fmt.Errorf("missing, mismatched or invalid detector output for rotation %d", f.Index)
	}
	out := make([]l5tracks.WorldCluster, len(o.Boxes))
	for i, d := range o.Boxes {
		b := d.Box
		if len(b) != 7 || len(d.Scores) != 3 || slices.Min(d.Scores) < 0 || slices.Max(d.Scores) > 1 || slices.Max(d.Scores) < r.Detector.Score ||
			d.Support < 0 || d.Support > f.Count || slices.Min(b[3:6]) <= 0 || math.Abs(float64(b[6])) > math.Pi+1e-6 {
			return nil, fmt.Errorf("invalid proposal %d at rotation %d", i, f.Index)
		}
		out[i] = l5tracks.WorldCluster{ClusterID: int64(i + 1), SensorID: r.Sensor, TSUnixNanos: f.NS,
			CentroidX: b[0], CentroidY: b[1], CentroidZ: b[2], PointsCount: d.Support,
			BoundingBoxLength: b[3], BoundingBoxWidth: b[4], BoundingBoxHeight: b[5],
			OBB: &l4perception.OrientedBoundingBox{
				CenterX: b[0], CenterY: b[1], CenterZ: b[2], Length: b[3], Width: b[4], Height: b[5], HeadingRad: b[6],
			},
		}
	}
	return out, nil
}

func (s sample) speed() float32 { return (&l5tracks.TrackedObject{VX: s.VX, VY: s.VY}).Speed() }
func (s sample) id() string     { return fmt.Sprintf("seq-%06d", s.Sequence) }

type arm map[int64][]sample

type cacheInfo struct {
	Recipe     string `json:"recipe"`
	Git        string `json:"git,omitempty"`
	Weights    string `json:"weights,omitempty"`
	Worker     string `json:"worker,omitempty"`
	Torch      string `json:"torch,omitempty"`
	Pointcloud string `json:"pointcloud,omitempty"`
	Numpy      string `json:"numpy,omitempty"`
}

type trial struct {
	export, inference cacheInfo
	native, candidate arm
	steady            *l5tracks.SteadinessSummary
	seconds           []float64
	boxes, empty      int
}

func replay(r recipe, ref []int64, native, learned io.Reader, tracker *l5tracks.Tracker) (*trial, error) {
	a, b := json.NewDecoder(native), json.NewDecoder(learned)
	var export, model cacheInfo
	if a.Decode(&export) != nil || b.Decode(&model) != nil || export.Recipe != r.Digest || model.Recipe != r.Digest || model.Weights != r.Detector.Weights {
		return nil, fmt.Errorf("cache header differs from recipe")
	}
	if len(ref) != r.Rotations-r.First {
		return nil, fmt.Errorf("split must cover every scored rotation")
	}
	run := &trial{native: arm{}, candidate: arm{}, export: export, inference: model}
	var last int64
	for i := 0; i < r.Rotations; i++ {
		var f frame
		var o output
		if err := a.Decode(&f); err != nil {
			return nil, fmt.Errorf("rotation %d: %w", i, err)
		}
		if err := b.Decode(&o); err != nil {
			return nil, fmt.Errorf("detector rotation %d: %w", i, err)
		}
		if f.Index != i || f.NS <= last || f.Count <= 0 || f.SHA == "" || f.Scored != (i >= r.First) || (f.Scored && f.NS != ref[i-r.First]) {
			return nil, fmt.Errorf("invalid rotation %d or mismatched reference clock", i)
		}
		last = f.NS
		clusters, err := o.clusters(r, f)
		if err != nil {
			return nil, err
		}
		if i == r.First {
			tracker.BeginTrackingBaseline()
		}
		tracker.Update(clusters, time.Unix(0, f.NS))
		if !f.Scored {
			continue
		}
		run.seconds = append(run.seconds, o.Seconds)
		run.boxes += len(clusters)
		if len(clusters) == 0 {
			run.empty++
		}
		tracks := tracker.GetConfirmedTracks()
		// Keep labels only for a measured track's own associated proposal.
		byID := map[string]string{}
		for j, id := range tracker.GetLastAssociations() {
			if id != "" {
				byID[id] = o.Boxes[j].class()
			}
		}
		run.native[f.NS] = f.Native
		run.candidate[f.NS] = observations(tracks, byID)

	}
	if a.Decode(new(any)) != io.EOF || b.Decode(new(any)) != io.EOF {
		return nil, fmt.Errorf("trailing rotation data")
	}
	run.steady = tracker.GetWindowBaseline().Steadiness
	return run, nil
}

func score(r recipe, dir, pack, split string) error {
	if err := checkFile(split, r.SplitSHA); err != nil {
		return err
	}
	policy := annotation.DefaultReferencePolicy()
	policy.IgnoreObjects = r.Ignore
	ref, err := perframeeval.LoadReference(perframeeval.ReferenceOptions{PackDir: pack, SplitManifestPath: split, Split: r.Split, AllowTuningSplit: true, Policy: policy})
	if err != nil {
		return err
	}
	if ref.Identity.SplitRole != annotation.SplitRoleTuning || len(ref.Episodes) != 1 {
		return fmt.Errorf("requires one development episode")
	}
	tuning, err := config.LoadTuningConfig(r.Tuning)
	if err != nil {
		return err
	}
	if tuning.L5.CvKfV1 == nil {
		return fmt.Errorf("requires a CV-KF tracker")
	}
	cfg := l5tracks.TrackerConfigFromTuning(tuning.L5.CvKfV1)
	cfg.MeasurementSourceMode = l5tracks.MeasurementOBBCentreV1
	a, err := os.Open(filepath.Join(dir, "frames.jsonl"))
	if err != nil {
		return err
	}
	defer a.Close()
	b, err := os.Open(filepath.Join(dir, "detections.jsonl"))
	if err != nil {
		return err
	}
	defer b.Close()
	run, err := replay(r, ref.Episodes[0].Frames, a, b, l5tracks.NewTracker(cfg))
	if err != nil {
		return err
	}
	out := filepath.Join(dir, "comparison")
	if err = os.Mkdir(out, 0700); err != nil {
		return err
	}
	native, err := run.native.evaluate(ref, out, "native")
	if err != nil {
		return err
	}
	candidate, err := run.candidate.evaluate(ref, out, "pillars")
	if err != nil {
		return err
	}
	var baseline struct{ Steadiness *l5tracks.SteadinessSummary }
	raw, err := os.ReadFile(filepath.Join(dir, "native", "tracking_baseline.json"))
	if err != nil {
		return err
	}
	if err = json.Unmarshal(raw, &baseline); err != nil {
		return err
	}
	if baseline.Steadiness == nil {
		return fmt.Errorf("no native tracking baseline")
	}
	slices.Sort(run.seconds)
	report := map[string]any{
		"recipe": r.Digest, "scorer_git": version.GitSHA,
		"export": run.export, "inference": run.inference,
		"native": native.result, "pillars": candidate.result,
		"native_steadiness": baseline.Steadiness, "pillars_steadiness": run.steady,
		"paired":    paired(ref, native.matches, candidate.matches),
		"proposals": run.boxes, "empty_frames": run.empty,
		"inference_median_s": run.seconds[len(run.seconds)/2],
		"inference_p95_s":    run.seconds[len(run.seconds)*95/100],
	}
	data, err := json.MarshalIndent(report, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(out, "scores.json"), data, 0600)
}

type matched map[int64]map[string]sample // rotation time -> reviewed object -> measured track
type evaluation struct {
	result  perframeeval.ArmResult
	matches matched
}

func (a arm) evaluate(ref *perframeeval.Reference, dir, label string) (evaluation, error) {
	var e evaluation
	var hyp perframeeval.Hypothesis
	hyp.Identity = perframeeval.ArmIdentity{Label: label, Kind: perframeeval.ArmEstimates, Stage: "online", DeclaredBaseline: true, TrackKey: "creation_sequence"}
	// Same row format as lidar-box-eval for lidar_reference_speed.py.
	var csv bytes.Buffer
	fmt.Fprintln(&csv, "variant,track,t_ns,x,y,speed")
	byID := map[string]*l8analytics.TrackSeries{}
	ep := ref.Episodes[0]
	for _, ns := range ep.Frames {
		for _, s := range a[ns] {
			id := s.id()
			if byID[id] == nil {
				byID[id] = &l8analytics.TrackSeries{ID: id}
			}
			series := byID[id]
			if len(series.Points) > 0 && series.Points[len(series.Points)-1].TimestampNanos == ns {
				return e, fmt.Errorf("duplicate %s observation at %d", id, ns)
			}
			series.Points = append(series.Points, l8analytics.SeriesPoint{TimestampNanos: ns, X: s.X, Y: s.Y})
			hyp.Identity.Points++
			fmt.Fprintf(&csv, "published,%s,%d,%g,%g,%g\n", id, ns, s.X, s.Y, s.speed())
		}
	}
	for _, id := range slices.Sorted(maps.Keys(byID)) {
		hyp.Series = append(hyp.Series, *byID[id])
	}
	hyp.Identity.Tracks = len(hyp.Series)
	opts := perframeeval.DefaultScoreOptions()
	result, err := perframeeval.ScoreArm(ref, hyp, opts)
	if err != nil {
		return e, err
	}
	e.result = result
	// replay already checked exact clock equality with every reference frame.
	e.matches = matched{}
	for _, m := range l8analytics.MatchPerFrame(ep.Series, hyp.Series, opts.Gate) {
		rows := map[string]sample{}
		for _, s := range a[m.TimestampNanos] {
			rows[s.id()] = s
		}
		objects := map[string]sample{}
		for obj, track := range m.Matches {
			objects[obj] = rows[track]
		}
		e.matches[m.TimestampNanos] = objects
	}
	return e, os.WriteFile(filepath.Join(dir, label+".csv"), csv.Bytes(), 0600)
}
