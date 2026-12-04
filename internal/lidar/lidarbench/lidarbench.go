//go:build pcap
// +build pcap

// Package lidarbench runs a PCAP through the full LiDAR L1–L6 tracking pipeline
// (foreground extraction → DBSCAN clustering → Kalman tracking → classification)
// purely to measure its performance, and compares the result against a committed
// baseline. It is the end-to-end perf-regression gate exercised by
// `make test-perf` and nightly CI; it writes and reads benchmark JSON whose
// schema matches the historical pcap-analyse -benchmark output, so existing
// baselines remain valid. It is a dev/CI tool, not part of the `velocity lidar`
// operational surface.
package lidarbench

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	radarassets "github.com/banshee-data/velocity.report"
	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/network"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"github.com/banshee-data/velocity.report/internal/lidar/l3grid"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l6objects"
)

const (
	// commitHashLength abbreviates git commit hashes in benchmark output.
	commitHashLength = 12
	// defaultFrameCapacity pre-allocates the per-frame timing slice.
	defaultFrameCapacity = 10000
	// bytesPerKB is the binary unit for byte-size formatting (1 KiB = 1024 B).
	bytesPerKB = 1024
)

var (
	loadBenchmarkPandarConfig = parse.LoadEmbeddedPandar40PConfig
	readBenchmarkBuildInfo    = debug.ReadBuildInfo
)

// Config holds the benchmark run parameters. Flag parsing lives in the caller.
type Config struct {
	PCAPFile        string
	OutputDir       string
	SensorID        string
	UDPPort         int
	StartSeconds    float64
	DurationSeconds float64
	destinationOnly bool

	// Tuning is the loaded tuning config (from -config); nil falls back to the
	// embedded defaults, so the measured pipeline matches live observation.
	Tuning *config.TuningConfig

	BenchmarkOutput string
	// PerCPUCopy also writes the benchmark document under the per-CPU
	// baseline name for this host's CPU model, beside BenchmarkOutput.
	PerCPUCopy      bool
	CompareBaseline string
	// HostClass overrides the detected performance-matrix row. Empty means
	// detect it.
	HostClass           string
	RegressionThreshold float64

	// MaxFramesOverBudgetPct is the share of frames allowed to exceed the
	// per-frame budget before the run fails, as a percentage. Nil means the
	// budget is not enforced.
	//
	// It is a pointer so that "unset" and "allow nothing" are different
	// states. As a plain float the zero value read as the strictest possible
	// setting, so every programmatic caller — the tests included — silently
	// got zero tolerance. That is not a hypothetical: it failed CI, where a
	// -race build with atomic coverage instrumentation puts 84% of frames
	// past a budget the same code clears comfortably when built normally.
	//
	// The budget is a statement about production throughput on real
	// hardware. An instrumented test binary cannot meet it and should not be
	// asked to, so enforcement is opt-in here and switched on by the CLI,
	// which is what the perf gate runs.
	MaxFramesOverBudgetPct *float64

	// WorkTolerance is the fraction by which a work counter may drift from
	// the baseline before the runs are treated as different workloads. Zero
	// selects DefaultWorkTolerance.
	//
	// It is a policy rather than a constant because how much drift is
	// meaningful depends on the measurement. An uninstrumented full-capture
	// run drifts under 0.01%; a bounded replay under -race drifts 20-40%,
	// because L3 settling still carries wall-clock terms and a slower machine
	// therefore settles at a different point in the capture.
	WorkTolerance float64

	// Repeats runs the benchmark this many times and reports the run whose
	// wall clock is the median. One sample on a shared CI runner is not a
	// measurement: five repeats of identical code on one machine spanned
	// 9 675-11 547 ms, a 19% range.
	Repeats int

	Quiet        bool
	ProgressSecs float64

	// ClustersOutput, when set, is a JSONL file receiving one line per
	// cluster: frame index, capture timestamp, centroid, bounding box and
	// point count. It exists so a parameter sweep can be scored against
	// reference annotations, which name objects by where they were and when.
	// The work counters alone say how many clusters a config produced, never
	// whether they were the real ones.
	ClustersOutput string

	// Experiments names the default-off L3 replay experiments the run
	// switches on, and ConfigureBackground applies them to the background
	// model before the first frame. The CLI fills both from -experiment so a
	// sweep can score them; the names are recorded in the benchmark JSON and
	// are part of the workload identity, so a run with experiments never
	// compares against a baseline without them. Both empty is the gate.
	Experiments         []string
	ConfigureBackground func(*l3grid.BackgroundManager) error
}

// result holds the pipeline counts gathered during a benchmark run.
type result struct {
	PCAPFile         string
	Duration         time.Duration
	DurationSecs     float64
	TotalPackets     int
	TotalPoints      int
	TotalFrames      int
	ForegroundPoints int
	BackgroundPoints int
	TotalClusters    int
	ConfirmedTracks  int
	// DistinctConfirmedTracks counts every track confirmed at any frame.
	DistinctConfirmedTracks int
	ProcessingTimeMs        int64
}

// FrameTimeStats holds the distribution of per-frame processing times.
type FrameTimeStats struct {
	MinMs   float64 `json:"min_ms"`
	MaxMs   float64 `json:"max_ms"`
	AvgMs   float64 `json:"avg_ms"`
	P50Ms   float64 `json:"p50_ms"`
	P95Ms   float64 `json:"p95_ms"`
	P99Ms   float64 `json:"p99_ms"`
	Samples int     `json:"samples"`
}

// WorkCounters records how much work the pipeline actually did, as opposed to
// how long it took. Without these a benchmark cannot tell a genuine regression
// from a run that quietly stopped detecting anything: the CI baseline
// committed in June 2026 measured 832 frames, zero foreground points and zero
// clusters, and read for three months as a healthy full-pipeline run.
type WorkCounters struct {
	Frames           int `json:"frames"`
	ForegroundPoints int `json:"foreground_points"`
	BackgroundPoints int `json:"background_points"`
	Clusters         int `json:"clusters"`
	// ConfirmedTracks is the peak concurrent confirmed-track count. It is
	// reported but not used as workload identity: it is a single-digit number
	// on a typical capture, where a proportional tolerance is meaningless.
	ConfirmedTracks int `json:"confirmed_tracks"`
	// DistinctConfirmedTracks is every track confirmed at any frame of the
	// run. Cumulative, it is large enough for the proportional tolerance, so
	// a changed confirmation rule refuses the comparison where the peak
	// cannot. Zero (absent) in a baseline captured before it was recorded,
	// which is then not compared on it.
	DistinctConfirmedTracks int `json:"distinct_confirmed_tracks,omitempty"`
}

// FrameBudget records the per-frame wall-clock ceiling and how often the run
// exceeded it. This is an absolute measure, not a comparison: a baseline can
// only say whether the pipeline got slower than it was, never whether it is
// fast enough for the sensor feeding it.
type FrameBudget struct {
	BudgetMs      float64 `json:"budget_ms"`
	FramesOver    int     `json:"frames_over"`
	FramesOverPct float64 `json:"frames_over_pct"`
	WorstMs       float64 `json:"worst_ms"`
}

// PerformanceMetrics captures the benchmark measurements. Committed baselines
// (internal/lidar/perf/baseline/*.json) decode into it, so existing field
// names and tags must not change without regenerating baselines; new fields
// may be added, and a baseline missing them is refused rather than compared.
type PerformanceMetrics struct {
	WallClockMs    int64          `json:"wall_clock_ms"`
	FrameTimeStats FrameTimeStats `json:"frame_time_stats"`

	FramesPerSecond  float64 `json:"frames_per_second"`
	PacketsPerSecond float64 `json:"packets_per_second"`
	PointsPerSecond  float64 `json:"points_per_second"`

	HeapAllocBytes  uint64 `json:"heap_alloc_bytes"`
	TotalAllocBytes uint64 `json:"total_alloc_bytes"`
	NumGC           uint32 `json:"num_gc"`
	GCPauseNs       uint64 `json:"gc_pause_ns"`

	PipelineTimeMs int64 `json:"pipeline_time_ms"`
	ClusterTimeMs  int64 `json:"cluster_time_ms"`
	TrackingTimeMs int64 `json:"tracking_time_ms"`
	ClassifyTimeMs int64 `json:"classify_time_ms"`

	Work        WorkCounters `json:"work"`
	FrameBudget FrameBudget  `json:"frame_budget"`
}

// SystemInfo captures host details for benchmark reproducibility.
type SystemInfo struct {
	GOOS   string `json:"goos"`
	GOARCH string `json:"goarch"`
	// HostClass names which cell of the performance matrix this run belongs
	// to: the deployment target, a developer machine, or a shared runner.
	//
	// GOOS and GOARCH nearly separate them today — darwin/arm64, linux/amd64,
	// linux/arm64 — but only by accident of which runners the project happens
	// to use. An ARM CI runner is linux/arm64 and so is the Pi, and at that
	// point the platform pair silently stops distinguishing a quiet
	// single-purpose device from a shared virtualised one. Their timings have
	// nothing to say about each other.
	HostClass string `json:"host_class,omitempty"`
	NumCPU    int    `json:"num_cpu"`
	// CPUModel names the processor, or the board on a Raspberry Pi. Hosted
	// runners of one class and CPU count are given different CPU generations
	// from job to job, and the same work takes a quarter longer on the slower
	// ones; without the model a baseline cannot say which it measured.
	CPUModel   string `json:"cpu_model,omitempty"`
	GoVersion  string `json:"go_version"`
	CommitHash string `json:"commit_hash,omitempty"`
}

// Host classes. These are the rows of the performance matrix.
const (
	// HostClassPi is the deployment target: a Raspberry Pi 4 running the
	// service. Its numbers are the only ones that answer "fast enough".
	HostClassPi = "pi"
	// HostClassMac is a developer workstation. Fast, quiet, and unlike
	// production in every way that matters, so it answers "did this change
	// make it slower" and nothing else.
	HostClassMac = "mac"
	// HostClassCI is a shared hosted runner: noisy, virtualised, and variable
	// between jobs. Useful for catching a large regression, useless for a
	// small one.
	HostClassCI = "ci"
)

// detectHostClass guesses the matrix row from the environment.
//
// It is a default, not an authority: -host-class overrides it, and the value
// is recorded in the document so a reader never has to re-derive it. The
// guess is deliberately crude, because being explicit is what matters and a
// clever heuristic would just fail silently in a new environment.
func detectHostClass() string {
	if os.Getenv("PERF_HOST_CLASS") != "" {
		return os.Getenv("PERF_HOST_CLASS")
	}
	// A hosted runner sets CI, and its noise dominates whatever hardware it
	// is pretending to be.
	if os.Getenv("CI") == "true" {
		return HostClassCI
	}
	switch {
	case runtime.GOOS == "darwin":
		return HostClassMac
	case runtime.GOOS == "linux" && runtime.GOARCH == "arm64":
		return HostClassPi
	default:
		return runtime.GOOS + "-" + runtime.GOARCH
	}
}

// BenchmarkResult is the JSON document written per run and read as a baseline.
//
// Profile and TuningFingerprint are the workload identity. A baseline records
// hardware (goos, goarch, num_cpu, cpu_model, go_version) and, before these fields,
// nothing at all about what it measured — so two runs with different layer
// depth or different tuning produced incomparable numbers and the file could
// not say which one you were holding.
type BenchmarkResult struct {
	Version           string               `json:"version"`
	Timestamp         string               `json:"timestamp"`
	PCAPFile          string               `json:"pcap_file"`
	Profile           string               `json:"profile"`
	TuningFingerprint string               `json:"tuning_fingerprint"`
	Experiments       []string             `json:"experiments,omitempty"`
	SystemInfo        SystemInfo           `json:"system_info"`
	Metrics           PerformanceMetrics   `json:"metrics"`
	RepeatSpread      *RepeatSpread        `json:"repeat_spread,omitempty"`
	Comparison        *BenchmarkComparison `json:"comparison,omitempty"`
}

// RepeatSpread records what a multi-run capture saw, so a baseline carries
// evidence of its own noise rather than being one sample presented as fact.
type RepeatSpread struct {
	Runs        int     `json:"runs"`
	WallClockMs []int64 `json:"wall_clock_ms"`
	MedianMs    int64   `json:"median_ms"`
	SpreadPct   float64 `json:"spread_pct"`
}

// BenchmarkComparison holds the diff against a baseline.
type BenchmarkComparison struct {
	BaselineFile string             `json:"baseline_file"`
	Regressions  []MetricDifference `json:"regressions,omitempty"`
	Improvements []MetricDifference `json:"improvements,omitempty"`
}

// MetricDifference is one metric's baseline→current change.
type MetricDifference struct {
	Metric        string  `json:"metric"`
	BaselineValue float64 `json:"baseline_value"`
	CurrentValue  float64 `json:"current_value"`
	ChangePercent float64 `json:"change_percent"`
}

// Run executes the benchmark and returns a process exit code: 0 on success, 1 on
// failure, or 1 when a baseline comparison detects a regression.
func Run(cfg Config) int {
	if cfg.PCAPFile == "" {
		fmt.Fprintln(os.Stderr, "Error: PCAP file is required")
		return 1
	}
	if _, err := os.Stat(cfg.PCAPFile); os.IsNotExist(err) {
		fmt.Fprintf(os.Stderr, "Error: PCAP file not found: %s\n", cfg.PCAPFile)
		return 1
	}
	if cfg.OutputDir != "" {
		if err := os.MkdirAll(cfg.OutputDir, 0o755); err != nil {
			log.Printf("Failed to create output directory: %v", err)
			return 1
		}
	}
	if cfg.Quiet {
		log.SetOutput(io.Discard)
	}

	res, metrics, spread, err := runRepeated(cfg)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Benchmark failed: %v\n", err)
		return 1
	}
	return handleBenchmarkOutput(cfg, res, metrics, spread)
}

// MeasureCapture replays datagrams addressed to the benchmark's UDP port and
// returns a summary without writing benchmark files or applying performance gates.
func MeasureCapture(cfg Config) (BenchmarkResult, error) {
	cfg.destinationOnly = true
	_, metrics, spread, err := runRepeated(cfg)
	if err != nil {
		return BenchmarkResult{}, err
	}
	return benchmarkResult(cfg, metrics, spread), nil
}

// runRepeated runs the benchmark cfg.Repeats times and returns the median run
// by wall clock, along with the spread across all runs.
//
// The median run is returned whole rather than a per-metric median, so every
// field in the emitted document came from the same execution and stays
// mutually consistent — a p95 from one run beside a heap figure from another
// would describe a run that never happened.
func runRepeated(cfg Config) (*result, *PerformanceMetrics, *RepeatSpread, error) {
	// Once, before any replay: every repeat builds its pipeline from the same
	// config, and a nil one resolves to the embedded defaults.
	if err := tuningOrEmbedded(cfg.Tuning).ValidateImplementedEngines(); err != nil {
		return nil, nil, nil, err
	}

	repeats := cfg.Repeats
	if repeats < 1 {
		repeats = 1
	}

	type run struct {
		res     *result
		metrics *PerformanceMetrics
	}
	runs := make([]run, 0, repeats)

	for i := 0; i < repeats; i++ {
		if repeats > 1 && !cfg.Quiet {
			fmt.Printf("Run %d of %d...\n", i+1, repeats)
		}
		res, metrics, err := runBenchmark(cfg)
		if err != nil {
			return nil, nil, nil, err
		}
		runs = append(runs, run{res: res, metrics: metrics})
	}

	sort.Slice(runs, func(i, j int) bool {
		return runs[i].metrics.WallClockMs < runs[j].metrics.WallClockMs
	})
	median := runs[len(runs)/2]

	if repeats == 1 {
		return median.res, median.metrics, nil, nil
	}

	spread := &RepeatSpread{
		Runs:        len(runs),
		WallClockMs: make([]int64, 0, len(runs)),
		MedianMs:    median.metrics.WallClockMs,
	}
	for _, r := range runs {
		spread.WallClockMs = append(spread.WallClockMs, r.metrics.WallClockMs)
	}
	if lo := spread.WallClockMs[0]; lo > 0 {
		hi := spread.WallClockMs[len(spread.WallClockMs)-1]
		spread.SpreadPct = float64(hi-lo) / float64(lo) * 100
	}
	return median.res, median.metrics, spread, nil
}

// runBenchmark replays the capture through the tracking pipeline with timing
// instrumentation and assembles the performance metrics.
func runBenchmark(cfg Config) (*result, *PerformanceMetrics, error) {
	cfg.DurationSeconds = normaliseReplayDuration(cfg.DurationSeconds)
	runtime.GC()
	var memBefore runtime.MemStats
	runtime.ReadMemStats(&memBefore)

	startTime := time.Now()

	parserConfig, err := loadBenchmarkPandarConfig()
	if err != nil {
		return nil, nil, fmt.Errorf("load parser config: %w", err)
	}
	parser := parse.NewPandar40PParser(*parserConfig)
	// Capture timestamps, not reception time. The benchmark is an offline
	// replay, and L3's warm-up, freeze and settling windows are durations: fed
	// system time they advance with how fast the machine happens to replay,
	// which makes the whole measurement a function of the runner.
	//
	// This is what the live PCAP path already does (see the server's data
	// source handler), and not doing it here is why the June 2026 baseline
	// recorded nothing at all: a 30-second warm-up measured in wall-clock time can
	// never elapse inside a five-second replay, so the grid never settled.
	parser.SetTimestampMode(parse.TimestampModeLiDAR)

	parseStart := time.Now()
	res := &result{PCAPFile: cfg.PCAPFile}
	stats := &analysisStats{}
	fb := newAnalysisFrameBuilder(cfg, res)
	if cfg.ConfigureBackground != nil {
		if err := cfg.ConfigureBackground(fb.bgManager); err != nil {
			return nil, nil, fmt.Errorf("apply experiments %v: %w", cfg.Experiments, err)
		}
	}
	if err := fb.openClusterDump(); err != nil {
		return nil, nil, err
	}
	defer fb.closeClusterDump()

	reader := wrapProgress(cfg, stats, "benchmark")
	var replayErr error
	if cfg.destinationOnly {
		replayErr = network.ReadPCAPFileToPort(context.Background(), cfg.PCAPFile, cfg.UDPPort,
			parser, fb, reader, cfg.StartSeconds, cfg.DurationSeconds)
	} else {
		replayErr = network.ReadPCAPFile(context.Background(), cfg.PCAPFile, cfg.UDPPort,
			parser, fb, reader, nil, cfg.StartSeconds, cfg.DurationSeconds, 0, 0, nil)
	}
	if replayErr != nil {
		return nil, nil, fmt.Errorf("read PCAP: %w", replayErr)
	}
	fb.finalise()
	pipelineTimeMs := time.Since(parseStart).Milliseconds()

	packets, points, duration := stats.getStats()
	res.TotalPackets = packets
	res.TotalPoints = points
	res.Duration = duration
	res.DurationSecs = duration.Seconds()

	wallClockMs := time.Since(startTime).Milliseconds()
	res.ProcessingTimeMs = wallClockMs

	// Collect before reading. HeapAlloc without a preceding collection is
	// whatever the heap happened to be mid-cycle: across five runs of
	// identical code over the same capture it read 18.8-40.0 MB, a 2.1x
	// spread, which is what produced the "+6763% heap regression" headline
	// the gate reported in September 2026. With the collection it is stable
	// to three significant figures.
	runtime.GC()
	var memAfter runtime.MemStats
	runtime.ReadMemStats(&memAfter)

	frameTimes, clusterNs, trackNs, classifyNs := fb.getBenchmarkData()
	wallSec := float64(wallClockMs) / 1000.0
	budgetMs := config.DefaultFrameBudgetMs
	if cfg.Tuning != nil {
		budgetMs = cfg.Tuning.GetFrameBudgetMs()
	}
	metrics := &PerformanceMetrics{
		WallClockMs:      wallClockMs,
		FrameTimeStats:   computeFrameTimeStats(frameTimes),
		FramesPerSecond:  perSecond(res.TotalFrames, wallSec),
		PacketsPerSecond: perSecond(res.TotalPackets, wallSec),
		PointsPerSecond:  perSecond(res.TotalPoints, wallSec),
		HeapAllocBytes:   memAfter.HeapAlloc,
		TotalAllocBytes:  memAfter.TotalAlloc - memBefore.TotalAlloc,
		NumGC:            memAfter.NumGC - memBefore.NumGC,
		GCPauseNs:        memAfter.PauseTotalNs - memBefore.PauseTotalNs,
		PipelineTimeMs:   pipelineTimeMs,
		ClusterTimeMs:    clusterNs / 1e6,
		TrackingTimeMs:   trackNs / 1e6,
		ClassifyTimeMs:   classifyNs / 1e6,
		Work: WorkCounters{
			Frames:           res.TotalFrames,
			ForegroundPoints: res.ForegroundPoints,
			BackgroundPoints: res.BackgroundPoints,
			Clusters:         res.TotalClusters,
			ConfirmedTracks:  res.ConfirmedTracks,

			DistinctConfirmedTracks: res.DistinctConfirmedTracks,
		},
		FrameBudget: computeFrameBudget(frameTimes, budgetMs),
	}
	return res, metrics, nil
}

// computeFrameBudget counts frames whose processing exceeded the per-frame
// ceiling. Beyond the ceiling the pipeline is in alarm territory: it is no
// longer keeping up with the sensor, and on a 10 Hz capture the next frame is
// already waiting.
func computeFrameBudget(frameTimes []float64, budgetMs float64) FrameBudget {
	fb := FrameBudget{BudgetMs: budgetMs}
	for _, ms := range frameTimes {
		if ms > fb.WorstMs {
			fb.WorstMs = ms
		}
		if budgetMs > 0 && ms > budgetMs {
			fb.FramesOver++
		}
	}
	if len(frameTimes) > 0 {
		fb.FramesOverPct = float64(fb.FramesOver) / float64(len(frameTimes)) * 100
	}
	return fb
}

// normaliseReplayDuration preserves the historical zero-value full-capture
// behaviour while retaining -1 as the explicit full-capture setting.
func normaliseReplayDuration(durationSeconds float64) float64 {
	if durationSeconds == 0 {
		return -1
	}
	return durationSeconds
}

func perSecond(count int, seconds float64) float64 {
	if seconds <= 0 {
		return 0
	}
	return float64(count) / seconds
}

// analysisStats implements network.PacketStatsInterface to count packets,
// points, and the wall-clock span of the read.
type analysisStats struct {
	mu       sync.Mutex
	packets  int
	points   int
	dropped  int
	firstPkt time.Time
	lastPkt  time.Time
}

func (s *analysisStats) AddPacket(int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.packets++
	now := time.Now()
	if s.firstPkt.IsZero() {
		s.firstPkt = now
	}
	s.lastPkt = now
}

func (s *analysisStats) AddDropped() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.dropped++
}

func (s *analysisStats) AddPoints(count int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.points += count
}

func (s *analysisStats) LogStats(bool) {}

func (s *analysisStats) getStats() (packets, points int, duration time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.packets, s.points, s.lastPkt.Sub(s.firstPkt)
}

// wrapProgress decorates inner with a wall-clock-paced progress line when
// cfg.ProgressSecs > 0.
func wrapProgress(cfg Config, inner network.PacketStatsInterface, label string) network.PacketStatsInterface {
	if cfg.ProgressSecs <= 0 {
		return inner
	}
	var size int64
	if fi, err := os.Stat(cfg.PCAPFile); err == nil {
		size = fi.Size()
	}
	interval := time.Duration(cfg.ProgressSecs * float64(time.Second))
	return network.NewProgressStats(inner, size, interval, label, os.Stderr)
}

// analysisFrameBuilder implements network.FrameBuilder, assembling complete
// rotations from raw blocks and timing each L4–L6 pipeline stage.
type analysisFrameBuilder struct {
	mu             sync.Mutex
	points         []l2frames.PointPolar
	lastRawAzimuth float64 // raw block azimuth (deg); -1 until first point
	frameStartTime time.Time
	frameCount     int

	bgManager  *l3grid.BackgroundManager
	tracker    *l5tracks.Tracker
	classifier *l6objects.TrackClassifier
	cfg        Config
	res        *result
	profile    config.Profile
	// keepMembers is whether L4 hands the tracker every cluster member, as
	// the server does for the same tuning.
	keepMembers bool

	clusterFile *os.File
	clusterOut  *bufio.Writer

	// confirmedSeen holds every track id confirmed so far.
	confirmedSeen map[string]bool

	frameTimes     []float64
	clusterTimeNs  int64
	trackTimeNs    int64
	classifyTimeNs int64
}

func newAnalysisFrameBuilder(cfg Config, res *result) *analysisFrameBuilder {
	return &analysisFrameBuilder{
		points:         make([]l2frames.PointPolar, 0, 50000),
		lastRawAzimuth: -1,
		bgManager:      createBackgroundManager(cfg.SensorID, cfg.Tuning),
		tracker:        createTracker(cfg.Tuning),
		classifier:     createClassifier(cfg.Tuning),
		cfg:            cfg,
		res:            res,
		profile:        benchProfile(cfg),
		keepMembers:    keepClusterMembers(cfg.Tuning),
		confirmedSeen:  map[string]bool{},
		frameTimes:     make([]float64, 0, defaultFrameCapacity),
	}
}

// benchProfile reads the depth the benchmark will run from the tuning config's
// engine selectors. A -profile flag reaches here by having already switched
// layers off in that config, so there is one source of truth rather than a
// flag and a config that can disagree.
func benchProfile(cfg Config) config.Profile {
	if cfg.Tuning != nil {
		return cfg.Tuning.Profile()
	}
	return config.ProfileFull
}

func (fb *analysisFrameBuilder) AddPointsPolar(points []l2frames.PointPolar) {
	fb.mu.Lock()
	defer fb.mu.Unlock()
	if len(points) == 0 {
		return
	}
	pktTime := time.Unix(0, points[0].Timestamp)
	if fb.frameStartTime.IsZero() {
		fb.frameStartTime = pktTime
	}
	// Detect frame completion on the monotonic RAW block azimuth (centi-degrees);
	// the per-point corrected azimuth swings ±~5° and shatters rotations.
	for _, p := range points {
		rawAz := float64(p.RawBlockAzimuth) / 100.0
		if fb.lastRawAzimuth >= 0 && fb.lastRawAzimuth > 270 && rawAz < 90 {
			if len(fb.points) > 0 {
				fb.processCurrentFrame()
				fb.frameCount++
			}
			fb.points = fb.points[:0]
			fb.frameStartTime = pktTime
		}
		fb.points = append(fb.points, p)
		fb.lastRawAzimuth = rawAz
	}
}

// SetMotorSpeed satisfies network.FrameBuilder. Frame boundaries come from the
// azimuth wrap, so the benchmark builder does not use motor speed.
func (fb *analysisFrameBuilder) SetMotorSpeed(uint16) {}

func msSince(t time.Time) float64 { return float64(time.Since(t).Nanoseconds()) / 1e6 }

// clusterRecord is one line of the cluster dump. Field names are short
// because a sweep writes one line per cluster per frame, and a long capture
// across hundreds of configs is the one place where that matters.
type clusterRecord struct {
	Frame  int     `json:"f"`
	TSNs   int64   `json:"t"`
	X      float32 `json:"x"`
	Y      float32 `json:"y"`
	Z      float32 `json:"z"`
	Length float32 `json:"l"`
	Width  float32 `json:"w"`
	Height float32 `json:"h"`
	Points int     `json:"n"`
}

// writeClusters appends this frame's clusters to the dump, when one was
// asked for. A write failure disables the dump and is reported once: a
// benchmark that has already replayed the capture should report what it
// measured rather than fail over an output file.
func (fb *analysisFrameBuilder) writeClusters(clusters []l4perception.WorldCluster) {
	if fb.clusterOut == nil {
		return
	}
	for _, c := range clusters {
		line, err := json.Marshal(clusterRecord{
			Frame: fb.frameCount, TSNs: fb.frameStartTime.UnixNano(),
			X: c.CentroidX, Y: c.CentroidY, Z: c.CentroidZ,
			Length: c.BoundingBoxLength, Width: c.BoundingBoxWidth, Height: c.BoundingBoxHeight,
			Points: c.PointsCount,
		})
		if err != nil {
			continue
		}
		if _, err := fb.clusterOut.Write(append(line, '\n')); err != nil {
			log.Printf("cluster dump stopped: %v", err)
			fb.clusterOut = nil
			return
		}
	}
}

// processCurrentFrame runs the accumulated points through foreground extraction,
// clustering, tracking, and classification, accumulating per-stage timing. The
// caller must hold fb.mu.
func (fb *analysisFrameBuilder) processCurrentFrame() {
	frameStart := time.Now()

	// Offline replay must pass the capture timestamp; the plain
	// ProcessFramePolarWithMask stamps time.Now() and is documented as the
	// live-caller entry point. Using it here made the workload depend on
	// machine speed: the same capture measured on two CI runners 27% apart in
	// wall clock produced foreground counts 11% apart and cluster counts 20%
	// apart, which the baseline identity check then correctly refused.
	mask, err := fb.bgManager.ProcessFramePolarWithMaskAt(fb.points, fb.frameStartTime)
	if err != nil || mask == nil {
		fb.frameTimes = append(fb.frameTimes, msSince(frameStart))
		return
	}
	foregroundPoints := l3grid.ExtractForegroundPoints(fb.points, mask)
	foregroundCount := len(foregroundPoints)

	fb.res.TotalFrames++
	fb.res.ForegroundPoints += foregroundCount
	fb.res.BackgroundPoints += len(fb.points) - foregroundCount
	if foregroundCount == 0 {
		fb.frameTimes = append(fb.frameTimes, msSince(frameStart))
		return
	}

	// Profile gate: l3-only stops here, mirroring the live pipeline's gate at
	// the same boundary. The two must agree on what a profile means, or the
	// benchmark measures a workload the deployment never runs.
	if !fb.profile.RunsLayer(4) {
		fb.frameTimes = append(fb.frameTimes, msSince(frameStart))
		return
	}

	worldPoints := l4perception.TransformToWorld(foregroundPoints, nil, fb.cfg.SensorID)

	clusterStart := time.Now()
	dbscanParams := l4perception.DefaultDBSCANParams()
	if fb.bgManager != nil {
		p := fb.bgManager.GetParams()
		if p.ForegroundMinClusterPoints > 0 {
			dbscanParams.MinPts = p.ForegroundMinClusterPoints
		}
		if p.ForegroundDBSCANEps > 0 {
			dbscanParams.Eps = float64(p.ForegroundDBSCANEps)
		}
	}
	// The members a measurement model reads, kept as the server keeps them,
	// so the gate times what the tuning will cost on a device.
	dbscanParams.KeepMembers = fb.keepMembers
	clusters := l4perception.DBSCAN(worldPoints, dbscanParams)
	atomic.AddInt64(&fb.clusterTimeNs, time.Since(clusterStart).Nanoseconds())
	fb.res.TotalClusters += len(clusters)
	fb.writeClusters(clusters)
	if len(clusters) == 0 {
		fb.frameTimes = append(fb.frameTimes, msSince(frameStart))
		return
	}

	// Profile gate: detect stops here. Clusters exist but no tracker state is
	// created, which is the distinction that justifies the profile.
	if !fb.profile.RunsLayer(5) {
		fb.frameTimes = append(fb.frameTimes, msSince(frameStart))
		return
	}

	trackStart := time.Now()
	fb.tracker.Update(clusters, fb.frameStartTime)
	atomic.AddInt64(&fb.trackTimeNs, time.Since(trackStart).Nanoseconds())

	confirmed := fb.tracker.GetConfirmedTracks()
	// Peak concurrent confirmed tracks. Assigning each frame's count left the
	// figure as whatever the final frame happened to hold, which described
	// nothing about the run.
	if n := len(confirmed); n > fb.res.ConfirmedTracks {
		fb.res.ConfirmedTracks = n
	}
	for _, tr := range confirmed {
		if !fb.confirmedSeen[tr.TrackID] {
			fb.confirmedSeen[tr.TrackID] = true
			fb.res.DistinctConfirmedTracks++
		}
	}

	if !fb.profile.RunsLayer(6) {
		fb.frameTimes = append(fb.frameTimes, msSince(frameStart))
		return
	}

	classifyStart := time.Now()
	for _, track := range confirmed {
		if track.ObjectClass == "" && track.ObservationCount >= 5 {
			fb.classifier.ClassifyAndUpdate(track)
		}
	}
	atomic.AddInt64(&fb.classifyTimeNs, time.Since(classifyStart).Nanoseconds())

	fb.frameTimes = append(fb.frameTimes, msSince(frameStart))
}

func (fb *analysisFrameBuilder) finalise() {
	fb.mu.Lock()
	defer fb.mu.Unlock()
	if len(fb.points) > 0 {
		fb.processCurrentFrame()
	}
	fb.closeClusterDump()
}

// openClusterDump creates the cluster dump before the replay starts, so a path
// that cannot be written fails the run rather than being discovered an hour in.
func (fb *analysisFrameBuilder) openClusterDump() error {
	if fb.cfg.ClustersOutput == "" {
		return nil
	}
	if dir := filepath.Dir(fb.cfg.ClustersOutput); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o750); err != nil {
			return fmt.Errorf("cluster dump directory: %w", err)
		}
	}
	f, err := os.Create(fb.cfg.ClustersOutput)
	if err != nil {
		return fmt.Errorf("cluster dump: %w", err)
	}
	fb.clusterFile = f
	fb.clusterOut = bufio.NewWriterSize(f, 1<<16)
	return nil
}

func (fb *analysisFrameBuilder) closeClusterDump() {
	if fb.clusterOut != nil {
		if err := fb.clusterOut.Flush(); err != nil {
			log.Printf("cluster dump flush: %v", err)
		}
		fb.clusterOut = nil
	}
	if fb.clusterFile != nil {
		if err := fb.clusterFile.Close(); err != nil {
			log.Printf("cluster dump close: %v", err)
		}
		fb.clusterFile = nil
	}
}

// getBenchmarkData returns the collected timing data. Call after finalise().
func (fb *analysisFrameBuilder) getBenchmarkData() (frameTimes []float64, clusterNs, trackNs, classifyNs int64) {
	fb.mu.Lock()
	defer fb.mu.Unlock()
	return fb.frameTimes, atomic.LoadInt64(&fb.clusterTimeNs),
		atomic.LoadInt64(&fb.trackTimeNs), atomic.LoadInt64(&fb.classifyTimeNs)
}

// createBackgroundManager builds the L3 model from tuning exactly as the live
// server does, so the measured pipeline matches live observation.
func createBackgroundManager(sensorID string, tuningCfg *config.TuningConfig) *l3grid.BackgroundManager {
	tuningCfg = tuningOrEmbedded(tuningCfg)
	bgConfig := l3grid.BackgroundConfigFromActiveTuning(tuningCfg)
	return l3grid.NewBackgroundManager(sensorID, 40, 1800, bgConfig.ToBackgroundParams(), nil)
}

// keepClusterMembers is whether the tuning's L5 reads every cluster member:
// the solid body with full members, or a box model that fits the rectangle.
func keepClusterMembers(tuningCfg *config.TuningConfig) bool {
	t := tuningOrEmbedded(tuningCfg)
	if t == nil || t.L5.CvKfV1 == nil {
		return false
	}
	l5 := t.L5.CvKfV1
	sb := l5.SolidBody
	return (sb != nil && sb.Enabled && sb.FullMembers) || l5.BoxModel.NeedsMembers()
}

// createTracker builds the L5 tracker from tuning exactly as the live server
// does, from the cv_kf_v1 block. A profile that switches L5 off carries no
// block, and TrackerConfigFromTuning answers nil with the zero config rather
// than dereferencing it; the profile gate in processCurrentFrame stops before
// the tracker, so that zero tracker is built but never run.
func createTracker(tuningCfg *config.TuningConfig) *l5tracks.Tracker {
	tuningCfg = tuningOrEmbedded(tuningCfg)
	return l5tracks.NewTracker(l5tracks.TrackerConfigFromTuning(tuningCfg.L5.CvKfV1))
}

// createClassifier builds the L6 classifier from tuning as the live server
// does. Its threshold is an L5 key; under a profile without L5 the active block
// is zero and the classifier falls back to its floor, unused for the same
// reason as the tracker.
func createClassifier(tuningCfg *config.TuningConfig) *l6objects.TrackClassifier {
	tuningCfg = tuningOrEmbedded(tuningCfg)
	return l6objects.NewTrackClassifierWithMinObservations(tuningCfg.GetMinObservationsForClassification())
}

// tuningOrEmbedded returns t when non-nil, else the embedded defaults (validated
// at build time, so a load failure is a build invariant).
func tuningOrEmbedded(t *config.TuningConfig) *config.TuningConfig {
	if t != nil {
		return t
	}
	cfg, err := config.LoadTuningConfigOrEmbedded(config.DefaultConfigPath, radarassets.TuningDefaults)
	if err != nil {
		panic(fmt.Sprintf("lidarbench: load embedded tuning: %v", err))
	}
	return cfg
}

func computeFrameTimeStats(frameTimes []float64) FrameTimeStats {
	if len(frameTimes) == 0 {
		return FrameTimeStats{}
	}
	sorted := make([]float64, len(frameTimes))
	copy(sorted, frameTimes)
	sort.Float64s(sorted)

	var sum float64
	for _, v := range sorted {
		sum += v
	}
	n := len(sorted)
	// Floor-based percentile indexing (consistent with l6objects percentiles);
	// for n >= 1, int(n*0.99) < n so the indices are in range.
	return FrameTimeStats{
		MinMs:   sorted[0],
		MaxMs:   sorted[n-1],
		AvgMs:   sum / float64(n),
		P50Ms:   sorted[int(float64(n)*0.50)],
		P95Ms:   sorted[int(float64(n)*0.95)],
		P99Ms:   sorted[int(float64(n)*0.99)],
		Samples: n,
	}
}

func getSystemInfo(hostClass string) SystemInfo {
	if hostClass == "" {
		hostClass = detectHostClass()
	}
	info := SystemInfo{
		GOOS:      runtime.GOOS,
		GOARCH:    runtime.GOARCH,
		HostClass: hostClass,
		NumCPU:    runtime.NumCPU(),
		CPUModel:  cpuModel(),
		GoVersion: runtime.Version(),
	}
	if buildInfo, ok := readBenchmarkBuildInfo(); ok {
		for _, setting := range buildInfo.Settings {
			if setting.Key == "vcs.revision" {
				if len(setting.Value) > commitHashLength {
					info.CommitHash = setting.Value[:commitHashLength]
				} else {
					info.CommitHash = setting.Value
				}
				break
			}
		}
	}
	return info
}

func benchmarkResult(cfg Config, metrics *PerformanceMetrics, spread *RepeatSpread) BenchmarkResult {
	return BenchmarkResult{
		Version:           "2.0",
		Timestamp:         time.Now().UTC().Format(time.RFC3339),
		PCAPFile:          filepath.Base(cfg.PCAPFile),
		Profile:           string(benchProfile(cfg)),
		TuningFingerprint: tuningFingerprint(cfg),
		Experiments:       cfg.Experiments,
		SystemInfo:        getSystemInfo(cfg.HostClass),
		Metrics:           *metrics,
		RepeatSpread:      spread,
	}
}

// handleBenchmarkOutput writes the benchmark JSON and, when a baseline is given,
// compares against it. Returns 1 when a regression is detected.
func handleBenchmarkOutput(cfg Config, res *result, metrics *PerformanceMetrics, spread *RepeatSpread) int {
	benchResult := benchmarkResult(cfg, metrics, spread)

	exitCode := 0

	// The budget check needs no baseline, and answers the question a relative
	// gate cannot: is the pipeline fast enough for the sensor? It runs only
	// when an allowance is configured, because an instrumented build cannot
	// meet a production throughput budget.
	if cfg.MaxFramesOverBudgetPct != nil {
		if err := checkFrameBudget(metrics.FrameBudget, *cfg.MaxFramesOverBudgetPct); err != nil {
			fmt.Fprintf(os.Stderr, "\n[FRAME BUDGET] %v\n", err)
			exitCode = 1
		}
	}

	if cfg.CompareBaseline != "" {
		choice, err := chooseBaseline(cfg.CompareBaseline, &benchResult, workTolerance(cfg))
		switch {
		case err != nil:
			// A comparison that was asked for and could not happen is a
			// failure, not a warning. Warnings go through log, which -quiet
			// sends to io.Discard, so this used to pass CI in silence.
			fmt.Fprintf(os.Stderr, "\n[BASELINE UNREADABLE] %v\n", err)
			exitCode = 1
		default:
			// Which baseline was read is part of the result, so it is printed
			// whether or not the run is quiet.
			fmt.Fprintf(os.Stderr, "\n[BASELINE] %s\n", choice.Notice)
			if choice.Identity != nil {
				fmt.Fprintf(os.Stderr, "\n[BASELINE REFUSED] %v\n", choice.Identity)
				fmt.Fprintf(os.Stderr,
					"Not reporting a regression: these runs did not measure the same workload.\n"+
						"Regenerate the baseline for this profile before reading any comparison.\n")
				exitCode = 1
			} else {
				comparison, hasRegression := compareMetrics(
					filepath.Base(choice.Path), choice.Baseline, metrics, cfg.RegressionThreshold)
				benchResult.Comparison = comparison
				printComparisonSummary(comparison, cfg.RegressionThreshold)
				if hasRegression {
					exitCode = 1
				}
			}
		}
	}

	outputPath := cfg.BenchmarkOutput
	if outputPath == "" {
		baseName := strings.TrimSuffix(filepath.Base(cfg.PCAPFile), filepath.Ext(cfg.PCAPFile))
		outputPath = filepath.Join(cfg.OutputDir, baseName+"_benchmark.json")
	}
	data, err := json.MarshalIndent(benchResult, "", "  ")
	if err != nil {
		log.Printf("Error marshaling benchmark result: %v", err)
		return 1
	}
	// A committed baseline is a text file, and the end-of-file hook would
	// otherwise add the newline to every capture before it could be committed.
	data = append(data, '\n')
	if err := os.WriteFile(outputPath, data, 0o644); err != nil {
		log.Printf("Error writing benchmark file: %v", err)
		return 1
	}
	if cfg.PerCPUCopy {
		if cpuPath := perCPUBaselinePath(outputPath, benchResult.SystemInfo.CPUModel); cpuPath == "" {
			fmt.Fprintf(os.Stderr, "\n[BASELINE] this host's CPU is not named; no per-CPU copy of %s written\n", outputPath)
		} else if err := os.WriteFile(cpuPath, data, 0o644); err != nil {
			log.Printf("Error writing the per-CPU copy: %v", err)
			return 1
		} else {
			fmt.Printf("Per-CPU copy: %s\n", cpuPath)
		}
	}

	if !cfg.Quiet {
		fmt.Printf("\nBenchmark results: %s\n", outputPath)
		printBenchmarkSummary(&benchResult)
	}
	return exitCode
}

// compareWithBaseline diffs current metrics against a baseline file, flagging
// changes beyond threshold as regressions or improvements.
func compareWithBaseline(baselinePath string, current *PerformanceMetrics, threshold float64) (*BenchmarkComparison, bool) {
	baseline, err := readBaseline(baselinePath)
	if err != nil {
		log.Printf("Warning: %v", err)
		return nil, false
	}
	return compareMetrics(filepath.Base(baselinePath), baseline, current, threshold)
}

// readBaseline loads and decodes a committed baseline document.
func readBaseline(path string) (*BenchmarkResult, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read baseline file: %w", err)
	}
	var baseline BenchmarkResult
	if err := json.Unmarshal(data, &baseline); err != nil {
		return nil, fmt.Errorf("failed to parse baseline file: %w", err)
	}
	return &baseline, nil
}

// workTolerance resolves the configured work-counter tolerance, treating the
// zero value as unset rather than as "allow no drift at all".
func workTolerance(cfg Config) float64 {
	if cfg.WorkTolerance <= 0 {
		return DefaultWorkTolerance
	}
	return cfg.WorkTolerance
}

// tuningFingerprint returns the fingerprint of the config this run measured.
func tuningFingerprint(cfg Config) string {
	if cfg.Tuning == nil {
		return ""
	}
	return cfg.Tuning.Fingerprint()
}

// compareMetrics diffs current metrics against an already-decoded baseline.
func compareMetrics(baselineName string, baseline *BenchmarkResult, current *PerformanceMetrics, threshold float64) (*BenchmarkComparison, bool) {
	comparison := &BenchmarkComparison{BaselineFile: baselineName}
	hasRegression := false

	// frames_per_second is deliberately absent: it is frames divided by the
	// same wall clock already gated above, so including it reported one
	// runner slowdown as two independent regressions. total_alloc_bytes is
	// present in its place — it is stable to under 1% across repeats, where
	// heap_alloc_bytes needed a forced collection before it meant anything.
	metricsToCompare := []struct {
		name        string
		baseline    float64
		current     float64
		higherIsBad bool
	}{
		{"wall_clock_ms", float64(baseline.Metrics.WallClockMs), float64(current.WallClockMs), true},
		{"frame_time_avg_ms", baseline.Metrics.FrameTimeStats.AvgMs, current.FrameTimeStats.AvgMs, true},
		{"frame_time_p95_ms", baseline.Metrics.FrameTimeStats.P95Ms, current.FrameTimeStats.P95Ms, true},
		{"heap_alloc_bytes", float64(baseline.Metrics.HeapAllocBytes), float64(current.HeapAllocBytes), true},
		{"total_alloc_bytes", float64(baseline.Metrics.TotalAllocBytes), float64(current.TotalAllocBytes), true},
		{"cluster_time_ms", float64(baseline.Metrics.ClusterTimeMs), float64(current.ClusterTimeMs), true},
		{"tracking_time_ms", float64(baseline.Metrics.TrackingTimeMs), float64(current.TrackingTimeMs), true},
	}

	for _, m := range metricsToCompare {
		diff, verdict := classifyMetricChange(m.name, m.baseline, m.current, m.higherIsBad, threshold)
		switch verdict {
		case verdictRegression:
			comparison.Regressions = append(comparison.Regressions, diff)
			hasRegression = true
		case verdictImprovement:
			comparison.Improvements = append(comparison.Improvements, diff)
		}
	}
	return comparison, hasRegression
}

// metricVerdict is the outcome of comparing one metric against its baseline.
type metricVerdict int

const (
	verdictUnchanged metricVerdict = iota
	verdictRegression
	verdictImprovement
)

// unboundedChangePercent stands in for a ratio against a zero baseline, which
// has no finite value. It is reported rather than skipped: the comparator used
// to `continue` past every zero-baseline metric, and cluster_time_ms and
// tracking_time_ms were both zero in the June 2026 baseline — so the two
// numbers that would have said "clustering is not running" were the two it
// ignored, for three months.
const unboundedChangePercent = 1e6

// classifyMetricChange decides whether one metric moved enough to matter.
// A zero baseline is handled rather than skipped: zero to non-zero is an
// unbounded increase, and non-zero to zero an unbounded decrease.
func classifyMetricChange(name string, baseline, current float64, higherIsBad bool, threshold float64) (MetricDifference, metricVerdict) {
	diff := MetricDifference{Metric: name, BaselineValue: baseline, CurrentValue: current}

	var changePercent float64
	switch {
	case baseline == 0 && current == 0:
		return diff, verdictUnchanged
	case baseline == 0:
		// Any appearance from nothing is unbounded growth.
		changePercent = unboundedChangePercent
	default:
		changePercent = (current - baseline) / baseline
	}
	diff.ChangePercent = changePercent * 100

	if higherIsBad {
		switch {
		case changePercent > threshold:
			return diff, verdictRegression
		case changePercent < -threshold:
			return diff, verdictImprovement
		}
		return diff, verdictUnchanged
	}
	switch {
	case changePercent < -threshold:
		return diff, verdictRegression
	case changePercent > threshold:
		return diff, verdictImprovement
	}
	return diff, verdictUnchanged
}

func printComparisonSummary(comparison *BenchmarkComparison, threshold float64) {
	fmt.Printf("\n========== Benchmark Comparison ==========\n")
	fmt.Printf("Baseline: %s\n", comparison.BaselineFile)
	fmt.Printf("Regression threshold: %.0f%%\n\n", threshold*100)

	if len(comparison.Regressions) > 0 {
		fmt.Printf("⚠️  REGRESSIONS DETECTED:\n")
		for _, r := range comparison.Regressions {
			fmt.Printf("  - %s: %.2f → %.2f (%+.1f%%)\n",
				r.Metric, r.BaselineValue, r.CurrentValue, r.ChangePercent)
		}
		fmt.Println()
	}
	if len(comparison.Improvements) > 0 {
		fmt.Printf("✓ Improvements:\n")
		for _, i := range comparison.Improvements {
			fmt.Printf("  - %s: %.2f → %.2f (%+.1f%%)\n",
				i.Metric, i.BaselineValue, i.CurrentValue, i.ChangePercent)
		}
		fmt.Println()
	}
	if len(comparison.Regressions) == 0 && len(comparison.Improvements) == 0 {
		fmt.Printf("✓ No significant changes detected.\n")
	}
	fmt.Println("===========================================")
}

func printBenchmarkSummary(result *BenchmarkResult) {
	metrics := &result.Metrics
	fmt.Printf("\n========== Benchmark Summary ==========\n")
	fmt.Printf("Profile: %s  tuning: %s\n", result.Profile, result.TuningFingerprint)
	if info := result.SystemInfo; info.CPUModel != "" {
		fmt.Printf("Host: %s, %d CPUs, %s\n", info.HostClass, info.NumCPU, info.CPUModel)
	}
	fmt.Printf("Work: frames=%d foreground=%d clusters=%d tracks=%d (distinct %d)\n",
		metrics.Work.Frames, metrics.Work.ForegroundPoints,
		metrics.Work.Clusters, metrics.Work.ConfirmedTracks, metrics.Work.DistinctConfirmedTracks)
	fmt.Printf("Wall clock time: %d ms\n", metrics.WallClockMs)
	fmt.Printf("Throughput: %.1f frames/sec, %.1f packets/sec\n",
		metrics.FramesPerSecond, metrics.PacketsPerSecond)
	fmt.Printf("Frame time: avg=%.2fms p50=%.2fms p95=%.2fms p99=%.2fms (n=%d)\n",
		metrics.FrameTimeStats.AvgMs, metrics.FrameTimeStats.P50Ms,
		metrics.FrameTimeStats.P95Ms, metrics.FrameTimeStats.P99Ms,
		metrics.FrameTimeStats.Samples)
	fmt.Printf("Pipeline: total=%dms cluster=%dms track=%dms classify=%dms\n",
		metrics.PipelineTimeMs, metrics.ClusterTimeMs, metrics.TrackingTimeMs, metrics.ClassifyTimeMs)
	fmt.Printf("Memory: heap=%s alloc=%s GC=%d (pause=%dµs)\n",
		formatBytes(metrics.HeapAllocBytes), formatBytes(metrics.TotalAllocBytes),
		metrics.NumGC, metrics.GCPauseNs/1000)
	fmt.Printf("Frame budget: %d of %d frames over %.0f ms (%.2f%%), worst %.1f ms\n",
		metrics.FrameBudget.FramesOver, metrics.FrameTimeStats.Samples,
		metrics.FrameBudget.BudgetMs, metrics.FrameBudget.FramesOverPct,
		metrics.FrameBudget.WorstMs)
	if result.RepeatSpread != nil {
		fmt.Printf("Repeats: %d runs, median %d ms, spread %.1f%% %v\n",
			result.RepeatSpread.Runs, result.RepeatSpread.MedianMs,
			result.RepeatSpread.SpreadPct, result.RepeatSpread.WallClockMs)
	}
	fmt.Println("=========================================")
}

func formatBytes(b uint64) string {
	if b < bytesPerKB {
		return fmt.Sprintf("%d B", b)
	}
	div, exp := uint64(bytesPerKB), 0
	for n := b / bytesPerKB; n >= bytesPerKB; n /= bytesPerKB {
		div *= bytesPerKB
		exp++
	}
	return fmt.Sprintf("%.1f %ciB", float64(b)/float64(div), "KMGTPE"[exp])
}

// DefaultWorkTolerance is the fraction by which a work counter may drift from
// the baseline before the two runs are treated as different workloads. Counts
// are near-deterministic for a given code, config and capture, so movement is a
// behaviour change; the tolerance exists so that a genuine but small detection
// improvement does not have to be re-baselined as an emergency.
const DefaultWorkTolerance = 0.10

// identityError reports that two benchmark runs are not comparable. It is
// deliberately distinct from a regression: a regression says the pipeline got
// slower, this says the question was never well formed.
type identityError struct {
	reasons []string
}

func (e *identityError) Error() string {
	return "baseline workload mismatch: " + strings.Join(e.reasons, "; ")
}

// checkWorkloadIdentity refuses to compare two runs that did not measure the
// same thing. This is the guard the September 2026 failure needed: the
// baseline it compared against had recorded 832 frames, zero foreground points
// and zero clusters, and every "regression" it reported was the cost of the
// pipeline finally doing its job.
func checkWorkloadIdentity(baseline *BenchmarkResult, current *BenchmarkResult, tolerance float64) error {
	var reasons []string

	if baseline.Profile == "" {
		reasons = append(reasons,
			"the baseline predates pipeline profiles and cannot state which layers it measured")
	} else if baseline.Profile != current.Profile {
		reasons = append(reasons, fmt.Sprintf("profile %q vs %q", baseline.Profile, current.Profile))
	}

	if baseline.TuningFingerprint == "" {
		reasons = append(reasons, "the baseline carries no tuning fingerprint")
	} else if baseline.TuningFingerprint != current.TuningFingerprint {
		reasons = append(reasons, fmt.Sprintf("tuning fingerprint %s vs %s",
			baseline.TuningFingerprint, current.TuningFingerprint))
	}

	if b, c := strings.Join(baseline.Experiments, ","), strings.Join(current.Experiments, ","); b != c {
		reasons = append(reasons, fmt.Sprintf("experiments [%s] vs [%s]", b, c))
	}

	// Compare capture basenames. A benchmark document records the base name,
	// but a baseline written by hand or by an older tool may carry a path,
	// and "../perf/pcap/kirk0.pcapng vs kirk0.pcapng" is not a workload
	// difference.
	if b, c := filepath.Base(baseline.PCAPFile), filepath.Base(current.PCAPFile); baseline.PCAPFile != "" && current.PCAPFile != "" && b != c {
		reasons = append(reasons, fmt.Sprintf("capture %s vs %s", b, c))
	}

	// Architecture is part of the workload identity, not a footnote. Timings
	// from arm64 say nothing about amd64, and a committed local baseline is
	// otherwise a trap for the next person to run the gate on a different
	// machine. CPU count, CPU model and Go version only warn: they shift the
	// numbers without making the comparison meaningless, and a hosted runner's
	// CPU model is not the job's to choose.
	if b, c := baseline.SystemInfo, current.SystemInfo; b.GOOS != "" || b.GOARCH != "" {
		switch {
		case b.GOOS != c.GOOS || b.GOARCH != c.GOARCH:
			reasons = append(reasons, fmt.Sprintf("platform %s/%s vs %s/%s",
				b.GOOS, b.GOARCH, c.GOOS, c.GOARCH))
		// Host class refuses even when the platform pair agrees, which is the
		// case the platform check cannot see: a Pi and an ARM runner are both
		// linux/arm64 and share nothing else.
		case b.HostClass != "" && c.HostClass != "" && b.HostClass != c.HostClass:
			reasons = append(reasons, fmt.Sprintf("host class %s vs %s", b.HostClass, c.HostClass))
		default:
			if b.HostClass == "" {
				log.Printf("Warning: baseline predates host classes and cannot say which machine it measured; platform alone is a weaker guarantee")
			}
			if b.NumCPU != 0 && b.NumCPU != c.NumCPU {
				log.Printf("Warning: baseline was captured on %d CPUs, this run has %d; timings are not directly comparable",
					b.NumCPU, c.NumCPU)
			}
			if b.CPUModel != "" && c.CPUModel != "" && b.CPUModel != c.CPUModel {
				log.Printf("Warning: baseline was captured on %s, this run is on %s; timings are not directly comparable",
					b.CPUModel, c.CPUModel)
			}
			if b.GoVersion != "" && b.GoVersion != c.GoVersion {
				log.Printf("Warning: baseline was captured with %s, this run uses %s",
					b.GoVersion, c.GoVersion)
			}
		}
	}

	reasons = append(reasons, workDifferences(baseline.Metrics.Work, current.Metrics.Work, tolerance)...)

	if len(reasons) > 0 {
		return &identityError{reasons: reasons}
	}
	return nil
}

// workDifferences reports the work counters that moved beyond tolerance.
func workDifferences(baseline, current WorkCounters, tolerance float64) []string {
	type counter struct {
		name              string
		baseline, current int
	}
	counters := []counter{
		{"frames", baseline.Frames, current.Frames},
		{"foreground_points", baseline.ForegroundPoints, current.ForegroundPoints},
		{"background_points", baseline.BackgroundPoints, current.BackgroundPoints},
		{"clusters", baseline.Clusters, current.Clusters},
	}

	// confirmed_tracks is recorded but deliberately not compared. It is the
	// peak concurrent track count — a single-digit number on this capture —
	// where a 10% tolerance is meaningless and any ±1 would refuse the
	// comparison. distinct_confirmed_tracks is the cumulative count that is
	// compared, once the baseline carries it.
	if baseline.DistinctConfirmedTracks > 0 {
		counters = append(counters, counter{"distinct_confirmed_tracks", baseline.DistinctConfirmedTracks, current.DistinctConfirmedTracks})
	}

	var out []string
	for _, c := range counters {
		if c.baseline == 0 && c.current == 0 {
			continue
		}
		if c.baseline == 0 || c.current == 0 {
			out = append(out, fmt.Sprintf("%s %d vs %d", c.name, c.baseline, c.current))
			continue
		}
		drift := math.Abs(float64(c.current-c.baseline)) / float64(c.baseline)
		if drift > tolerance {
			out = append(out, fmt.Sprintf("%s %d vs %d (%+.1f%%)",
				c.name, c.baseline, c.current, drift*100))
		}
	}
	return out
}

// checkFrameBudget reports whether too many frames breached the per-frame
// ceiling. Unlike every other check here it needs no baseline: it asks whether
// the pipeline is fast enough for the sensor, which no comparison against a
// previous run can answer.
func checkFrameBudget(budget FrameBudget, maxOverPct float64) error {
	if budget.BudgetMs <= 0 || budget.FramesOver == 0 {
		return nil
	}
	if budget.FramesOverPct <= maxOverPct {
		return nil
	}
	return fmt.Errorf(
		"%d frames (%.2f%%) exceeded the %.0f ms budget, above the %.2f%% allowance; worst frame %.1f ms",
		budget.FramesOver, budget.FramesOverPct, budget.BudgetMs, maxOverPct, budget.WorstMs)
}
