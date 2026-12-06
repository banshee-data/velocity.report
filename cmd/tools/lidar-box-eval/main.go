// Command lidar-box-eval replays a capture through the offline pipeline and
// scores the box a viewer draws for each confirmed track: whether the box
// holds the points it was drawn from, and whether it turns the way a road
// vehicle can.
//
// The tracker's own published box is always scored (variant "published"),
// and so is every box-model variant named with -variants, each run beside
// the tracker on the same clusters and the same tracked states. A box-model
// variant reads the tracker and writes nothing back, so one replay scores
// them all, and an arm whose tuning enables the box model must reproduce the
// matching variant's figures under "published".
//
// The output is a JSON summary per variant and track group; -rows adds one
// CSV line per scored track frame for plotting, with the solid body's pose
// and extents and its extent profile's when the replay runs them
// (extent_profile.go). Neither belongs in Git.
package main

import (
	"encoding/csv"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"math"
	"os"
	"sort"
	"strconv"
	"strings"
	"time"

	radarassets "github.com/banshee-data/velocity.report"
	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/eligibility/eligibilitycli"
	"github.com/banshee-data/velocity.report/internal/lidar/l4bobserve"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/replayeval"
	"github.com/banshee-data/velocity.report/internal/version"
)

func main() {
	if len(os.Args) == 2 && os.Args[1] == "-version" {
		version.Print("lidar-box-eval")
		return
	}
	var (
		pcaps      = flag.String("pcap", "", "capture files, comma separated, in order (required)")
		udpPort    = flag.Int("udp-port", 2369, "UDP port the capture's packets are on")
		tuning     = flag.String("tuning", "", "tuning JSON; empty uses the embedded defaults")
		warmup     = flag.Float64("warmup", 20, "warm-up seconds before scoring")
		duration   = flag.Float64("duration", 0, "scoring seconds; 0 scores the rest of the capture")
		caseName   = flag.String("case", "", "case label written into the summary")
		outPath    = flag.String("out", "", "summary JSON path (required)")
		rowsPath   = flag.String("rows", "", "optional CSV of every scored track frame")
		variants   = flag.String("variants", "all", "box-model variants to run beside the tracker, comma separated, 'all' or 'none'; see -list")
		list       = flag.Bool("list", false, "list the box-model variants and exit")
		sensorX    = flag.Float64("sensor-x", 0, "sensor X in the world frame, for the box model's unseen side")
		sensorY    = flag.Float64("sensor-y", 0, "sensor Y in the world frame")
		tolerance  = flag.Float64("tolerance", 0.10, "a point is outside a box when further than this beyond its edge (metres)")
		requireSet = flag.Bool("require-settled", true, "refuse a capture whose background is unsettled at the scoring boundary")
		experiment = flag.String("experiment", "", "replay experiments for the pipeline and tracker, comma separated (replayeval names)")
		tracePath  = flag.String("trace", "", "optional JSONL of moving vehicle tracks (3 m/s or more, 20 frames or more): each frame's members, sampled, and the published and km boxes, for plotting")
		lowerBodyF = flag.Bool("lower-body", false, "l3bg0024's lower-body block: what the rings that should meet a moving vehicle's lower body returned, by range; needs a surface reader such as -experiment box_ground")
		evidenceDB = flag.String("evidence-db", "", "optional new SQLite evidence database for the replay (observations and track estimates, identity calibration), for a corpus screen")
		samplePts  = flag.Int("sample-points", 256, "with -evidence-db, retained sample points per observation (1 to 1024)")
		joinRecs   = flag.String("join-records", "", "optional JSONL of every cluster the motion join built, warm-up included: components, extent, owner and each component's confirmed track (l4clus0011's merge reference); needs a tuning file that enables the join")
	)
	guard := eligibilitycli.RegisterFlags(flag.CommandLine)
	flag.Parse()
	// The pipeline reads the default tuning document wherever it runs from.
	config.SetEmbeddedDefaults(radarassets.TuningDefaults)
	if *list {
		for _, v := range boxVariants() {
			fmt.Printf("%-16s %s\n", v.name, v.about)
		}
		return
	}
	if *pcaps == "" || *outPath == "" {
		log.Fatal("-pcap and -out are required")
	}
	if err := guard.AuthorizeCaptures("lidar-box-eval", strings.Split(*pcaps, ",")); err != nil {
		log.Fatal(err)
	}
	chosen, err := selectVariants(*variants)
	if err != nil {
		log.Fatal(err)
	}
	experiments, err := replayeval.ParseExperiments(*experiment)
	if err != nil {
		log.Fatal(err)
	}
	for i := range chosen {
		chosen[i].cfg.SensorX, chosen[i].cfg.SensorY = *sensorX, *sensorY
	}

	sc := newScorer(chosen, *tolerance)
	if *tracePath != "" {
		sc.traces = map[string]*trace{}
	}
	if *rowsPath != "" {
		f, err := os.Create(*rowsPath)
		if err != nil {
			log.Fatal(err)
		}
		defer f.Close()
		sc.rows = csv.NewWriter(f)
		defer sc.rows.Flush()
		_ = sc.rows.Write(append(append([]string{}, rowHeader...), solidBodyRowHeader...))
	}

	var lb *lowerBody
	if *lowerBodyF {
		lb = newLowerBody()
	}

	tmp, err := os.MkdirTemp("", "lidar-box-eval-")
	if err != nil {
		log.Fatal(err)
	}
	defer os.RemoveAll(tmp)
	started := time.Now()
	cfg := replayeval.Config{
		PCAPFiles:          strings.Split(*pcaps, ","),
		OutDir:             tmp,
		TuningFile:         *tuning,
		SensorID:           "hesai-pandar40p",
		UDPPort:            *udpPort,
		StartSeconds:       *warmup,
		WarmupSeconds:      *warmup,
		DurationSeconds:    *duration,
		RequireSettled:     *requireSet,
		KeepClusterMembers: true,
		Experiments:        experiments,
		TrackerTap:         sc.frame,
	}
	if lb != nil {
		cfg.FrameTap = lb.frame
	}
	if *evidenceDB != "" {
		if *samplePts < 1 || *samplePts > 1024 {
			log.Fatal("-sample-points must be 1 to 1024")
		}
		cfg.ObservationDBPath, cfg.ClipID, cfg.ObservationMaxSamplePoints = *evidenceDB, *caseName, *samplePts
		cfg.ObservationCalibration = l4bobserve.Calibration{SensorID: cfg.SensorID, FromFrame: "sensor", ToFrame: "site",
			Transform: [16]float64{1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1}}
	}
	var joins *joinRecordWriter
	if *joinRecs != "" {
		f, err := os.Create(*joinRecs)
		if err != nil {
			log.Fatal(err)
		}
		defer f.Close()
		joins = newJoinRecordWriter(f)
		cfg.FragmentJoinRecords = joins.write
	}
	res, err := replayeval.Run(cfg)
	if err != nil {
		log.Fatal(err)
	}
	if joins != nil {
		if err := joins.close(); err != nil {
			log.Fatalf("-join-records: %v", err)
		}
	}
	if *tracePath != "" {
		if err := sc.writeTraces(*tracePath); err != nil {
			log.Fatal(err)
		}
	}
	summary := sc.summary()
	summary.Duplicates = sc.duplicates()
	summary.Case = *caseName
	summary.Captures = strings.Split(*pcaps, ",")
	summary.Tuning = *tuning
	summary.Experiments = experiments
	summary.WarmupSeconds, summary.DurationSeconds = *warmup, *duration
	summary.Tolerance = *tolerance
	summary.Build = version.Version + " " + version.GitSHA
	summary.Recording = res.VRLOGPath
	if lb != nil {
		summary.LowerBody = lb.summary()
	}
	summary.WallSeconds = time.Since(started).Seconds()
	b, err := json.MarshalIndent(summary, "", "  ")
	if err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile(*outPath, append(b, '\n'), 0o644); err != nil {
		log.Fatal(err)
	}
	fmt.Printf("%s: %d scored frames, %d confirmed tracks, wrote %s in %.0f s\n",
		*caseName, summary.Frames, summary.Tracks, *outPath, summary.WallSeconds)
}

// variant is one box model run beside the tracker, or, with diagnose set,
// one of the drawn box's parts swapped for the cluster's own to show what
// that part costs.
type variant struct {
	name     string
	about    string
	cfg      l5tracks.BoxModelConfig
	diagnose func(t *l5tracks.TrackedObject, c *l5tracks.WorldCluster) (box, bool)
}

func boxVariants() []variant {
	def := l5tracks.DefaultBoxModelConfig()
	def.Enabled = true
	with := func(name, about string, edit func(*l5tracks.BoxModelConfig)) variant {
		c := def
		edit(&c)
		return variant{name: name, about: about, cfg: c}
	}
	return []variant{
		{name: "km", about: "box model, defaults", cfg: def},
		with("km-pca", "axis from the cluster's PCA box, no members", func(c *l5tracks.BoxModelConfig) { c.AxisSource = l5tracks.BoxAxisPCA }),
		with("km-free", "no yaw-rate bound", func(c *l5tracks.BoxModelConfig) {
			c.MaxCurvature, c.MinYawRate, c.UnlabelledYawRate = 100, 100, 100
		}),
		with("km-k15", "curvature bound 0.15 /m", func(c *l5tracks.BoxModelConfig) { c.MaxCurvature = 0.15 }),
		with("km-k25", "curvature bound 0.25 /m", func(c *l5tracks.BoxModelConfig) { c.MaxCurvature = 0.25 }),
		with("km-sig1", "axis sigma × 1", func(c *l5tracks.BoxModelConfig) { c.AxisSigmaScale = 1 }),
		with("km-yaw02", "yaw acceleration sigma 0.2 rad/s²", func(c *l5tracks.BoxModelConfig) { c.YawAccelSigma = 0.2 }),
		with("km-floor0", "no vehicle length floor", func(c *l5tracks.BoxModelConfig) { c.VehicleLengthFloor = 0 }),
		with("km-full", "fit on 256 points at a 1° coarse step", func(c *l5tracks.BoxModelConfig) { c.FitMaxPoints, c.FitCoarseStepDeg = 0, 0 }),
		with("km-fit128", "fit on 128 points at a 2° coarse step", func(c *l5tracks.BoxModelConfig) { c.FitMaxPoints, c.FitCoarseStepDeg = 128, 2 }),
		with("km-pull0", "centre carried only, no sensor anchoring", func(c *l5tracks.BoxModelConfig) { c.CentrePull = 0 }),
		with("km-pull1", "centre anchored every frame", func(c *l5tracks.BoxModelConfig) { c.CentrePull = 1 }),
		with("km-nocourse", "no course observation or label", func(c *l5tracks.BoxModelConfig) { c.CourseMinSpeedMps = 0 }),
		with("km-lead02", "course led by 0.2 s of its rate", func(c *l5tracks.BoxModelConfig) { c.CourseLeadSec = 0.2 }),
		with("km-lead04", "course led by 0.4 s of its rate", func(c *l5tracks.BoxModelConfig) { c.CourseLeadSec = 0.4 }),
		with("km-lead06", "course led by 0.6 s of its rate", func(c *l5tracks.BoxModelConfig) { c.CourseLeadSec = 0.6 }),
		with("km-tau04", "course variance plus (0.4 s × rate)²", func(c *l5tracks.BoxModelConfig) { c.CourseRateTauSec = 0.4 }),
		with("km-tau08", "course variance plus (0.8 s × rate)²", func(c *l5tracks.BoxModelConfig) { c.CourseRateTauSec = 0.8 }),
		with("km-disp1", "label from 1 m of straight displacement", func(c *l5tracks.BoxModelConfig) { c.DisplacementLabelMetres = 1 }),
		with("km-disp2", "label from 2 m of straight displacement", func(c *l5tracks.BoxModelConfig) { c.DisplacementLabelMetres = 2 }),
		with("km-minarea", "axis from the members' minimum-area rectangle", func(c *l5tracks.BoxModelConfig) { c.AxisSource = l5tracks.BoxAxisMinArea }),
		with("km-u20", "unlabelled yaw-rate floor 20°/s", func(c *l5tracks.BoxModelConfig) { c.UnlabelledYawRate = 20 * math.Pi / 180 }),
		with("km-disp1-u20", "displacement labels at 1 m and the unlabelled floor at 20°/s", func(c *l5tracks.BoxModelConfig) {
			c.DisplacementLabelMetres, c.UnlabelledYawRate = 1, 20*math.Pi/180
		}),
		with("km-win150", "extent beliefs over the last 150 admitted spans", func(c *l5tracks.BoxModelConfig) { c.ExtentWindowSpans = 150 }),
		with("km-life", "extent beliefs over the whole life", func(c *l5tracks.BoxModelConfig) { c.ExtentWindowSpans = 0 }),
		with("km-tall6", "a 6 m length floor for a body 2.6 m tall or more", func(c *l5tracks.BoxModelConfig) {
			c.TallHeightMetres, c.TallLengthFloorMetres = 2.6, 6
		}),
		with("km-win150-tall6", "extent beliefs over 150 spans with the tall floor", func(c *l5tracks.BoxModelConfig) {
			c.ExtentWindowSpans, c.TallHeightMetres, c.TallLengthFloorMetres = 150, 2.6, 6
		}),
		with("km-life-tall6", "whole-life extent beliefs with the tall floor", func(c *l5tracks.BoxModelConfig) {
			c.ExtentWindowSpans, c.TallHeightMetres, c.TallLengthFloorMetres = 0, 2.6, 6
		}),
		with("km-excl01", "the unseen part stops 0.1 m short of another cluster's return, and at the sensor's side", func(c *l5tracks.BoxModelConfig) { c.ExclusiveMarginMetres = 0.1 }),
		with("km-excl03", "the unseen part stops 0.3 m short of another cluster's return, and at the sensor's side", func(c *l5tracks.BoxModelConfig) { c.ExclusiveMarginMetres = 0.3 }),
		with("km-mergein", "a merge-flagged frame's spans enter the extent beliefs", func(c *l5tracks.BoxModelConfig) { c.AdmitMergeSpans = true }),
		with("km-mergein12", "a merge-flagged frame's spans enter the extent beliefs up to 12 m along", func(c *l5tracks.BoxModelConfig) {
			c.AdmitMergeSpans, c.MergeSpanMaxMetres = true, 12
		}),
		with("km-mergein-yield3", "merge-flagged spans admitted, and a held extent reset after three frames with another object in it", func(c *l5tracks.BoxModelConfig) {
			c.AdmitMergeSpans, c.YieldFrames = true, 3
		}),
		with("km-yaw02-lead04", "yaw acceleration 0.2 rad/s² with the course led by 0.4 s", func(c *l5tracks.BoxModelConfig) {
			c.YawAccelSigma, c.CourseLeadSec = 0.2, 0.4
		}),
		{name: "dx-centred", about: "the drawn box moved to the cluster's PCA box centre", diagnose: diagnoseCentred},
		{name: "dx-tight", about: "the drawn heading, with extents and centre fitted to the points along it", diagnose: diagnoseTight},
		{name: "dx-pca", about: "the cluster's own PCA box, unsmoothed", diagnose: diagnosePCA},
		{name: "dx-km-at-track", about: "the km box drawn at the tracked position, as a viewer that ignores the box centre draws it (needs km)", diagnose: diagnoseAtTrack},
	}
}

func selectVariants(spec string) ([]variant, error) {
	all := boxVariants()
	switch spec {
	case "all":
		return all, nil
	case "none", "":
		return nil, nil
	}
	byName := map[string]variant{}
	for _, v := range all {
		byName[v.name] = v
	}
	var out []variant
	for _, name := range strings.Split(spec, ",") {
		v, ok := byName[strings.TrimSpace(name)]
		if !ok {
			return nil, fmt.Errorf("unknown variant %q", name)
		}
		out = append(out, v)
	}
	return out, nil
}

// box is a drawn rectangle.
type box struct{ x, y, psi, length, width float64 }

// trackState is what the scorer keeps per variant and track between frames.
type trackState struct {
	est      *l5tracks.BoxEstimator
	have     bool
	last     box
	lastAt   int64
	lastX    float64
	lastY    float64
	sumAbs   float64 // Σ|Δψ| over the track, visible (mod 180°)
	sumNet   float64 // Σ Δψ
	path     float64 // metres travelled by the tracked position
	lengths  []float64
	widths   []float64
	rows     int
	class    string
	estNanos int64
	calls    int
	diag     box
	// vert, lastBase and lastHeight are the published box's last drawn
	// vertical, for its frame-to-frame change.
	vert       bool
	lastBase   float64
	lastHeight float64
	// maxLength is the longest box drawn for the track so far.
	maxLength float64
	// traj is the track's scored frames, for the turn measures computed at
	// the end against a centred course.
	traj []trajPoint
}

// trajPoint is one scored frame: the tracked position, the speed and the
// drawn heading.
type trajPoint struct {
	t           int64
	x, y, speed float64
	psi         float64
}

type rowAgg struct {
	rows, outsideAny, outside2pct  int
	overwide                       int
	shareSum                       float64
	maxOut                         []float64
	pairs, kinematic, rest, jump   int
	visKinematic, visRest, visJump int
	restPairs                      int
	sideslip                       []float64
	efficiency, axisErr            []float64
	slip                           []float64
	movingRows                     int
	// crossRows are the rows measured against the frame's other clusters
	// and confirmed tracks' boxes; foreign, overlap and overlong count the
	// boxes that hold another cluster's returns, overlap another box, or
	// are longer than any road vehicle; shrink the rows drawn shorter than
	// three quarters of the track's longest.
	crossRows, foreign, overlap, overlong, shrink int
	// baseStep and heightStep are the published box's drawn base and height
	// changes between consecutive frames; vertRows the associated rows its
	// vertical was read on, and lowAbove and lowBelow those whose cluster's
	// lowest return lay above or below the drawn base by the bounds.
	baseStep, heightStep         []float64
	vertRows, lowAbove, lowBelow int
}

type scorer struct {
	variants  []variant
	tolerance float64
	frames    int
	tracks    map[string]bool
	class     map[string]string
	state     map[string]map[string]*trackState // variant → track → state
	rows      *csv.Writer
	rowFrames []rowFrame
	// agg holds per variant, per track, the per-row results; groups are
	// assembled at the end from each track's final class.
	agg map[string]map[string]*rowAgg
	// traces, when set, keeps each scored track's frames for -trace.
	traces map[string]*trace
	// vehicleFrames and dupFrames are the duplicate counts: each confirmed
	// track's vehicle-sized scored frames, and each overlapping pair's.
	vehicleFrames  map[string]int
	observedFrames map[string]int
	dupFrames      map[[2]string]int
}

// trace is one track's frames for plotting.
type trace struct {
	Track  string       `json:"track"`
	Class  string       `json:"class"`
	Frames []traceFrame `json:"frames"`
	maxV   float64
}

type traceFrame struct {
	TimeNs int64          `json:"t_ns"`
	Speed  float64        `json:"speed"`
	Points [][2]float64   `json:"points"`
	Boxes  map[string]box `json:"boxes"`
}

func (b box) MarshalJSON() ([]byte, error) {
	return json.Marshal([5]float64{b.x, b.y, b.psi, b.length, b.width})
}

const (
	traceMaxPoints = 60
	traceMaxFrames = 300
)

const published = "published"

func newScorer(vs []variant, tolerance float64) *scorer {
	s := &scorer{variants: vs, tolerance: tolerance, tracks: map[string]bool{}, class: map[string]string{},
		state: map[string]map[string]*trackState{}, agg: map[string]map[string]*rowAgg{},
		vehicleFrames: map[string]int{}, observedFrames: map[string]int{}, dupFrames: map[[2]string]int{}}
	for _, name := range s.names() {
		s.state[name] = map[string]*trackState{}
		s.agg[name] = map[string]*rowAgg{}
	}
	return s
}

func (s *scorer) names() []string {
	out := []string{published}
	for _, v := range s.variants {
		out = append(out, v.name)
	}
	return out
}

var rowHeader = []string{"variant", "track", "t_ns", "class", "speed", "x", "y", "psi_deg", "length", "width",
	"points", "outside", "max_out", "course_deg", "dpsi_deg", "span_a", "span_n", "ref_axis_deg", "ref_area",
	"merge", "height", "ground_clipped", "lowest_z", "drawn_base_z", "drawn_height"}

func (s *scorer) frame(f replayeval.TrackerTapFrame) {
	clusterOf := map[string]int{}
	for i, id := range f.Associations {
		if id != "" {
			clusterOf[id] = i
		}
	}
	// A track born this frame is not in the associations: it took an
	// unassociated cluster, which its LastClusterID names.
	byID := map[int64]int{}
	for i := range f.Clusters {
		byID[f.Clusters[i].ClusterID] = i
	}
	for _, t := range f.Tracks {
		if _, ok := clusterOf[t.TrackID]; !ok && t.ObservationCount == 1 && t.LastObservedUnixNanos == f.At.UnixNano() {
			if i, ok := byID[t.LastClusterID]; ok {
				clusterOf[t.TrackID] = i
			}
		}
	}
	now := f.At.UnixNano()
	live := map[string]bool{}
	var cross []crossRow
	if f.Scored {
		s.frames++
	}
	for _, t := range f.Tracks {
		live[t.TrackID] = true
		if t.ObjectClass != "" {
			s.class[t.TrackID] = t.ObjectClass
		}
		var cluster *l5tracks.WorldCluster
		if i, ok := clusterOf[t.TrackID]; ok && i < len(f.Clusters) {
			cluster = &f.Clusters[i]
		}
		in := l5tracks.BoxInput{Nanos: now, X: float64(t.X), Y: float64(t.Y), VX: float64(t.VX), VY: float64(t.VY),
			VelCov: [3]float64{float64(t.P[10]), float64(t.P[11]), float64(t.P[15])}, Cluster: cluster,
			Merge: t.MergeCandidate, Neighbours: f.Clusters}
		// Every variant follows every track from birth, warm-up included, so
		// a scored frame's box has the history it would have had live.
		boxes := map[string]box{}
		boxes[published] = publishedBox(t)
		for _, v := range s.variants {
			st := s.trackState(v.name, t.TrackID)
			if v.diagnose != nil {
				if b, ok := v.diagnose(t, cluster); ok {
					st.diag = b
				}
				boxes[v.name] = st.diag
				continue
			}
			if st.est == nil {
				st.est = l5tracks.NewBoxEstimator(v.cfg)
			}
			started := time.Now()
			b := st.est.Observe(in)
			st.estNanos += time.Since(started).Nanoseconds()
			st.calls++
			boxes[v.name] = box{b.X, b.Y, b.HeadingRad, b.Length, b.Width}
		}
		if b, ok := boxes["km"]; ok {
			if _, want := boxes["dx-km-at-track"]; want {
				b.x, b.y = float64(t.X), float64(t.Y)
				boxes["dx-km-at-track"] = b
			}
		}
		if !f.Scored || t.TrackState != l5tracks.TrackConfirmed {
			// Keep the continuity state current so the first scored pair is
			// measured against the previous frame, not the track's birth.
			for name, b := range boxes {
				st := s.trackState(name, t.TrackID)
				st.have, st.last, st.lastAt = b.length > 0, b, now
				st.lastX, st.lastY = float64(t.X), float64(t.Y)
				if name == published {
					st.lastBase, st.lastHeight = publishedVertical(t)
					st.vert = true
				}
			}
			continue
		}
		s.tracks[t.TrackID] = true
		if s.traces != nil {
			s.keepTrace(t, cluster, boxes, now)
		}
		ref := minAreaRect(cluster)
		for name, b := range boxes {
			s.score(name, t, b, cluster, ref, now)
		}
		ci := -1
		if i, ok := clusterOf[t.TrackID]; ok && i < len(f.Clusters) {
			ci = i
		}
		cross = append(cross, crossRow{id: t.TrackID, cluster: ci, boxes: boxes})
	}
	s.crossScore(f, cross)
	if f.Scored && s.rows != nil {
		s.rowFrames = append(s.rowFrames, rowFrame{TimeNanos: now, PublishedRows: len(cross)})
	}
	if f.Scored {
		confirmed := map[string]bool{}
		for _, t := range f.Tracks {
			confirmed[t.TrackID] = t.TrackState == l5tracks.TrackConfirmed
		}
		s.countDuplicates(cross, confirmed)
	}
	for _, name := range s.names() {
		for id := range s.state[name] {
			if !live[id] {
				delete(s.state[name], id)
			}
		}
	}
}

func publishedBox(t *l5tracks.TrackedObject) box {
	if t.BoxLength > 0 {
		return box{float64(t.BoxX), float64(t.BoxY), float64(t.BoxHeadingRad), float64(t.BoxLength), float64(t.BoxWidth)}
	}
	return box{float64(t.X), float64(t.Y), float64(t.OBBHeadingRad), float64(t.OBBLength), float64(t.OBBWidth)}
}

// publishedVertical is the base and height a viewer draws for the track: the
// ground-anchored box's under box_ground, otherwise this frame's lowest return
// and cluster height.
func publishedVertical(t *l5tracks.TrackedObject) (base, height float64) {
	if t.BoxHeight > 0 {
		return float64(t.BoxZ), float64(t.BoxHeight)
	}
	return float64(t.LatestZ), float64(t.OBBHeight)
}

// Vertical bounds: a cluster's lowest return further than these above or
// below the drawn base is counted, the lower body unseen or a base drawn
// above the body.
const (
	evalLowAboveBase = 0.5
	evalLowBelowBase = 0.2
)

// scoreVertical records the published box's vertical for one scored row: its
// change since the previous frame, and where the cluster's lowest return lies
// against the drawn base. It reads the continuity state before score updates
// it.
func (s *scorer) scoreVertical(agg *rowAgg, st *trackState, t *l5tracks.TrackedObject, cluster *l5tracks.WorldCluster, now int64) {
	base, height := publishedVertical(t)
	if cluster != nil && cluster.OBB != nil {
		agg.vertRows++
		low := float64(cluster.OBB.CenterZ)
		switch {
		case low > base+evalLowAboveBase:
			agg.lowAbove++
		case low < base-evalLowBelowBase:
			agg.lowBelow++
		}
	}
	if st.vert {
		if dt := float64(now-st.lastAt) / 1e9; dt > 0 && dt <= evalMaxPairDt {
			agg.baseStep = append(agg.baseStep, base-st.lastBase)
			agg.heightStep = append(agg.heightStep, height-st.lastHeight)
		}
	}
	st.vert, st.lastBase, st.lastHeight = true, base, height
}

func (s *scorer) trackState(name, id string) *trackState {
	st := s.state[name][id]
	if st == nil {
		st = &trackState{}
		s.state[name][id] = st
	}
	return st
}

// Evaluation bounds. They are the scorer's, independent of any variant's
// configuration: a car turns no tighter than about a 4 m radius, and a
// heading that changes by more than 10°/s beyond that is not a vehicle's.
const (
	evalCurvature     = 0.25
	evalYawSlackRad   = 10 * math.Pi / 180
	evalRestSpeed     = 0.5
	evalRestTurnRad   = 1 * math.Pi / 180
	evalJumpRad       = 30 * math.Pi / 180
	evalSideslipSpeed = 3.0
	evalMaxPairDt     = 0.25
	// evalOverwideMetres is wider than any road vehicle is allowed to be
	// (2.6 m in the US and the EU) with a margin: a box whose shorter side
	// exceeds it is drawn across a merge or along a wrong axis.
	evalOverwideMetres = 2.8
	// evalForeignPoints is how many returns of another cluster a box must
	// hold to count as holding it, evalOverlapShare the share of the smaller
	// box two boxes must share to overlap, and evalOverlongMetres longer
	// than a rigid road vehicle (a 12 m bus) with a margin.
	evalForeignPoints  = 5
	evalOverlapShare   = 0.1
	evalOverlongMetres = 13.0
	evalShrinkRatio    = 0.75
)

// crossRow is a scored row's boxes and its cluster, for the measures that
// need the whole frame.
type crossRow struct {
	id      string
	cluster int
	boxes   map[string]box
}

func clusterPoints(c *l5tracks.WorldCluster) []l4perception.WorldPoint {
	if len(c.Members) > 0 {
		return c.Members
	}
	return c.RetainedPoints
}

// crossScore counts, per variant and scored row with a cluster, the boxes
// that hold five or more returns of another cluster inside them by the
// tolerance, overlap another confirmed track's box by a tenth of the
// smaller, or are longer than 13 m: what a box keeping a merge's size draws.
func (s *scorer) crossScore(f replayeval.TrackerTapFrame, rows []crossRow) {
	type disc struct{ x, y, r float64 }
	discs := make([]disc, len(f.Clusters))
	for i := range f.Clusters {
		c := &f.Clusters[i]
		x, y, r := float64(c.CentroidX), float64(c.CentroidY), 0.0
		for _, p := range clusterPoints(c) {
			r = math.Max(r, math.Hypot(p.X-x, p.Y-y))
		}
		discs[i] = disc{x, y, r}
	}
	for _, name := range s.names() {
		for i, r := range rows {
			b, ok := r.boxes[name]
			agg := s.agg[name][r.id]
			if !ok || b.length <= 0 || r.cluster < 0 || agg == nil {
				continue
			}
			agg.crossRows++
			if b.length > evalOverlongMetres {
				agg.overlong++
			}
			half := math.Hypot(b.length, b.width) / 2
			c, sn := math.Cos(b.psi), math.Sin(b.psi)
			foreign := 0
			for j := range f.Clusters {
				d := discs[j]
				if j == r.cluster || math.Hypot(d.x-b.x, d.y-b.y) > half+d.r {
					continue
				}
				for _, p := range clusterPoints(&f.Clusters[j]) {
					dx, dy := p.X-b.x, p.Y-b.y
					a, n := dx*c+dy*sn, -dx*sn+dy*c
					if math.Abs(a) < b.length/2-s.tolerance && math.Abs(n) < b.width/2-s.tolerance {
						foreign++
					}
				}
			}
			if foreign >= evalForeignPoints {
				agg.foreign++
			}
			for k, o := range rows {
				ob, ok := o.boxes[name]
				if k == i || !ok || ob.length <= 0 {
					continue
				}
				if overlapShare(b, ob) > evalOverlapShare {
					agg.overlap++
					break
				}
			}
		}
	}
}

// overlapShare is the area two boxes share over the smaller box's area
// (l4perception.RectOverlapShare, the tracker's overlap end's test too).
func overlapShare(p, q box) float64 {
	return l4perception.RectOverlapShare(p.rect(), q.rect())
}

func (b box) rect() l4perception.Rect {
	return l4perception.Rect{X: b.x, Y: b.y, HeadingRad: b.psi, Length: b.length, Width: b.width}
}

func (s *scorer) score(name string, t *l5tracks.TrackedObject, b box, cluster *l5tracks.WorldCluster, ref areaRef, now int64) {
	st := s.trackState(name, t.TrackID)
	agg := s.agg[name][t.TrackID]
	if agg == nil {
		agg = &rowAgg{}
		s.agg[name][t.TrackID] = agg
	}
	// The drawn vertical is the published box's alone; the variants draw
	// only a footprint, so their rows leave it blank.
	drawnBase, drawnHeight := math.NaN(), math.NaN()
	if name == published {
		s.scoreVertical(agg, st, t, cluster, now)
		drawnBase, drawnHeight = publishedVertical(t)
	}
	speed := math.Hypot(float64(t.VX), float64(t.VY))
	course := math.Atan2(float64(t.VY), float64(t.VX))
	points, outside, maxOut := 0, 0, 0.0
	spanA, spanN := 0.0, 0.0
	if cluster != nil && b.length > 0 {
		members := cluster.Members
		if len(members) == 0 {
			members = cluster.RetainedPoints
		}
		c, sn := math.Cos(b.psi), math.Sin(b.psi)
		aLo, aHi, nLo, nHi := math.Inf(1), math.Inf(-1), math.Inf(1), math.Inf(-1)
		for _, p := range members {
			dx, dy := p.X-b.x, p.Y-b.y
			a, n := dx*c+dy*sn, -dx*sn+dy*c
			aLo, aHi, nLo, nHi = math.Min(aLo, a), math.Max(aHi, a), math.Min(nLo, n), math.Max(nHi, n)
			da, dn := math.Abs(a)-b.length/2, math.Abs(n)-b.width/2
			d := math.Hypot(math.Max(da, 0), math.Max(dn, 0))
			if d > s.tolerance {
				outside++
			}
			maxOut = math.Max(maxOut, d)
		}
		points = len(members)
		if points > 0 {
			spanA, spanN = aHi-aLo, nHi-nLo
			if ref.ok && spanA*spanN > 0 {
				agg.efficiency = append(agg.efficiency, math.Min(ref.area/(spanA*spanN), 1))
				if ref.axisOK {
					agg.axisErr = append(agg.axisErr, foldQuarterAbs(b.psi-ref.axis)*180/math.Pi)
				}
			}
			agg.rows++
			if outside > 0 {
				agg.outsideAny++
			}
			share := float64(outside) / float64(points)
			if share > 0.02 {
				agg.outside2pct++
			}
			agg.shareSum += share
			agg.maxOut = append(agg.maxOut, maxOut)
			if math.Min(b.length, b.width) > evalOverwideMetres {
				agg.overwide++
			}
			if b.length < evalShrinkRatio*st.maxLength {
				agg.shrink++
			}
			st.maxLength = math.Max(st.maxLength, b.length)
			st.lengths = append(st.lengths, b.length)
			st.widths = append(st.widths, b.width)
			st.rows++
		}
	}
	if speed >= evalSideslipSpeed && b.length > 0 {
		agg.movingRows++
		agg.sideslip = append(agg.sideslip, math.Abs(foldHalf(b.psi-course))*180/math.Pi)
	}
	dpsi := math.NaN()
	if st.have && b.length > 0 {
		dt := float64(now-st.lastAt) / 1e9
		if dt > 0 && dt <= evalMaxPairDt {
			d := foldHalf(b.psi - st.last.psi)
			dpsi = d * 180 / math.Pi
			agg.pairs++
			if math.Abs(d)/dt > evalCurvature*speed+evalYawSlackRad {
				agg.kinematic++
			}
			if speed < evalRestSpeed {
				agg.restPairs++
				if math.Abs(d) > evalRestTurnRad {
					agg.rest++
				}
			}
			if math.Abs(d) > evalJumpRad {
				agg.jump++
			}
			// The drawn rectangle's own turn: a quarter turn that swaps the
			// extents draws the same rectangle, and a square has no axis
			// beyond a quarter turn.
			v := visibleTurn(st.last, b)
			if v/dt > evalCurvature*speed+evalYawSlackRad {
				agg.visKinematic++
			}
			if speed < evalRestSpeed && v > evalRestTurnRad {
				agg.visRest++
			}
			if v > evalJumpRad {
				agg.visJump++
			}
			// The box centre's motion that the track's does not explain.
			agg.slip = append(agg.slip, math.Hypot((b.x-st.last.x)-(float64(t.X)-st.lastX), (b.y-st.last.y)-(float64(t.Y)-st.lastY)))
			st.sumAbs += math.Abs(d)
			st.sumNet += d
			st.path += math.Hypot(float64(t.X)-st.lastX, float64(t.Y)-st.lastY)
		}
	}
	if s.rows != nil {
		row := []string{name, t.TrackID, strconv.FormatInt(now, 10), s.class[t.TrackID],
			f3(speed), f3(b.x), f3(b.y), f3(b.psi * 180 / math.Pi), f3(b.length), f3(b.width),
			strconv.Itoa(points), strconv.Itoa(outside), f3(maxOut), f3(course * 180 / math.Pi), f3(dpsi), f3(spanA), f3(spanN), refAxis(ref), f3(ref.area),
			strconv.FormatBool(t.MergeCandidate), f3(clusterHeight(cluster)), strconv.FormatBool(cluster != nil && cluster.GroundClipped),
			f3(clusterLowest(cluster)), f3(drawnBase), f3(drawnHeight)}
		_ = s.rows.Write(append(row, solidBodyRow(t, b, cluster, now)...))
	}
	if b.length > 0 {
		st.traj = append(st.traj, trajPoint{t: now, x: float64(t.X), y: float64(t.Y), speed: speed, psi: b.psi})
	}
	st.have, st.last, st.lastAt = b.length > 0, b, now
	st.lastX, st.lastY = float64(t.X), float64(t.Y)
	st.class = s.class[t.TrackID]
	// Tracks that end are summarised at the end from the per-track record.
	s.keep(name, t.TrackID, st)
}

// kept holds each scored track's continuity record after the track ends.
var kept = map[string]map[string]*trackState{}

func (s *scorer) keep(name, id string, st *trackState) {
	if kept[name] == nil {
		kept[name] = map[string]*trackState{}
	}
	kept[name][id] = st
}

// clusterLowest is the cluster's lowest return, NaN without one.
func clusterLowest(c *l5tracks.WorldCluster) float64 {
	if c == nil || c.OBB == nil {
		return math.NaN()
	}
	return float64(c.OBB.CenterZ)
}

// clusterHeight is the cluster's vertical extent, NaN without one.
func clusterHeight(c *l5tracks.WorldCluster) float64 {
	if c == nil {
		return math.NaN()
	}
	return float64(c.BoundingBoxHeight)
}

func f3(v float64) string {
	if math.IsNaN(v) {
		return ""
	}
	return strconv.FormatFloat(v, 'f', 3, 64)
}

func foldHalf(a float64) float64 { return 0.5 * math.Atan2(math.Sin(2*a), math.Cos(2*a)) }

// rowFrame records every scored rotation when a rows CSV is requested, including
// rotations without confirmed tracks. Counts bind the clock to the published rows.
type rowFrame struct {
	TimeNanos     int64 `json:"t_ns"`
	PublishedRows int   `json:"published_rows"`
}

// Summary is the tool's output.
type Summary struct {
	RowFrames       []rowFrame                     `json:"row_frames,omitempty"`
	Case            string                         `json:"case"`
	Captures        []string                       `json:"captures"`
	Tuning          string                         `json:"tuning"`
	Experiments     []string                       `json:"experiments,omitempty"`
	Recording       string                         `json:"-"`
	Build           string                         `json:"build"`
	WarmupSeconds   float64                        `json:"warmup_seconds"`
	DurationSeconds float64                        `json:"duration_seconds"`
	Tolerance       float64                        `json:"tolerance_metres"`
	Frames          int                            `json:"scored_frames"`
	Tracks          int                            `json:"confirmed_tracks"`
	WallSeconds     float64                        `json:"wall_seconds"`
	Variants        map[string]map[string]*Measure `json:"variants"`
	Duplicates      Duplicates                     `json:"duplicates"`
	Definitions     map[string]string              `json:"definitions"`
	LowerBody       *LowerBodySummary              `json:"lower_body,omitempty"`
}

// Duplicates counts confirmed tracks drawn on one vehicle, from the published
// boxes: a pair of vehicle-sized boxes (longer side 3 m or more) sharing more
// than half the smaller box's area is two tracks on one body, since two
// vehicles cannot overlap. A pair that does so on five or more scored frames
// is a duplicate pair.
type Duplicates struct {
	// VehicleTracks are confirmed tracks drawn vehicle-sized on five or more
	// scored frames, and VehicleFrames their vehicle-sized rows.
	VehicleTracks int `json:"vehicle_tracks"`
	VehicleFrames int `json:"vehicle_frames"`
	// ObservedVehicleFrames are the vehicle-sized rows in which the track
	// held a cluster: coasting rows excluded, so ending a coasting duplicate
	// does not lower it and a vehicle no confirmed track holds does.
	ObservedVehicleFrames int `json:"observed_vehicle_frames"`
	// Pairs are duplicate pairs, Tracks the tracks in one or more, and
	// PairFrames the overlapping pair-frames of every pair.
	Pairs      int `json:"pairs"`
	Tracks     int `json:"tracks"`
	PairFrames int `json:"pair_frames"`
}

const (
	dupVehicleMetres = 3.0
	dupOverlapShare  = 0.5
	dupMinFrames     = 5
)

// countDuplicates records one scored frame's vehicle-sized published boxes
// and their overlapping pairs.
func (s *scorer) countDuplicates(rows []crossRow, confirmed map[string]bool) {
	var big []crossRow
	for _, r := range rows {
		b, ok := r.boxes[published]
		if ok && confirmed[r.id] && math.Max(b.length, b.width) >= dupVehicleMetres {
			big = append(big, r)
			s.vehicleFrames[r.id]++
			if r.cluster >= 0 {
				s.observedFrames[r.id]++
			}
		}
	}
	for i := range big {
		for j := i + 1; j < len(big); j++ {
			if overlapShare(big[i].boxes[published], big[j].boxes[published]) > dupOverlapShare {
				a, b := big[i].id, big[j].id
				if b < a {
					a, b = b, a
				}
				s.dupFrames[[2]string{a, b}]++
			}
		}
	}
}

func (s *scorer) duplicates() Duplicates {
	var d Duplicates
	for _, n := range s.vehicleFrames {
		if n >= dupMinFrames {
			d.VehicleTracks++
			d.VehicleFrames += n
		}
	}
	for id, n := range s.observedFrames {
		if s.vehicleFrames[id] >= dupMinFrames {
			d.ObservedVehicleFrames += n
		}
	}
	tracks := map[string]bool{}
	for p, n := range s.dupFrames {
		d.PairFrames += n
		if n >= dupMinFrames {
			d.Pairs++
			tracks[p[0]], tracks[p[1]] = true, true
		}
	}
	d.Tracks = len(tracks)
	return d
}

// Measure is one variant's figures over one group of tracks.
type Measure struct {
	Tracks             int     `json:"tracks"`
	Rows               int     `json:"rows"`
	OutsideAnyShare    float64 `json:"outside_any_share"`
	Outside2pctShare   float64 `json:"outside_2pct_share"`
	OutsidePointsShare float64 `json:"outside_points_share"`
	MaxOutP50          float64 `json:"max_out_p50_m"`
	MaxOutP90          float64 `json:"max_out_p90_m"`
	MaxOutP99          float64 `json:"max_out_p99_m"`
	OverwideShare      float64 `json:"overwide_share"`
	Pairs              int     `json:"pairs"`
	KinematicShare     float64 `json:"kinematic_violation_share"`
	RestPairs          int     `json:"rest_pairs"`
	RestTurnShare      float64 `json:"rest_turn_share"`
	JumpShare          float64 `json:"jump_share"`
	VisKinematicShare  float64 `json:"visible_kinematic_violation_share"`
	VisRestTurnShare   float64 `json:"visible_rest_turn_share"`
	VisJumpShare       float64 `json:"visible_jump_share"`
	SideslipRows       int     `json:"sideslip_rows"`
	SideslipP50        float64 `json:"sideslip_p50_deg"`
	SideslipP90        float64 `json:"sideslip_p90_deg"`
	SideslipOver15     float64 `json:"sideslip_over15_share"`
	EfficiencyP10      float64 `json:"area_efficiency_p10"`
	EfficiencyP50      float64 `json:"area_efficiency_p50"`
	EfficiencyUnder80  float64 `json:"area_efficiency_under80_share"`
	AxisRows           int     `json:"min_area_axis_rows"`
	TurnFrames         int     `json:"turn_frames"`
	TurnLagP50         float64 `json:"turn_lag_p50_deg"`
	TurnLagP90         float64 `json:"turn_lag_p90_deg"`
	TurnAbsP50         float64 `json:"turn_abs_error_p50_deg"`
	TurnAbsP90         float64 `json:"turn_abs_error_p90_deg"`
	StraightAbsP50     float64 `json:"straight_abs_error_p50_deg"`
	StraightAbsP90     float64 `json:"straight_abs_error_p90_deg"`
	SlowFrames         int     `json:"slow_frames"`
	// TurnLags and StraightErrors are the samples behind the turn and
	// straight figures, to the tenth of a degree, for pooling across runs.
	TurnLags        []float64 `json:"turn_lags_deg,omitempty"`
	StraightErrors  []float64 `json:"straight_errors_deg,omitempty"`
	SlowLabelErrors float64   `json:"slow_label_error_share"`
	SlipP50         float64   `json:"centre_slip_p50_m"`
	SlipP90         float64   `json:"centre_slip_p90_m"`
	SlipP99         float64   `json:"centre_slip_p99_m"`
	AxisErrP50      float64   `json:"min_area_axis_error_p50_deg"`
	AxisErrP90      float64   `json:"min_area_axis_error_p90_deg"`
	AxisErrOver10   float64   `json:"min_area_axis_error_over10_share"`
	WigglePer10mP50 float64   `json:"wiggle_deg_per_10m_p50"`
	WigglePer10mP90 float64   `json:"wiggle_deg_per_10m_p90"`
	LengthP50       float64   `json:"length_p50_m"`
	WidthP50        float64   `json:"width_p50_m"`
	LengthCVP50     float64   `json:"length_cv_p50"`
	MicrosPerUpdate float64   `json:"micros_per_update,omitempty"`
	CrossRows       int       `json:"cross_rows"`
	ForeignShare    float64   `json:"foreign_points_share"`
	OverlapShare    float64   `json:"neighbour_overlap_share"`
	OverlongShare   float64   `json:"overlong_share"`
	ShrinkShare     float64   `json:"shrink_share"`
	// The published box's vertical, zero for every other variant: the RMS
	// change of its drawn base and height between consecutive frames over
	// VerticalPairs, and the shares of VerticalRows whose cluster's lowest
	// return lay more than 0.5 m above the drawn base or 0.2 m below it.
	VerticalPairs     int     `json:"vertical_pairs"`
	BaseStepRMS       float64 `json:"base_step_rms_m"`
	HeightStepRMS     float64 `json:"height_step_rms_m"`
	VerticalRows      int     `json:"vertical_rows"`
	LowAboveBaseShare float64 `json:"lowest_above_base_share"`
	LowBelowBaseShare float64 `json:"lowest_below_base_share"`
}

func group(class string) string {
	switch class {
	case "car", "truck", "bus":
		return "vehicle"
	case "pedestrian":
		return "pedestrian"
	case "cyclist", "motorcyclist":
		return "cycle"
	}
	return "other"
}

func (s *scorer) summary() Summary {
	out := Summary{Frames: s.frames, RowFrames: s.rowFrames, Tracks: len(s.tracks), Variants: map[string]map[string]*Measure{},
		Definitions: map[string]string{
			"outside_any_share":         "share of scored rows (a confirmed track's associated frame) with any cluster member further than the tolerance outside the drawn box",
			"outside_2pct_share":        "share of scored rows with more than 2 % of members outside by the tolerance",
			"outside_points_share":      "mean over rows of the share of members outside by the tolerance",
			"max_out":                   "distance of the farthest member outside the box, per row (0 when all inside)",
			"kinematic_violation_share": "share of consecutive frame pairs whose drawn-box turn rate (modulo 180°) exceeds 0.25/m × speed + 10°/s",
			"rest_turn_share":           "share of pairs below 0.5 m/s whose drawn box turned by more than 1°",
			"jump_share":                "share of pairs whose drawn box turned by more than 30° in one frame",
			"visible_*":                 "the same three shares for the drawn rectangle's own turn: the heading's change modulo 180°, less a quarter turn when the heading turned by more than 45° and the extents swapped, so a label correction that turns the heading a quarter and swaps the extents, drawing the same rectangle, is no turn",
			"sideslip":                  "angle between the drawn box's axis and the direction of travel, modulo 180°, rows at 3 m/s or more",
			"wiggle_deg_per_10m":        "per track, (Σ|Δψ| − |ΣΔψ|) per 10 m travelled: turning back and forth not explained by the net turn; tracks over 10 m",
			"length_cv":                 "per track, coefficient of variation of the drawn length",
			"overwide_share":            "share of scored rows whose drawn box is wider than 2.8 m on its shorter side",
			"area_efficiency":           "per row, the area of the members' minimum-area rectangle over the area of their bounding rectangle along the drawn heading: 1 when the box is turned to the points' own axis, lower the further it is turned off it; independent of the course and of the rectangle fit",
			"turn_lag":                  "against a centred course (the tracked position's direction over ±3 frames, at least 1 m apart), on frames at 3 m/s or more whose centred course turns 10°/s or faster: the drawn axis's signed error in the turn's sense, positive behind the turn, modulo 180°; turn_abs_error is its magnitude",
			"slow_label_error_share":    "frames at 0.5 to 3 m/s, with a centred course over ±10 frames at least 1 m long, whose drawn axis is more than 60° from it modulo 180°: a box drawn across a slow vehicle",
			"straight_abs_error":        "the drawn axis's error against the centred course on frames at 3 m/s or more turning slower than 3°/s",
			"centre_slip":               "per consecutive pair, the drawn box centre's displacement less the tracked position's: how far the box moves on the track",
			"foreign_points_share":      "share of rows with a cluster whose drawn box holds five or more returns of another cluster, each inside by the tolerance",
			"neighbour_overlap_share":   "share of rows with a cluster whose drawn box shares more than a tenth of the smaller box's area with another confirmed track's box",
			"overlong_share":            "share of rows with a cluster whose drawn box is longer than 13 m",
			"shrink_share":              "share of scored rows whose drawn length is under three quarters of the longest drawn for the track so far",
			"min_area_axis_error":       "per row with 30 or more members and a minimum-area rectangle of aspect 1.5 or more, the drawn axis's distance from that rectangle's axis, modulo 90°",
			"base_step_rms":             "published only: RMS over consecutive pairs of the change in the drawn base z, which is the cluster's lowest return unless box_ground stands the box on the fitted surface",
			"height_step_rms":           "published only: RMS over consecutive pairs of the change in the drawn height",
			"lowest_above_base_share":   "published only: share of rows with a cluster whose lowest return lies more than 0.5 m above the drawn base: the lower body unseen",
			"lowest_below_base_share":   "published only: share of rows with a cluster whose lowest return lies more than 0.2 m below the drawn base: a base drawn above the body",
		}}
	for _, name := range s.names() {
		groups := map[string][]string{}
		for id := range s.agg[name] {
			g := group(s.class[id])
			groups[g] = append(groups[g], id)
			groups["all"] = append(groups["all"], id)
		}
		out.Variants[name] = map[string]*Measure{}
		for g, ids := range groups {
			sort.Strings(ids)
			m := &Measure{Tracks: len(ids)}
			var maxOut, side, wiggle, lengths, widths, cvs, eff, axisErr, slip []float64
			var baseStep, heightStep []float64
			var turnLag, turnAbs, straightAbs []float64
			slowFrames, slowWrong := 0, 0
			var share float64
			var estNanos int64
			var calls int
			for _, id := range ids {
				a := s.agg[name][id]
				m.Rows += a.rows
				m.OutsideAnyShare += float64(a.outsideAny)
				m.Outside2pctShare += float64(a.outside2pct)
				m.OverwideShare += float64(a.overwide)
				m.CrossRows += a.crossRows
				m.ForeignShare += float64(a.foreign)
				m.OverlapShare += float64(a.overlap)
				m.OverlongShare += float64(a.overlong)
				m.ShrinkShare += float64(a.shrink)
				share += a.shareSum
				maxOut = append(maxOut, a.maxOut...)
				m.Pairs += a.pairs
				m.KinematicShare += float64(a.kinematic)
				m.RestPairs += a.restPairs
				m.RestTurnShare += float64(a.rest)
				m.JumpShare += float64(a.jump)
				m.VisKinematicShare += float64(a.visKinematic)
				m.VisRestTurnShare += float64(a.visRest)
				m.VisJumpShare += float64(a.visJump)
				side = append(side, a.sideslip...)
				eff = append(eff, a.efficiency...)
				axisErr = append(axisErr, a.axisErr...)
				slip = append(slip, a.slip...)
				baseStep, heightStep = append(baseStep, a.baseStep...), append(heightStep, a.heightStep...)
				m.VerticalRows += a.vertRows
				m.LowAboveBaseShare += float64(a.lowAbove)
				m.LowBelowBaseShare += float64(a.lowBelow)
				if st := kept[name][id]; st != nil {
					if st.path >= 10 {
						wiggle = append(wiggle, (st.sumAbs-math.Abs(st.sumNet))*180/math.Pi/(st.path/10))
					}
					if len(st.lengths) > 0 {
						l := median(st.lengths)
						lengths = append(lengths, l)
						widths = append(widths, median(st.widths))
						if l > 0 {
							cvs = append(cvs, stddev(st.lengths)/mean(st.lengths))
						}
					}
					estNanos += st.estNanos
					calls += st.calls
					tl, ta, sa := turnErrors(st.traj)
					turnLag, turnAbs, straightAbs = append(turnLag, tl...), append(turnAbs, ta...), append(straightAbs, sa...)
					sf, sw := slowLabelErrors(st.traj)
					slowFrames, slowWrong = slowFrames+sf, slowWrong+sw
				}
			}
			if m.Rows > 0 {
				m.OutsideAnyShare /= float64(m.Rows)
				m.Outside2pctShare /= float64(m.Rows)
				m.OverwideShare /= float64(m.Rows)
				m.OutsidePointsShare = share / float64(m.Rows)
				m.ShrinkShare /= float64(m.Rows)
			}
			if m.CrossRows > 0 {
				m.ForeignShare /= float64(m.CrossRows)
				m.OverlapShare /= float64(m.CrossRows)
				m.OverlongShare /= float64(m.CrossRows)
			}
			if m.Pairs > 0 {
				m.KinematicShare /= float64(m.Pairs)
				m.JumpShare /= float64(m.Pairs)
				m.VisKinematicShare /= float64(m.Pairs)
				m.VisJumpShare /= float64(m.Pairs)
			}
			if m.RestPairs > 0 {
				m.RestTurnShare /= float64(m.RestPairs)
				m.VisRestTurnShare /= float64(m.RestPairs)
			}
			m.MaxOutP50, m.MaxOutP90, m.MaxOutP99 = quantile(maxOut, .5), quantile(maxOut, .9), quantile(maxOut, .99)
			m.SideslipRows = len(side)
			m.SideslipP50, m.SideslipP90 = quantile(side, .5), quantile(side, .9)
			over := 0
			for _, v := range side {
				if v > 15 {
					over++
				}
			}
			if len(side) > 0 {
				m.SideslipOver15 = float64(over) / float64(len(side))
			}
			m.WigglePer10mP50, m.WigglePer10mP90 = quantile(wiggle, .5), quantile(wiggle, .9)
			m.EfficiencyP10, m.EfficiencyP50 = quantile(eff, .1), quantile(eff, .5)
			m.EfficiencyUnder80 = shareBelow(eff, 0.8)
			m.AxisRows = len(axisErr)
			m.SlipP50, m.SlipP90, m.SlipP99 = quantile(slip, .5), quantile(slip, .9), quantile(slip, .99)
			m.VerticalPairs = len(baseStep)
			m.BaseStepRMS, m.HeightStepRMS = rms(baseStep), rms(heightStep)
			if m.VerticalRows > 0 {
				m.LowAboveBaseShare /= float64(m.VerticalRows)
				m.LowBelowBaseShare /= float64(m.VerticalRows)
			}
			m.TurnFrames = len(turnLag)
			m.TurnLagP50, m.TurnLagP90 = quantile(turnLag, .5), quantile(turnLag, .9)
			m.TurnAbsP50, m.TurnAbsP90 = quantile(turnAbs, .5), quantile(turnAbs, .9)
			m.StraightAbsP50, m.StraightAbsP90 = quantile(straightAbs, .5), quantile(straightAbs, .9)
			m.TurnLags, m.StraightErrors = tenths(turnLag), tenths(straightAbs)
			m.SlowFrames = slowFrames
			if slowFrames > 0 {
				m.SlowLabelErrors = float64(slowWrong) / float64(slowFrames)
			}
			m.AxisErrP50, m.AxisErrP90 = quantile(axisErr, .5), quantile(axisErr, .9)
			m.AxisErrOver10 = 1 - shareBelow(axisErr, 10.000001)
			if len(axisErr) == 0 {
				m.AxisErrOver10 = 0
			}
			m.LengthP50, m.WidthP50, m.LengthCVP50 = quantile(lengths, .5), quantile(widths, .5), quantile(cvs, .5)
			if name != published && calls > 0 {
				m.MicrosPerUpdate = float64(estNanos) / 1e3 / float64(calls)
			}
			out.Variants[name][g] = m
		}
	}
	return out
}

// quantile is zero for no values; the counts beside each figure say when.
func quantile(v []float64, q float64) float64 {
	if len(v) == 0 {
		return 0
	}
	s := append([]float64(nil), v...)
	sort.Float64s(s)
	i := int(math.Ceil(q*float64(len(s)))) - 1
	if i < 0 {
		i = 0
	}
	return s[i]
}

func median(v []float64) float64 { return quantile(v, .5) }

// rms is the root mean square, zero for no values.
func rms(v []float64) float64 {
	if len(v) == 0 {
		return 0
	}
	var sum float64
	for _, x := range v {
		sum += x * x
	}
	return math.Sqrt(sum / float64(len(v)))
}

func mean(v []float64) float64 {
	sum := 0.0
	for _, x := range v {
		sum += x
	}
	return sum / float64(len(v))
}

func stddev(v []float64) float64 {
	m := mean(v)
	sum := 0.0
	for _, x := range v {
		sum += (x - m) * (x - m)
	}
	return math.Sqrt(sum / float64(len(v)))
}

// areaRef is a frame's minimum-area rectangle of the members: its area, and
// its axis when the rectangle is elongated enough to have one.
type areaRef struct {
	ok, axisOK bool
	area, axis float64
}

const (
	refMinPoints = 30
	refMinAspect = 1.5
)

// minAreaRect is the members' minimum-area enclosing rectangle, by rotating
// an edge of their convex hull: the optimum has a side on a hull edge.
func minAreaRect(cluster *l5tracks.WorldCluster) areaRef {
	if cluster == nil {
		return areaRef{}
	}
	members := cluster.Members
	if len(members) == 0 {
		members = cluster.RetainedPoints
	}
	if len(members) < 3 {
		return areaRef{}
	}
	pts := make([][2]float64, len(members))
	for i, p := range members {
		pts[i] = [2]float64{p.X, p.Y}
	}
	hull := convexHull(pts)
	if len(hull) < 3 {
		return areaRef{}
	}
	best := areaRef{area: math.Inf(1)}
	var bestA, bestN float64
	for i := range hull {
		j := (i + 1) % len(hull)
		theta := math.Atan2(hull[j][1]-hull[i][1], hull[j][0]-hull[i][0])
		c, s := math.Cos(theta), math.Sin(theta)
		aLo, aHi, nLo, nHi := math.Inf(1), math.Inf(-1), math.Inf(1), math.Inf(-1)
		for _, p := range hull {
			a, n := p[0]*c+p[1]*s, -p[0]*s+p[1]*c
			aLo, aHi, nLo, nHi = math.Min(aLo, a), math.Max(aHi, a), math.Min(nLo, n), math.Max(nHi, n)
		}
		if area := (aHi - aLo) * (nHi - nLo); area < best.area {
			best.area, best.axis = area, theta
			bestA, bestN = aHi-aLo, nHi-nLo
		}
	}
	if best.area <= 0 || math.IsInf(best.area, 0) {
		return areaRef{}
	}
	best.ok = true
	long, short := math.Max(bestA, bestN), math.Min(bestA, bestN)
	best.axisOK = len(members) >= refMinPoints && short > 0 && long/short >= refMinAspect
	return best
}

// convexHull is Andrew's monotone chain, counter-clockwise.
func convexHull(pts [][2]float64) [][2]float64 {
	sort.Slice(pts, func(i, j int) bool {
		if pts[i][0] != pts[j][0] {
			return pts[i][0] < pts[j][0]
		}
		return pts[i][1] < pts[j][1]
	})
	cross := func(o, a, b [2]float64) float64 {
		return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
	}
	hull := make([][2]float64, 0, 2*len(pts))
	for _, p := range pts {
		for len(hull) >= 2 && cross(hull[len(hull)-2], hull[len(hull)-1], p) <= 0 {
			hull = hull[:len(hull)-1]
		}
		hull = append(hull, p)
	}
	lower := len(hull) + 1
	for i := len(pts) - 2; i >= 0; i-- {
		p := pts[i]
		for len(hull) >= lower && cross(hull[len(hull)-2], hull[len(hull)-1], p) <= 0 {
			hull = hull[:len(hull)-1]
		}
		hull = append(hull, p)
	}
	return hull[:len(hull)-1]
}

func foldQuarterAbs(a float64) float64 {
	return math.Abs(0.25 * math.Atan2(math.Sin(4*a), math.Cos(4*a)))
}

func shareBelow(v []float64, x float64) float64 {
	if len(v) == 0 {
		return 0
	}
	n := 0
	for _, y := range v {
		if y < x {
			n++
		}
	}
	return float64(n) / float64(len(v))
}

// refAxis is the row's minimum-area axis in degrees, or empty without one.
func refAxis(ref areaRef) string {
	if !ref.axisOK {
		return ""
	}
	return f3(ref.axis * 180 / math.Pi)
}

// visibleTurn is the drawn rectangle's turn between two frames, in radians:
// the heading's change modulo a half turn, except that a heading change of
// more than an eighth of a turn whose extents swap draws the same rectangle
// turned by the remainder, and counts as that. A quarter turn that swaps the
// extents (a label correcting which side is the length) is no turn; extents
// that fluctuate about a square without the heading turning are not a
// quarter turn either.
func visibleTurn(a, b box) float64 {
	d := foldHalf(b.psi - a.psi)
	same := math.Abs(a.length-b.length) + math.Abs(a.width-b.width)
	swapped := math.Abs(a.length-b.width) + math.Abs(a.width-b.length)
	if math.Abs(d) > math.Pi/4 && swapped < same {
		d = foldHalf(d + math.Pi/2)
	}
	return math.Abs(d)
}

// diagnoseCentred is the drawn box at the cluster's PCA box centre: what the
// medoid reference costs.
func diagnoseCentred(t *l5tracks.TrackedObject, c *l5tracks.WorldCluster) (box, bool) {
	b := publishedBox(t)
	if c == nil || c.OBB == nil {
		return b, false
	}
	b.x, b.y = float64(c.OBB.CenterX), float64(c.OBB.CenterY)
	return b, true
}

// diagnoseTight is the drawn heading with the extents and centre of the
// points along it: it holds every point, so its area says what the heading
// costs.
func diagnoseTight(t *l5tracks.TrackedObject, c *l5tracks.WorldCluster) (box, bool) {
	b := publishedBox(t)
	if c == nil {
		return b, false
	}
	members := c.Members
	if len(members) == 0 {
		return b, false
	}
	cs, sn := math.Cos(b.psi), math.Sin(b.psi)
	aLo, aHi, nLo, nHi := math.Inf(1), math.Inf(-1), math.Inf(1), math.Inf(-1)
	for _, p := range members {
		a, n := p.X*cs+p.Y*sn, -p.X*sn+p.Y*cs
		aLo, aHi, nLo, nHi = math.Min(aLo, a), math.Max(aHi, a), math.Min(nLo, n), math.Max(nHi, n)
	}
	ma, mn := (aLo+aHi)/2, (nLo+nHi)/2
	return box{x: ma*cs - mn*sn, y: ma*sn + mn*cs, psi: b.psi, length: aHi - aLo, width: nHi - nLo}, true
}

// diagnosePCA is the cluster's own PCA box, as L4 measured it this frame.
func diagnosePCA(_ *l5tracks.TrackedObject, c *l5tracks.WorldCluster) (box, bool) {
	if c == nil || c.OBB == nil {
		return box{}, false
	}
	o := c.OBB
	return box{x: float64(o.CenterX), y: float64(o.CenterY), psi: float64(o.HeadingRad), length: float64(o.Length), width: float64(o.Width)}, true
}

func (s *scorer) keepTrace(t *l5tracks.TrackedObject, cluster *l5tracks.WorldCluster, boxes map[string]box, now int64) {
	tr := s.traces[t.TrackID]
	if tr == nil {
		tr = &trace{Track: t.TrackID}
		s.traces[t.TrackID] = tr
	}
	if len(tr.Frames) >= traceMaxFrames {
		return
	}
	speed := math.Hypot(float64(t.VX), float64(t.VY))
	tr.maxV = math.Max(tr.maxV, speed)
	f := traceFrame{TimeNs: now, Speed: speed, Boxes: map[string]box{}}
	for _, name := range []string{published, "km"} {
		if b, ok := boxes[name]; ok {
			f.Boxes[name] = b
		}
	}
	if cluster != nil {
		members := cluster.Members
		step := 1
		if len(members) > traceMaxPoints {
			step = (len(members) + traceMaxPoints - 1) / traceMaxPoints
		}
		for i := 0; i < len(members); i += step {
			f.Points = append(f.Points, [2]float64{members[i].X, members[i].Y})
		}
	}
	tr.Frames = append(tr.Frames, f)
}

// writeTraces writes the vehicle tracks that moved at 3 m/s or more for 20
// frames or more; a plot selects among them.
func (s *scorer) writeTraces(path string) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	enc := json.NewEncoder(f)
	ids := make([]string, 0, len(s.traces))
	for id := range s.traces {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	for _, id := range ids {
		tr := s.traces[id]
		tr.Class = s.class[id]
		if group(tr.Class) != "vehicle" || tr.maxV < 3 || len(tr.Frames) < 20 {
			continue
		}
		if err := enc.Encode(tr); err != nil {
			return err
		}
	}
	return nil
}

// diagnoseAtTrack only marks the variant; the frame loop fills it from the
// km box, which it computes first.
func diagnoseAtTrack(_ *l5tracks.TrackedObject, _ *l5tracks.WorldCluster) (box, bool) {
	return box{}, false
}

// Turn measure bounds.
const (
	turnHalfWindow   = 3
	turnMinChord     = 1.0
	turnMinSpeed     = 3.0
	turnMinRateRad   = 10 * math.Pi / 180
	straightMaxRate  = 3 * math.Pi / 180
	turnMaxWindowSec = 0.8
)

// turnErrors measures a track's drawn heading against its own centred
// course: the direction from the tracked position three frames back to three
// frames on, which a causal filter cannot see and so cannot lag. It returns
// the signed error in the turn's sense on turning frames (positive behind the
// turn), the same magnitudes, and the magnitudes on straight frames, all in
// degrees and modulo 180°.
func turnErrors(traj []trajPoint) (lag, abs, straight []float64) {
	n := len(traj)
	course := make([]float64, n)
	ok := make([]bool, n)
	for i := turnHalfWindow; i+turnHalfWindow < n; i++ {
		a, b := traj[i-turnHalfWindow], traj[i+turnHalfWindow]
		if float64(b.t-a.t)/1e9 > turnMaxWindowSec || math.Hypot(b.x-a.x, b.y-a.y) < turnMinChord {
			continue
		}
		course[i], ok[i] = math.Atan2(b.y-a.y, b.x-a.x), true
	}
	for i := 1; i+1 < n; i++ {
		if !ok[i] || !ok[i-1] || !ok[i+1] || traj[i].speed < turnMinSpeed {
			continue
		}
		dt := float64(traj[i+1].t-traj[i-1].t) / 1e9
		if dt <= 0 {
			continue
		}
		d := course[i+1] - course[i-1]
		rate := math.Atan2(math.Sin(d), math.Cos(d)) / dt
		e := foldHalf(course[i] - traj[i].psi)
		switch {
		case math.Abs(rate) >= turnMinRateRad:
			lag = append(lag, e*math.Copysign(1, rate)*180/math.Pi)
			abs = append(abs, math.Abs(e)*180/math.Pi)
		case math.Abs(rate) < straightMaxRate:
			straight = append(straight, math.Abs(e)*180/math.Pi)
		}
	}
	return lag, abs, straight
}

// slowLabelErrors counts a track's slow frames (0.5 to 3 m/s) that have a
// centred course over ±10 frames at least 1 m long, and those whose drawn
// axis is more than 60° from it: the box drawn across a slow vehicle.
func slowLabelErrors(traj []trajPoint) (frames, wrong int) {
	const half = 10
	for i := half; i+half < len(traj); i++ {
		p := traj[i]
		if p.speed < 0.5 || p.speed >= 3 {
			continue
		}
		a, b := traj[i-half], traj[i+half]
		if float64(b.t-a.t)/1e9 > 2.5 || math.Hypot(b.x-a.x, b.y-a.y) < 1 {
			continue
		}
		frames++
		if math.Abs(foldHalf(math.Atan2(b.y-a.y, b.x-a.x)-p.psi)) > 60*math.Pi/180 {
			wrong++
		}
	}
	return frames, wrong
}

func tenths(v []float64) []float64 {
	out := make([]float64, len(v))
	for i, x := range v {
		out[i] = math.Round(x*10) / 10
	}
	return out
}
