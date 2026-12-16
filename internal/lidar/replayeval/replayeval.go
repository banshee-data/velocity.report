// Package replayeval replays a captured PCAP offline through the full L1-L6
// perception pipeline and records the result as a VRLOG, without a server,
// a database, or a listening port.
//
// It exists because a VRLOG cannot answer the question a tracker change poses.
// A VRLOG stores decisions the pipeline already made, so replaying one shows
// what the old code concluded, not what the new code would conclude. Measuring
// a change to L4, L5 or L6 means re-running perception over the packets. Until
// now the only route to that was the live server's PCAP replay endpoint, which
// binds ports and shares state with whatever else the server is doing.
//
// The output is a VRLOG directory, so everything downstream already works:
// analysis.GenerateReport for metrics, analysis.CompareReports for A/B, and the
// macOS visualiser for looking at it.
package replayeval

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	radarassets "github.com/banshee-data/velocity.report"
	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/db"
	"github.com/banshee-data/velocity.report/internal/lidar/capseq"
	"github.com/banshee-data/velocity.report/internal/lidar/debug"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/network"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"github.com/banshee-data/velocity.report/internal/lidar/l3grid"
	"github.com/banshee-data/velocity.report/internal/lidar/l4bobserve"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l6objects"
	"github.com/banshee-data/velocity.report/internal/lidar/l8analytics"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints/recorder"
	"github.com/banshee-data/velocity.report/internal/lidar/pipeline"
	observationsqlite "github.com/banshee-data/velocity.report/internal/lidar/storage/sqlite"
	"github.com/banshee-data/velocity.report/internal/lidar/storage/vrlog"
	"github.com/banshee-data/velocity.report/internal/version"
)

// secondsToNanos converts a configured window in seconds to nanoseconds.
func secondsToNanos(seconds float64) int64 { return int64(math.Round(seconds * 1e9)) }

// ObservationWindow is the canonical window shared by the source declaration,
// persisted evidence and recording manifest. Duration 0 and -1 both mean EOF.
func (cfg Config) ObservationWindow() (l4bobserve.ReplayWindow, error) {
	for _, v := range []float64{cfg.StartSeconds, cfg.WarmupSeconds, cfg.DurationSeconds} {
		if math.IsNaN(v) || math.IsInf(v, 0) || math.Abs(v) >= float64(math.MaxInt64)/1e9 {
			return l4bobserve.ReplayWindow{}, fmt.Errorf("replay windows must be finite representable seconds")
		}
	}
	if cfg.StartSeconds < 0 || cfg.WarmupSeconds < 0 || cfg.WarmupSeconds > cfg.StartSeconds || (cfg.DurationSeconds < 0 && cfg.DurationSeconds != -1) {
		return l4bobserve.ReplayWindow{}, fmt.Errorf("invalid replay window: require start >= warmup >= 0 and duration >= 0 or -1 (EOF)")
	}
	w := l4bobserve.ReplayWindow{StartOffsetNanos: secondsToNanos(cfg.StartSeconds), WarmupNanos: secondsToNanos(cfg.WarmupSeconds), DurationNanos: secondsToNanos(max(cfg.DurationSeconds, 0))}
	if cfg.DurationSeconds > 0 && w.DurationNanos == 0 {
		return w, fmt.Errorf("positive replay duration is below nanosecond resolution")
	}
	return w, w.Validate()
}

// sha256Sum is a small helper so the provenance block reads in one line.
func sha256Sum(b []byte) []byte {
	sum := sha256.Sum256(b)
	return sum[:]
}

// schemaVersionOrUnknown reports the tuning config's parameter schema version,
// or "unknown" when the loaded config does not carry one.
func schemaVersionOrUnknown(cfg *config.TuningConfig) string {
	if cfg == nil {
		return "unknown"
	}
	return fmt.Sprintf("v%d", cfg.Version)
}

// offlineFrameBuilderConfig removes host wall-clock time from replay frame
// boundaries. Live builders need periodic cleanup when packets stop arriving;
// an offline reader has an explicit EOF and Close flushes its pending frames.
// Leaving the live timeout armed made an observation-heavy run finalise partial
// rotations that a faster repeat completed on azimuth wrap.
func offlineFrameBuilderConfig(sensorID string, callback func(*l2frames.LiDARFrame)) l2frames.FrameBuilderConfig {
	return l2frames.FrameBuilderConfig{
		SensorID:        sensorID,
		FrameCallback:   callback,
		FrameChCapacity: 32,
		BufferTimeout:   time.Duration(math.MaxInt64),
		CleanupInterval: time.Duration(math.MaxInt64),
	}
}

// Config holds the parameters for an offline perception replay.
type Config struct {
	// Context stops packet replay when an owning job is cancelled. A nil
	// context keeps the standalone command's background behaviour.
	Context context.Context
	// PCAPFile is the capture to replay. It remains available for callers with
	// one file; PCAPFiles is the ordered multi-file form.
	PCAPFile string
	// PCAPFiles is an ordered capture sequence. It is mutually exclusive with
	// PCAPFile. Each join is graded before replay and a broken join is refused.
	PCAPFiles []string
	// PCAPSHA256s optionally supplies the already-verified digests for
	// PCAPFiles, in the same order. A corpus runner may have just made an
	// immutable source manifest from these bytes; accepting that proof avoids
	// a second full disk read before the replay itself.
	PCAPSHA256s []string
	// CaptureSequence optionally supplies the already-validated ordered packet
	// sequence for PCAPFiles. It is useful to a two-pass corpus runner: packet
	// counting reads every capture, so the repeat must not do that exact work
	// again. Run still validates that it names this exact ordered file list.
	CaptureSequence *capseq.Sequence
	// OutDir is the directory the VRLOG is written into. Required.
	OutDir string
	// TuningFile is the tuning config to run with. Empty uses the default
	// path, falling back to the binary-embedded defaults. Pointing two runs at
	// two different files is how an A/B comparison is set up.
	TuningFile string
	// SensorID is stamped into the recording. Defaults to "pcap-replay".
	SensorID string
	// UDPPort filters packets in the capture. Callers should resolve 0 to a
	// detected port before calling.
	UDPPort int
	// StartSeconds and DurationSeconds window the replay. A zero duration
	// means the whole capture.
	StartSeconds    float64
	DurationSeconds float64
	// WarmupSeconds processes this much of the same capture before StartSeconds.
	// It does not record that prefix. Background and tracker state carry over.
	WarmupSeconds float64
	// RequireSettled fails if the grid is not settled at the scoring boundary.
	// This checks grid convergence, not whether the sensor was physically static.
	RequireSettled bool
	// IncludePoints records the point cloud in the VRLOG. This dominates the
	// output size, so it is off unless the recording is meant for the
	// visualiser rather than for metrics.
	IncludePoints bool
	// ForegroundOnly records classified foreground returns only, for operator
	// review. It changes recording payloads, never perception or estimates.
	ForegroundOnly bool
	// IncludeDebug records predictions, innovations, associations, and raw
	// cluster boxes alongside track estimates. Disabled by default.
	IncludeDebug bool
	// ProgressEvery logs a line every N frames. Zero disables progress logs.
	ProgressEvery int

	// ObservationDBPath enables immutable L4 observation storage. It is an
	// explicit offline output, never the server's live database. The clip
	// and calibration are required because names and an identity transform must
	// not be guessed from a sensor label.
	ObservationDBPath          string
	ClipID                     string
	ObservationCalibration     l4bobserve.Calibration
	ObservationMaxSamplePoints int
	// ObservationFrames opts into the foreground-complete evidence tap. It
	// receives one l4bobserve.FrameRecord for every frame the pipeline
	// processes, warm-up included, in sequence order and before L5 runs. Each
	// record is checked against the stream contract first; an invalid record,
	// a broken lineage or an error returned here fails the replay. It needs
	// ClipID and ObservationCalibration, and is independent of
	// ObservationDBPath. Records are delivered in memory; ObservationLogDir
	// writes the same records to disk.
	ObservationFrames func(l4bobserve.FrameRecord) error
	// FragmentJoinRecords receives, on each frame where the motion join
	// changed the partition, one record per joined cluster, warm-up included
	// (pipeline.FragmentJoinRecord; l4clus0011's merge reference). It
	// observes the join and changes no cluster. It needs a tuning file that
	// enables the join; the replay refuses it otherwise.
	FragmentJoinRecords func([]pipeline.FragmentJoinRecord)
	// ObservationLogDir writes the foreground-complete records to a new VRLOG
	// 1.x observation container at this path, which must not exist: the same
	// records ObservationFrames receives, warm-up included, and the two
	// compose. It needs ClipID and ObservationCalibration. The manifest
	// embeds the effective tuning, the capture files and the replay window.
	// Frames are committed by the durable writer as the tap produces them,
	// independently of L5. A replay that fails commits what was accepted and
	// ends the container with a failure generation naming why, so it cannot
	// pass for a complete extraction. Empty writes nothing.
	ObservationLogDir string
	// ObservationLogLimits overrides the container's declared limits; the
	// zero value uses vrlog.DefaultLimits.
	ObservationLogLimits vrlog.Limits
	// ObservationLogPolicy overrides the commit policy; zero fields take
	// vrlog's provisional defaults. A paused PCAP reader can be
	// backpressured, so ShedAfter is best left zero here.
	ObservationLogPolicy vrlog.CommitPolicy
	// ProfileEvidence includes exact frame-evidence persistence timings in the
	// returned Result. It is diagnostic-only and does not alter recorded data.
	ProfileEvidence bool
	// CampaignMetrics exports offline diagnostics separately from deterministic artifacts.
	CampaignMetrics bool
	// MeasurementSourceMode selects the replay's position model. Empty (or
	// medoid_v0) is the production medoid; obb_centre_v1 replays D2's candidate
	// for an acceptance comparison.
	MeasurementSourceMode l5tracks.MeasurementSource
	// UseSurfaceGround enables P11's settled-background, surface-relative
	// clipping. It remains opt-in while multi-site evidence is collected.
	UseSurfaceGround     bool
	SurfaceGroundFloor   float64
	SurfaceGroundCeiling float64
	// SurfaceGroundRegionMetres is the per-region ground-plane cell size; 0
	// uses l3grid.DefaultRegionSizeMetres. See TrackingPipelineConfig.
	SurfaceGroundRegionMetres float64
	// GroundSurfaceReport fits the same P11 surface once the background
	// settles and returns it in Result.GroundSurfaceFit, read and never
	// applied: the clip, the tracker and the parameter hash are those of the
	// same replay without it (ground0001).
	GroundSurfaceReport bool
	// Experiments switches on default-off, Go-level options by name; see
	// experiments.go. The list is normalised, folded into the parameter hash
	// and recorded in the run metadata. Empty leaves the replay exactly as
	// shipped, hash included.
	Experiments []string
	// ContinuityCoverage declares the sensor origin and where it can observe.
	// The continuity experiments that classify an absence (coast_support,
	// class_coast_bounds, occlusion_continuity) are refused without it, and
	// it is folded into the parameter hash only when one of them runs.
	ContinuityCoverage *ContinuityCoverage
	// UncertaintyReport writes uncertainty_calibration.json beside the
	// baseline: pre-gate NIS over the scoring window, G-UNC-1's label-free
	// checks, the gate-rejection outcomes and a per-stratum fit of the
	// adaptive noise model (l8analytics.BuildUncertaintyReport). It opens the
	// tracker's calibration window at the scoring boundary, which reads
	// tracker state and changes no estimate: the recording, the baseline and
	// the parameter hash are those of the same replay without it.
	UncertaintyReport bool
	// UncertaintyCalibrationFile loads a fitted coefficient table from an
	// earlier replay's uncertainty_calibration.json, typically of a fitting
	// partition, into the adaptive noise model. It requires the
	// adaptive_uncertainty experiment; its table ID is folded into the
	// parameter hash and written to the manifest.
	UncertaintyCalibrationFile string
	// Split names the frozen split the replay runs under and the role its
	// case holds there, and is written to the manifest. It is provenance
	// only: it changes no estimate and no hash.
	Split *SplitUse
	// TrackerTap, when set, is called after every tracker update with the
	// clusters the tracker was given, its cluster-to-track associations and
	// its active tracks, warm-up included (TrackerTapFrame.Scored says which).
	// It reads tracker state and changes no estimate and no hash: a
	// measurement tool scores the published geometry from it.
	TrackerTap func(TrackerTapFrame)
	// FilterStepObserver, when set, watches the tracker's filter-step record
	// beside the recording's filter record (l5tracks.FilterStepObservers),
	// attached before the first frame so every chain is seen whole. Like the
	// recorder it only reads, so it changes no estimate and no hash.
	FilterStepObserver l5tracks.FilterStepObserver
	// KeepClusterMembers hands every cluster its members for the frame
	// (l4perception.DBSCANParams.KeepMembers), for a TrackerTap that measures
	// against every return. Nothing but the solid body and the box model
	// reads them, so it changes no estimate of a replay without those.
	KeepClusterMembers bool
	// BackgroundLeak measures how much of the replay's tracked objects the
	// background keeps, in the published frames and in the settled
	// background at the end, and writes it to background_leak.json (see
	// BackgroundLeakReport). It reads the published frames and changes
	// nothing in them.
	BackgroundLeak bool
	// FrameTap, when set, is called with every frame the pipeline publishes,
	// warm-up included (FrameTapFrame.Scored says which): its returns, the
	// published mask, the confirmed tracks, the fitted surface and the L3 and
	// L4 settings it ran under. It reads them and changes no estimate and no
	// hash (l3bg0024's lower-body block).
	FrameTap func(FrameTapFrame)
	// FrameTapDecisions fills FrameTapFrame.Decisions.
	FrameTapDecisions bool
}

// TrackerTapFrame is one tracker update as Config.TrackerTap sees it. The
// clusters are the tracker's input, with their members when
// Config.KeepClusterMembers is set; Associations is indexed like Clusters and
// names the track each cluster updated, or is empty; Tracks are copies of the
// active tracks after the update. A frame with no clusters reaches the tap
// with Clusters empty.
type TrackerTapFrame struct {
	At           time.Time
	Scored       bool
	Clusters     []l5tracks.WorldCluster
	Associations []string
	Tracks       []*l5tracks.TrackedObject
}

// tapTracker calls a TrackerTap after each update of the tracker it wraps.
type tapTracker struct {
	l5tracks.TrackerInterface
	tap   func(TrackerTapFrame)
	start int64
}

func (t *tapTracker) RecordBaselineEmptyFrame() {
	if baseline, ok := t.TrackerInterface.(interface{ RecordBaselineEmptyFrame() }); ok {
		baseline.RecordBaselineEmptyFrame()
	}
}

func (t *tapTracker) Update(clusters []l5tracks.WorldCluster, at time.Time) {
	t.TrackerInterface.Update(clusters, at)
	t.tap(TrackerTapFrame{At: at, Scored: at.UnixNano() >= t.start, Clusters: clusters,
		Associations: t.GetLastAssociations(), Tracks: t.GetActiveTracks()})
}

// UpdateGap preserves the unavailable-input contract through the offline
// instrumentation wrapper instead of silently treating a gap as observed empty.
func (t *tapTracker) UpdateGap(at time.Time) {
	if gap, ok := t.TrackerInterface.(interface{ UpdateGap(time.Time) }); ok {
		gap.UpdateGap(at)
	} else {
		t.TrackerInterface.Update(nil, at)
	}
	t.tap(TrackerTapFrame{At: at, Scored: at.UnixNano() >= t.start, Tracks: t.GetActiveTracks()})
}

func (t *tapTracker) UpdatePoseGap(at time.Time, reason string) {
	t.TrackerInterface.(interface{ UpdatePoseGap(time.Time, string) }).UpdatePoseGap(at, reason)
	t.tap(TrackerTapFrame{At: at, Scored: at.UnixNano() >= t.start, Tracks: t.GetActiveTracks()})
}

func (t *tapTracker) AdvanceMisses(at time.Time) {
	t.TrackerInterface.AdvanceMisses(at)
	t.tap(TrackerTapFrame{At: at, Scored: at.UnixNano() >= t.start, Tracks: t.GetActiveTracks()})
}

// SplitUse is a replay's place in a frozen split: the split's digest and
// revision, the case and its role, and whether the run was declared a
// held-out score. The caller checks the use against the split's rules
// (annotation.FrozenSplit.CaseRoles) before replaying.
type SplitUse struct {
	SplitDigest string `json:"split_digest"`
	Revision    int    `json:"revision"`
	CaseID      string `json:"case_id"`
	Role        string `json:"role"`
	HeldOut     bool   `json:"held_out"`
}

// Result summarises a completed replay.
type Result struct {
	Steadiness          *l5tracks.SteadinessSummary
	FragmentJoin        *pipeline.FragmentJoinStats
	VRLOGPath           string
	FramesRead          int
	FramesEmpty         int
	FramesRecorded      int
	WarmupFrames        int
	Elapsed             time.Duration
	TuningFile          string
	SensorID            string
	SourcePCAP          string
	SourcePCAPs         []string
	ObservationSourceID string
	// SolidBody says the replay ran the solid body, from the tuning file's
	// l5.cv_kf_v1.solid_body block or the solid_body experiment, so a runner
	// knows to summarise its rows whichever way the arm was named.
	SolidBody bool
	// ObservationFrames counts foreground-complete records delivered to
	// Config.ObservationFrames or Config.ObservationLogDir.
	ObservationFrames int
	// ObservationLog is the closing summary of the container written to
	// Config.ObservationLogDir, or nil when none was requested, and
	// ObservationLogStats what its writer measured (publication latency,
	// bytes and files written). The stats vary run to run and are not in
	// the replay manifest.
	ObservationLog      *vrlog.Summary
	ObservationLogStats *vrlog.WriterStats
	EvidencePersistence *observationsqlite.FrameEvidenceStats
	// Refinement is the fixed_lag_rts experiment's comparison of the online
	// estimate with each refinement horizon, also written to
	// refinement_report.json. Nil without the experiment.
	Refinement *RefinementReport
	// GroundSurfaceFit is the P11 ground-plane fit reached during this
	// replay, when Config.UseSurfaceGround or Config.GroundSurfaceReport was
	// set, or the box_ground experiment ran, and the background settled in
	// time to fit one. Nil otherwise.
	GroundSurfaceFit *l3grid.RegionalGroundSurface
	// TimeDomain describes the capture-time stream the tracker consumed
	// across the processed window, warm-up included. It is also written to
	// replay_manifest.json.
	TimeDomain l5tracks.TimeDomainStats
	// Continuity describes the tracker's hypotheses over the scoring window:
	// what each instant rested on, how tracks ended, and the coast ages
	// closed and reached. It is also written to replay_manifest.json.
	Continuity l5tracks.ContinuityStats
	// Uncertainty is the report written when Config.UncertaintyReport was
	// set, and UncertaintySamples the window's samples behind it, so a caller
	// can pool several replays into one fit. Both nil otherwise.
	Uncertainty        *l8analytics.UncertaintyReport
	UncertaintySamples []l5tracks.UncertaintySample
	// Dwell is what the dwell policy (dwell_policy, or its _t40, _t60,
	// _t40_drift2m or _t40_median setting) absorbed over the whole processed
	// window, warm-up included, with the T and the stationary drift rule it
	// ran with; nil without one. The continuity
	// stats count only the scoring window's absorbed expiries. It is also
	// written to replay_manifest.json.
	Dwell *pipeline.DwellReport
	// BackgroundLeak is Config.BackgroundLeak's report, over the whole
	// processed window; nil without it.
	BackgroundLeak *BackgroundLeakReport
	// SettlingTrajectory is every convergence evaluation the background made
	// during its warm-up, in order: when, what it measured, and whether it
	// converged. Empty when convergence is not armed.
	SettlingTrajectory []l3grid.SettlingCheck
	// Settled says the background ended its own warm-up during the replay;
	// SettledAfterSeconds is when, by the frames' clock from the first
	// frame the background processed (BackgroundStartUnixNanos), and
	// SettledOnConvergence whether convergence rather than the ceiling ended
	// it (l3grid.BackgroundManager.SettledAfter). They read state and are
	// not in the replay manifest or the parameter hash.
	Settled                  bool
	SettledAfterSeconds      float64
	SettledOnConvergence     bool
	BackgroundStartUnixNanos int64
}

// recordingPublisher writes each adapted FrameBundle straight to a recorder.
// It stands in for the gRPC publisher, which is the only reason the pipeline
// normally needs a server to produce a VRLOG.
type recordingPublisher struct {
	rec              *recorder.Recorder
	mu               sync.Mutex
	recorded         int
	writeErr         error
	dropPoints       bool
	emptyFrames      int
	recordAfterNanos int64
	warmupFrames     int
}

// strictObservationSink turns the live pipeline's non-fatal persistence hook
// into a replay invariant. A server may continue publishing when an optional
// diagnostic store is briefly unavailable; an offline evidence run must never
// report a successful result after losing or revising a frozen observation.
type strictObservationSink struct {
	sink pipeline.DetectionObservationSink
	mu   sync.Mutex
	err  error
}

// strictFrameEvidenceSink makes the offline frame transaction a replay
// invariant. The pipeline logs optional persistence errors for live operation;
// this wrapper retains the first one so an evidence replay cannot succeed with
// a missing or partial frame.
type strictFrameEvidenceSink struct {
	sink pipeline.FrameEvidenceSink
	mu   sync.Mutex
	err  error
}

func (s *strictFrameEvidenceSink) InsertFrame(observations []l4bobserve.DetectionObservation, estimates []observationsqlite.FrameStateEstimate) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err != nil {
		return s.err
	}
	if err := s.sink.InsertFrame(observations, estimates); err != nil {
		s.err = err
		return err
	}
	return nil
}

func (s *strictFrameEvidenceSink) Err() error {
	if s == nil {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.err
}

func (s *strictFrameEvidenceSink) RecordFrameEvidenceFailure(err error) {
	if err == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err == nil {
		s.err = err
	}
}

// strictObservationFrameSink checks each foreground-complete record against
// the stream contract (dense sequence, ordered starts, the profile's per-frame
// guarantees) before the caller sees it, and retains the first failure,
// including a lineage break the tap reports, so the replay fails rather than
// delivering a stream with a silent fault.
//
// Two locks, because deliver is the caller's code. order serialises
// ObserveFrame, so validation and delivery stay in sequence order; it guards
// stream and is held across deliver. mu guards only frames and err and is
// never held while deliver runs, so a callback that reads the result or
// reports a failure cannot deadlock against the frame it is handling.
type strictObservationFrameSink struct {
	deliver func(l4bobserve.FrameRecord) error
	stream  *l4bobserve.StreamValidator
	order   sync.Mutex
	mu      sync.Mutex
	frames  int
	err     error
}

func (s *strictObservationFrameSink) ObserveFrame(record l4bobserve.FrameRecord) error {
	s.order.Lock()
	defer s.order.Unlock()
	if _, err := s.result(); err != nil {
		// The first failure is retained and fails the replay; returning it for
		// every later frame would only repeat it in the pipeline's log.
		return nil
	}
	if err := s.stream.AddFrame(record); err != nil {
		err = fmt.Errorf("observation frame stream: %w", err)
		s.RecordObservationFrameFailure(err)
		return err
	}
	if err := s.deliver(record); err != nil {
		s.RecordObservationFrameFailure(err)
		return err
	}
	s.mu.Lock()
	s.frames++
	s.mu.Unlock()
	return nil
}

func (s *strictObservationFrameSink) RecordObservationFrameFailure(err error) {
	if err == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err == nil {
		s.err = err
	}
}

func (s *strictObservationFrameSink) result() (int, error) {
	if s == nil {
		return 0, nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.frames, s.err
}

func (s *strictObservationSink) Insert(observation l4bobserve.DetectionObservation) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.err != nil {
		return s.err
	}
	if err := s.sink.Insert(observation); err != nil {
		s.err = err
		return err
	}
	return nil
}

func (s *strictObservationSink) Err() error {
	if s == nil {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.err
}

func (p *recordingPublisher) Publish(frame interface{}) {
	bundle, ok := frame.(*l9endpoints.FrameBundle)
	if !ok || bundle == nil {
		return
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if bundle.TimestampNanos < p.recordAfterNanos {
		p.warmupFrames++
		return
	}
	if p.writeErr != nil {
		return
	}
	if p.dropPoints {
		// Metrics runs do not need the cloud, and it is the bulk of the file.
		bundle.PointCloud = nil
	}
	if bundle.Tracks == nil || len(bundle.Tracks.Tracks) == 0 {
		p.emptyFrames++
	}
	if err := p.rec.Record(bundle); err != nil {
		p.writeErr = err
	}
	p.recorded++
}

// Run replays the capture through the perception pipeline and writes a VRLOG.
//
// Nothing here touches a database or a socket. Track persistence is disabled
// explicitly rather than by leaving DB nil, so that a future pipeline change
// that starts assuming a DB fails loudly here instead of writing into the
// production store during an analysis run.
func Run(cfg Config) (*Result, error) {
	return run(cfg, defaultRuntime())
}

// captureFiles resolves the backwards-compatible single-file form into the
// ordered sequence used by the evaluator. Keeping this small check separate
// makes it impossible for an accidental CLI merge to silently replay the same
// first file twice.
func captureFiles(cfg Config) ([]string, error) {
	if cfg.PCAPFile != "" && len(cfg.PCAPFiles) != 0 {
		return nil, fmt.Errorf("PCAPFile and PCAPFiles are mutually exclusive")
	}
	files := cfg.PCAPFiles
	if len(files) == 0 && cfg.PCAPFile != "" {
		files = []string{cfg.PCAPFile}
	}
	if len(files) == 0 {
		return nil, fmt.Errorf("PCAPFile or PCAPFiles is required")
	}
	for _, file := range files {
		if strings.TrimSpace(file) == "" {
			return nil, fmt.Errorf("capture path is required")
		}
	}
	return append([]string(nil), files...), nil
}

// captureSequence probes capture-time bounds and refuses a list whose supplied
// order does not match packet order. Source identity deliberately binds the
// supplied order, so replay must not quietly sort a mistaken list for it.
func captureSequence(files []string, udpPort int) (*capseq.Sequence, error) {
	segments := make([]capseq.Segment, 0, len(files))
	for _, file := range files {
		packets, err := network.CountPCAPPackets(file, udpPort)
		if err != nil {
			return nil, fmt.Errorf("inspect capture %s: %w", file, err)
		}
		if packets.Count == 0 {
			return nil, fmt.Errorf("capture %s has no packets on UDP port %d", file, udpPort)
		}
		segments = append(segments, capseq.Segment{
			Path: file, FirstPacket: time.Unix(0, packets.FirstTimestampNs),
			LastPacket: time.Unix(0, packets.LastTimestampNs), PacketCount: packets.Count,
		})
	}
	sequence, err := capseq.Build(segments, capseq.DefaultTolerances())
	if err != nil {
		return nil, fmt.Errorf("build capture sequence: %w", err)
	}
	for i, segment := range sequence.Segments {
		if segment.Path != files[i] {
			return nil, fmt.Errorf("capture files are not in packet-time order: %q precedes %q", segment.Path, files[i])
		}
	}
	if !sequence.Continuous() {
		broken := sequence.BrokenSeams()[0]
		return nil, fmt.Errorf("capture sequence has an unusable join %s → %s (%s, gap %s)",
			broken.Before, broken.After, broken.Grade, broken.Gap)
	}
	return sequence, nil
}

// PrepareCaptureSequence validates packet-time order and joins once for an
// offline caller that will replay the same captures more than once.
func PrepareCaptureSequence(files []string, udpPort int) (*capseq.Sequence, error) {
	return captureSequence(files, udpPort)
}

func configuredCaptureSequence(cfg Config, files []string) (*capseq.Sequence, error) {
	if cfg.CaptureSequence == nil {
		return captureSequence(files, cfg.UDPPort)
	}
	sequence := cfg.CaptureSequence
	if len(sequence.Segments) != len(files) {
		return nil, fmt.Errorf("CaptureSequence has %d segments for %d capture files", len(sequence.Segments), len(files))
	}
	for i, segment := range sequence.Segments {
		if segment.Path != files[i] {
			return nil, fmt.Errorf("CaptureSequence path %q at position %d does not match capture %q", segment.Path, i, files[i])
		}
	}
	if !sequence.Continuous() {
		return nil, fmt.Errorf("CaptureSequence is not continuous")
	}
	return sequence, nil
}

func rawSHA256(digest string) (string, error) {
	const prefix = "sha256:"
	if !strings.HasPrefix(digest, prefix) || len(digest) != len(prefix)+64 {
		return "", fmt.Errorf("invalid capture digest %q", digest)
	}
	return strings.TrimPrefix(digest, prefix), nil
}

// poseSnapshotStore preserves the pre-step L3 snapshot beside the replay.
type poseSnapshotStore struct {
	path string
	err  error
}

func (s *poseSnapshotStore) InsertBgSnapshot(snapshot *l3grid.BgSnapshot) (int64, error) {
	if s.err == nil {
		s.err = writeJSONFile(s.path, snapshot)
	}
	return 0, s.err
}

func captureSHA256s(cfg Config, runtime replayRuntime, files []string) ([]string, []string, error) {
	if len(cfg.PCAPSHA256s) != 0 && len(cfg.PCAPSHA256s) != len(files) {
		return nil, nil, fmt.Errorf("PCAPSHA256s has %d digests for %d capture files", len(cfg.PCAPSHA256s), len(files))
	}
	digests := make([]string, len(files))
	raw := make([]string, len(files))
	for i, file := range files {
		var err error
		if len(cfg.PCAPSHA256s) != 0 {
			digests[i] = cfg.PCAPSHA256s[i]
		} else {
			digests[i], err = runtime.hashFile(file)
			if err != nil {
				return nil, nil, fmt.Errorf("hash capture %s: %w", file, err)
			}
		}
		raw[i], err = rawSHA256(digests[i])
		if err != nil {
			return nil, nil, err
		}
	}
	return digests, raw, nil
}

func run(cfg Config, runtime replayRuntime) (*Result, error) {
	start := time.Now()

	pcapFiles, err := captureFiles(cfg)
	if err != nil {
		return nil, err
	}
	if cfg.OutDir == "" {
		return nil, fmt.Errorf("OutDir is required")
	}
	observationWindow, err := cfg.ObservationWindow()
	if err != nil {
		return nil, err
	}
	// Use exactly the declared nanosecond window throughout packet planning;
	// inputs that canonicalise to one identity must produce one effective plan.
	cfg.StartSeconds = float64(observationWindow.StartOffsetNanos) / 1e9
	cfg.WarmupSeconds = float64(observationWindow.WarmupNanos) / 1e9
	if cfg.DurationSeconds > 0 {
		cfg.DurationSeconds = float64(observationWindow.DurationNanos) / 1e9
	}
	if entries, err := os.ReadDir(cfg.OutDir); err == nil && len(entries) != 0 {
		return nil, fmt.Errorf("output directory must be empty: %s", cfg.OutDir)
	} else if err != nil && !os.IsNotExist(err) {
		return nil, fmt.Errorf("inspect output directory: %w", err)
	}
	if cfg.ContinuityCoverage != nil {
		if err := cfg.ContinuityCoverage.Validate(); err != nil {
			return nil, err
		}
	}
	if cfg.SensorID == "" {
		cfg.SensorID = "pcap-replay"
	}
	if cfg.DurationSeconds == 0 {
		cfg.DurationSeconds = -1
	}
	if cfg.MeasurementSourceMode != "" && cfg.MeasurementSourceMode != l5tracks.MeasurementMedoidV0 && cfg.MeasurementSourceMode != l5tracks.MeasurementOBBCentreV1 {
		return nil, fmt.Errorf("unsupported measurement source mode %q", cfg.MeasurementSourceMode)
	}
	if cfg.TuningFile == "" {
		cfg.TuningFile = config.DefaultConfigPath
	}
	experiments, err := NormaliseExperiments(cfg.Experiments)
	if err != nil {
		return nil, err
	}
	if err := ValidateBackgroundExperiments(experiments); err != nil {
		return nil, err
	}
	// Built here, before any capture is read, so naming two of its settings
	// is refused at once; nil without any of them.
	dwell, err := dwellPolicyFor(experiments)
	if err != nil {
		return nil, err
	}
	noiseCalibration, err := loadUncertaintyCalibration(cfg.UncertaintyCalibrationFile, experiments)
	if err != nil {
		return nil, err
	}
	if hasExperiment(experiments, ExperimentNearEdgeTrack) && cfg.UncertaintyReport {
		// The pre-gate report evaluates the medoid gate, which a body-centre
		// track under near_edge_track no longer uses.
		return nil, fmt.Errorf("replay experiment %s does not combine with the uncertainty report, whose pre-gate residuals are the medoid gate's", ExperimentNearEdgeTrack)
	}
	if hasExperiment(experiments, ExperimentSolidBody) && cfg.ObservationDBPath == "" {
		// Allowed, because a corpus runner's determinism repeat keeps the
		// experiment list and drops the database, and the solid body never
		// changes the tracks the repeat compares. But nothing it computes is
		// written, so say so rather than let the arm look like it produced
		// solid bodies.
		log.Printf("experiment %s without an observation database: solid bodies are computed from the medoid only and not written", ExperimentSolidBody)
	}

	tuningCfg, err := config.LoadTuningConfigOrEmbedded(cfg.TuningFile, radarassets.TuningDefaults)
	if err != nil {
		return nil, fmt.Errorf("load tuning config %s: %w", cfg.TuningFile, err)
	}
	if err := tuningCfg.ValidateImplementedEngines(); err != nil {
		return nil, fmt.Errorf("tuning config %s: %w", cfg.TuningFile, err)
	}
	if err := fragmentJoinTrackMembershipRefusal(experiments, tuningCfg.GetFragmentJoin()); err != nil {
		return nil, fmt.Errorf("tuning config %s: %w", cfg.TuningFile, err)
	}
	if j := tuningCfg.GetFragmentJoin(); cfg.FragmentJoinRecords != nil && (j == nil || !j.Enabled) {
		return nil, fmt.Errorf("tuning config %s: fragment join records need l4.dbscan_xy_v1.fragment_join enabled", cfg.TuningFile)
	}
	sequence, err := configuredCaptureSequence(cfg, pcapFiles)
	if err != nil {
		return nil, err
	}
	firstTimestampNs := sequence.Start.UnixNano()
	lastTimestampNs := sequence.End.UnixNano()
	scoreStart := firstTimestampNs + observationWindow.StartOffsetNanos
	if scoreStart < firstTimestampNs || scoreStart > lastTimestampNs {
		return nil, fmt.Errorf("scoring window starts outside capture")
	}
	pcapHashes, rawHashes, err := captureSHA256s(cfg, runtime, pcapFiles)
	if err != nil {
		return nil, err
	}

	scottFixture := hasExperiment(experiments, ExperimentScottPoseFixture)
	if scottFixture && (len(rawHashes) != 1 || !strings.HasPrefix(rawHashes[0], "dd5eb90c12f41828")) {
		return nil, fmt.Errorf("%s requires the Scott evidence cut with SHA-256 prefix dd5eb90c12f41828", ExperimentScottPoseFixture)
	}
	if err := os.MkdirAll(cfg.OutDir, 0o755); err != nil {
		return nil, fmt.Errorf("create out dir %s: %w", cfg.OutDir, err)
	}
	warnIfSharedVolume(pcapFiles, []string{cfg.OutDir, cfg.ObservationDBPath})

	// --- L1: parser ---
	parserCfg, err := runtime.loadParser()
	if err != nil {
		return nil, fmt.Errorf("load parser config: %w", err)
	}
	parser := parse.NewPandar40PParser(*parserCfg)
	elevations := parse.ElevationsFromConfig(parserCfg)

	// --- L3: background model ---
	bgMgr, err := runtime.background(cfg.SensorID, tuningCfg, elevations)
	if err != nil {
		return nil, err
	}
	bgMgr.SetSourcePath(strings.Join(pcapFiles, "\n"))
	if err := ApplyBackgroundExperiments(bgMgr, experiments); err != nil {
		return nil, err
	}

	// --- L5, L6 ---
	trackerCfg, err := trackerConfigFor(tuningCfg.L5.CvKfV1, cfg.MeasurementSourceMode, experiments, cfg.ContinuityCoverage)
	if err != nil {
		return nil, err
	}
	tracker := l5tracks.NewTracker(trackerCfg)
	if noiseCalibration != nil {
		tracker.UpdateConfig(func(c *l5tracks.TrackerConfig) { c.MeasurementNoiseCalibration = noiseCalibration })
	}
	classifier := l6objects.NewTrackClassifierWithMinObservations(
		tuningCfg.GetMinObservationsForClassification())

	// --- Recorder + publisher ---
	rec, err := runtime.newRecorder(cfg.OutDir, cfg.SensorID)
	if err != nil {
		return nil, fmt.Errorf("create recorder: %w", err)
	}
	// Close also on provenance failures before frame processing begins. Recorder
	// Close is idempotent; the explicit close below still reports finalisation errors.
	defer rec.Close()
	pub := &recordingPublisher{rec: rec, dropPoints: !cfg.IncludePoints, recordAfterNanos: scoreStart}
	adapter := replayFrameAdapter(cfg)

	// Provenance. Without it a recording cannot say which code and which
	// parameters produced it, which is the one thing an A/B corpus has to be
	// able to answer. The live path takes these from the run-config store in
	// the database; there is no database here, so they are derived from the
	// tuning file actually loaded and from the build stamp.
	paramsJSON, err := runtime.marshal(tuningCfg)
	if err != nil {
		return nil, fmt.Errorf("marshal tuning config for provenance: %w", err)
	}
	// Experiments change the estimator without changing the tuning file, so
	// they are hashed with it. With none selected the suffix is empty and the
	// hash is the one every earlier replay of this tuning file produced.
	// A fitted noise table changes the estimator the same way, and is hashed
	// by its content address.
	hashInput := append(append([]byte{}, paramsJSON...), experimentsHashSuffix(experiments)...)
	hashInput = append(hashInput, calibrationHashSuffix(noiseCalibration)...)
	// A declaration is applied when a continuity experiment classifies by it
	// or the solid body takes its sensor origin from it.
	coverageApplied := cfg.ContinuityCoverage != nil &&
		(needsCoverage(experiments) || hasExperiment(experiments, ExperimentSolidBody))
	hashInput = append(hashInput, coverageHashSuffix(cfg.ContinuityCoverage, coverageApplied)...)
	paramsHash := "sha256:" + hex.EncodeToString(sha256Sum(hashInput))

	rec.SetDeterministicConfig(
		"",         // no run-config row exists offline
		"",         // nor a param-set row
		paramsHash, // config and params are the same object here
		paramsHash,
		schemaVersionOrUnknown(tuningCfg),
		"replay", // distinguishes these from effective/requested run configs
		version.Version,
		version.GitSHA,
		paramsJSON,
	)
	rec.SetProvenance("pcap", filepath.Base(pcapFiles[0]), paramsHash, 0)

	var frameEvidenceSink *strictFrameEvidenceSink
	var frameEvidenceStore *observationsqlite.FrameEvidenceStore
	var regionMap *regionEvidence
	var evidenceDB observationsqlite.DBClient
	var observationSourceID, observationCalibrationID string
	maxSamplePoints := tuningCfg.L4.ActiveCommon().MaxSamplePoints
	// Both evidence outputs bind the same explicit identities; neither may
	// guess a clip or an identity transform from a sensor label.
	wantFrames := cfg.ObservationFrames != nil || cfg.ObservationLogDir != ""
	extractorID := "l4.dbscan_xy/v1/" + paramsHash
	if cfg.ObservationDBPath != "" || wantFrames {
		if err := validateObservationIdentity(cfg); err != nil {
			return nil, err
		}
		observationSourceID, err = l4bobserve.SourceID(l4bobserve.CaptureSource{
			ClipID: cfg.ClipID, CapturePaths: pcapFiles, CaptureSHA256s: rawHashes,
			ExtractorID: extractorID, Window: &observationWindow,
		})
		if err != nil {
			return nil, fmt.Errorf("derive observation source identity: %w", err)
		}
		observationCalibrationID, err = l4bobserve.CalibrationID(cfg.ObservationCalibration)
		if err != nil {
			return nil, fmt.Errorf("derive observation calibration identity: %w", err)
		}
	}
	if cfg.ObservationDBPath != "" {
		// Only the reduced SQLite records carry a per-cluster sample; the
		// foreground-complete tap needs none, so it leaves this cap alone.
		if cfg.ObservationMaxSamplePoints <= 0 || cfg.ObservationMaxSamplePoints > 1024 {
			return nil, fmt.Errorf("ObservationMaxSamplePoints must be between 1 and 1024 when ObservationDBPath is set")
		}
		maxSamplePoints = cfg.ObservationMaxSamplePoints
		database, err := openOfflineEvidenceDB(cfg.ObservationDBPath)
		if err != nil {
			return nil, fmt.Errorf("open observation database: %w", err)
		}
		defer database.Close()
		evidenceDB = database
		// The offline database owns one transaction per completed frame. It
		// persists both pre-association L4 evidence and the L5 records derived
		// from it; a failed frame therefore cannot leave a partial corpus.
		frameEvidenceStore = observationsqlite.NewFrameEvidenceStore(database)
		defer frameEvidenceStore.Close()
		frameEvidenceSink = &strictFrameEvidenceSink{sink: frameEvidenceStore}
		// The L3 region map, which the per-region overrides read, goes in
		// beside the frame evidence; see regionEvidence.
		regionMap = newRegionEvidence(bgMgr, database)
	}

	// --- Pipeline ---
	// The frame-rate throttle is left off. It exists to stop a real-time
	// replay flooding a live gRPC client, and dropping frames here would make
	// two runs of the same capture disagree for reasons unrelated to the
	// change under test. Determinism matters more than throughput offline.
	disablePersistence := &atomic.Bool{}
	disablePersistence.Store(true)
	stateObservationModelID := stateObservationModelFor(experiments, tuningNearEdge(tuningCfg), cfg.MeasurementSourceMode)
	surfaceSettings, err := surfaceGroundFor(cfg, tuningCfg, experiments)
	if err != nil {
		return nil, err
	}
	useSurfaceGround := surfaceSettings != nil && surfaceSettings.Enabled

	pipeCfg := &pipeline.TrackingPipelineConfig{
		ScottPoseFixture:          scottFixture,
		BackgroundManager:         bgMgr,
		Tracker:                   tracker,
		Classifier:                classifier,
		SensorID:                  cfg.SensorID,
		VisualiserPublisher:       pub,
		VisualiserAdapter:         adapter,
		DisableTrackPersistence:   disablePersistence,
		MaxClusterDiameter:        tuningCfg.GetMaxClusterDiameter(),
		MinClusterDiameter:        tuningCfg.GetMinClusterDiameter(),
		MaxClusterAspectRatio:     tuningCfg.GetMaxClusterAspectRatio(),
		ClusterCentre:             tuningCfg.GetClusterCentre(),
		FragmentJoin:              tuningCfg.GetFragmentJoin(),
		FragmentJoinTrackerConfig: tracker.GetConfig,
		// Refused above unless the tuning file enables the join it widens.
		FragmentJoinTrackMembership: hasExperiment(experiments, ExperimentFragmentJoinTrackMembership),
		HeightBandFloor:             tuningCfg.GetHeightBandFloor(),
		HeightBandCeiling:           tuningCfg.GetHeightBandCeiling(),
		RemoveGround:                tuningCfg.GetRemoveGround(),
		UseSurfaceGround:            useSurfaceGround,
		SurfaceGround:               surfaceSettings,
		GroundSurfaceForTracker:     hasExperiment(experiments, ExperimentBoxGround),
		GroundSurfaceForReport:      cfg.GroundSurfaceReport,
		SurfaceGroundFloor:          cfg.SurfaceGroundFloor,
		SurfaceGroundCeiling:        cfg.SurfaceGroundCeiling,
		SurfaceGroundRegionMetres:   cfg.SurfaceGroundRegionMetres,
		DensityPreservingCap:        hasExperiment(experiments, ExperimentDensityCap),
		BorderClasses:               hasExperiment(experiments, ExperimentBorderClasses),
		HeldToL4:                    hasExperiment(experiments, ExperimentHeldToL4),
		RadiusGraph:                 hasExperiment(experiments, ExperimentRadiusGraphXY) || hasExperiment(experiments, ExperimentRadiusGraphXYOverlap),
		RadiusGraphOverlap:          hasExperiment(experiments, ExperimentRadiusGraphXYOverlap),
		Dwell:                       dwell,
		RangeAdaptiveEps:            hasExperiment(experiments, ExperimentRangeAdaptiveEps),
		MaxSamplePoints:             maxSamplePoints,
		KeepClusterMembers:          cfg.KeepClusterMembers || solidBodyFullMembers(tuningCfg.L5.CvKfV1, experiments) || boxModelMembers(tuningCfg.L5.CvKfV1),
		ObservationSourceID:         observationSourceID,
		ObservationCalibrationID:    observationCalibrationID,
		StateEstimatorID:            "cv_kf_v1",
		StateObservationModelID:     stateObservationModelID,
		StateParameterHash:          paramsHash,
	}
	if frameEvidenceSink != nil {
		pipeCfg.FrameEvidenceSink = frameEvidenceSink
	}
	var fragmentJoinStats *pipeline.FragmentJoinStats
	if j := tuningCfg.GetFragmentJoin(); j != nil && j.Enabled {
		fragmentJoinStats = &pipeline.FragmentJoinStats{}
		pipeCfg.OnFragmentJoin = fragmentJoinStats.Observe
		pipeCfg.OnFragmentJoinRecords = cfg.FragmentJoinRecords
	}
	var observationFrameSink *strictObservationFrameSink
	var observationLog *vrlog.Writer
	observationLogFailure := "replay stopped before the observation log was closed"
	if wantFrames {
		if cfg.ObservationLogDir != "" {
			files := make([]vrlog.CaptureFile, len(pcapFiles))
			for i := range pcapFiles {
				files[i] = vrlog.CaptureFile{Path: pcapFiles[i], SHA256: rawHashes[i]}
			}
			observationLog, err = vrlog.Create(cfg.ObservationLogDir, vrlog.Manifest{
				Capture: vrlog.CaptureIdentity{SensorID: cfg.SensorID, SourceType: "pcap"},
				Extraction: vrlog.ExtractionIdentity{
					SourceID: observationSourceID, CalibrationID: observationCalibrationID,
					// The tap's own coordinate frame; see newObservationFrameTap.
					CoordinateFrame: "site/" + cfg.SensorID,
					ClipID:          cfg.ClipID, CaptureFiles: files, ExtractorID: extractorID,
					Window: vrlog.SourceWindow(observationWindow),
				},
				Calibration: cfg.ObservationCalibration,
				Limits:      cfg.ObservationLogLimits,
				Commit:      cfg.ObservationLogPolicy,
				Provenance: vrlog.Provenance{BuildVersion: version.Version, BuildGitSHA: version.GitSHA, Writer: "replayeval",
					ParamsHash: paramsHash, ParamsSchemaVersion: schemaVersionOrUnknown(tuningCfg), Experiments: experiments},
				Metadata: []vrlog.MetadataObject{vrlog.NewMetadataObject("tuning", "application/json", paramsJSON)},
			})
			if err != nil {
				return nil, fmt.Errorf("create observation log: %w", err)
			}
			// A no-op once closed. On any early return, what was accepted is
			// committed and a failure generation records why the replay did
			// not finish.
			defer func() { _ = observationLog.Fail(observationLogFailure) }()
		}
		deliver := cfg.ObservationFrames
		if observationLog != nil {
			deliver = func(record l4bobserve.FrameRecord) error {
				if err := observationLog.AppendFrame(record); err != nil {
					return fmt.Errorf("observation log: %w", err)
				}
				if cfg.ObservationFrames != nil {
					return cfg.ObservationFrames(record)
				}
				return nil
			}
		}
		observationFrameSink = &strictObservationFrameSink{
			deliver: deliver,
			stream:  l4bobserve.NewStreamValidator(l4bobserve.ForegroundComplete()),
		}
		pipeCfg.ObservationFrameSink = observationFrameSink
	}
	var groundSurfaceFit atomic.Pointer[l3grid.RegionalGroundSurface]
	if useSurfaceGround || pipeCfg.GroundSurfaceForTracker || pipeCfg.GroundSurfaceForReport {
		pipeCfg.GroundSurfaceFit = &groundSurfaceFit
	}
	// The refinement harness observes the tracker's filter record; it is
	// attached before the first frame so every chain is seen whole.
	var refinement *refinementHarness
	if hasExperiment(experiments, ExperimentFixedLagRTS) {
		var identity *pipeline.RefinedEstimateIdentity
		if frameEvidenceSink != nil {
			identity = &pipeline.RefinedEstimateIdentity{
				SourceID: observationSourceID, CalibrationID: observationCalibrationID,
				OnlineEstimatorID: pipeCfg.StateEstimatorID, ObservationModelID: stateObservationModelID,
				OnlineParamHash: paramsHash,
			}
		}
		refinement, err = newRefinementHarness(float64(tracker.Config.MeasurementNoise), scoreStart, paramsHash,
			stateObservationModelID, identity, evidenceDB)
		if err != nil {
			return nil, fmt.Errorf("apply %s: %w", ExperimentFixedLagRTS, err)
		}
	}
	// The recording keeps the tracker's filter record beside its chunks
	// (recorder.FilterRecordFile), so a scene export of it can draw the
	// smoothed trail; the refinement harness, when on, watches the same
	// frames. Attached before the first frame so every chain is seen whole.
	filterRecord, err := recorder.NewFilterRecordWriter(cfg.OutDir, recorder.FilterRecordHeader{
		SensorID: cfg.SensorID, EstimatorID: pipeCfg.StateEstimatorID, ScottPoseFixture: pipeCfg.ScottPoseFixture,
	})
	if err != nil {
		return nil, fmt.Errorf("record filter steps: %w", err)
	}
	// Idempotent, as the recorder's is: the explicit close below reports
	// what this one would swallow on an early return.
	defer filterRecord.Close()
	observers := l5tracks.FilterStepObservers{filterRecord}
	if refinement != nil {
		observers = append(observers, refinement)
	}
	if cfg.FilterStepObserver != nil {
		observers = append(observers, cfg.FilterStepObserver)
	}
	tracker.SetFilterStepObserver(observers)
	if cfg.IncludeDebug {
		collector := debug.NewDebugCollector()
		collector.SetEnabled(true)
		tracker.DebugCollector = collector
		pipeCfg.DebugCollector = collector
	}
	var campaign *campaignTracker
	if cfg.CampaignMetrics {
		campaign = &campaignTracker{TrackerInterface: tracker, start: scoreStart, left: map[int64]bool{}, intervals: map[int64]*confirmationInterval{},
			inputCap: pipeline.DBSCANInputCap(bgMgr.GetParams().ForegroundMaxInputPoints)}
		pipeCfg.Tracker = campaign
	}
	if cfg.TrackerTap != nil {
		pipeCfg.Tracker = &tapTracker{TrackerInterface: pipeCfg.Tracker, tap: cfg.TrackerTap, start: scoreStart}
	}
	var leak *backgroundLeak
	if cfg.BackgroundLeak {
		leak = newBackgroundLeak(bgMgr)
		pipeCfg.VisualiserAdapter = &leakAdapter{inner: adapter, tracker: pipeCfg.Tracker, leak: leak}
	}
	if cfg.FrameTap != nil {
		inner := pipeCfg.VisualiserAdapter.(interface {
			pipeline.VisualiserAdapter
			AdaptEmptyFrameWithMask(frame *l2frames.LiDARFrame, mask []bool) interface{}
		})
		floor := pipeCfg.HeightBandFloor
		if floor == 0 && pipeCfg.HeightBandCeiling == 0 {
			floor = l4perception.DefaultHeightBandFilter().FloorHeightM
		}
		tap := &frameTapAdapter{inner: inner, tracker: pipeCfg.Tracker, tap: cfg.FrameTap, start: scoreStart,
			bm: bgMgr, floor: floor}
		bgMgr.SetDecisionTrace(cfg.FrameTapDecisions)
		if pipeCfg.GroundSurfaceFit != nil {
			tap.surface = pipeCfg.GroundSurfaceFit
		}
		pipeCfg.VisualiserAdapter = tap
		pipeCfg.L3MaskObserver = tap.observeL3
	}
	var preStepSnapshot poseSnapshotStore
	if scottFixture {
		preStepSnapshot.path = filepath.Join(cfg.OutDir, "pre_bump_grid.json")
		pipeCfg.PoseSnapshotStore = &preStepSnapshot
	}
	pipelineCallback, err := pipeCfg.BuildFrameCallback()
	if err != nil {
		return nil, fmt.Errorf("build the tracking pipeline: %w", err)
	}

	var frameCount int
	var lastFrameTime time.Time
	var boundaryChecked, settledAtBoundary bool
	frameCallback := func(frame *l2frames.LiDARFrame) {
		if frame == nil {
			return
		}
		frameCount++
		lastFrameTime = frame.StartTimestamp
		// Check before consuming the first scored frame: the scored observation
		// cannot itself be used to certify its own warm-up.
		if !boundaryChecked && frame.StartTimestamp.UnixNano() >= scoreStart {
			boundaryChecked = true
			tracker.BeginTrackingBaseline()
			if cfg.UncertaintyReport {
				tracker.BeginUncertaintyCalibration()
			}
			settledAtBoundary = bgMgr.IsSettlingComplete()
			if cfg.RequireSettled && !settledAtBoundary {
				pub.mu.Lock()
				pub.writeErr = fmt.Errorf("background not settled at scoring boundary")
				pub.mu.Unlock()
			}
		}
		started := time.Now()
		pipelineCallback(frame)
		if campaign != nil {
			campaign.recordFrame(frame.StartTimestamp.UnixNano(), time.Since(started).Seconds())
		}
		regionMap.observe(frame.StartTimestamp)
		refinement.flush()
		if cfg.ProgressEvery > 0 && frameCount%cfg.ProgressEvery == 0 {
			log.Printf("frame=%d recorded=%d", frameCount, pub.recorded)
		}
	}

	fb := l2frames.NewFrameBuilderDI(offlineFrameBuilderConfig(cfg.SensorID, frameCallback))

	// Back-pressure instead of frame dropping. In the default mode the
	// FrameBuilder discards a frame when the callback channel is full, which
	// is correct for a live sensor and fatal here: the PCAP reader outruns
	// clustering and tracking, so frames are lost at a rate that depends on
	// how busy the machine is. Two runs of the same capture then disagree for
	// reasons unrelated to whatever is being tested, and the absolute figures
	// describe a timing-dependent subset of the capture rather than the
	// capture. pcapsplit and the server's own analysis mode both set this for
	// the same reason.
	fb.SetBlockOnFrameChannel(true)

	log.Printf("replaying %d capture file(s) (port %d) through the perception pipeline", len(pcapFiles), cfg.UDPPort)
	processingDuration := cfg.DurationSeconds
	if processingDuration > 0 {
		processingDuration += cfg.WarmupSeconds
	}
	steps, err := sequence.Plan(cfg.StartSeconds-cfg.WarmupSeconds, processingDuration)
	if err != nil {
		return nil, fmt.Errorf("plan replay window: %w", err)
	}
	// Unpaced unless a test asks otherwise. Pacing is a wall-clock concern
	// and must not change a single track; the replay-equivalence test sets
	// runtime.pacedSpeed to prove it.
	replayContext := cfg.Context
	if replayContext == nil {
		replayContext = context.Background()
	}
	_, replayErr := network.ReadPCAPSequence(replayContext, steps, network.SequenceReplayConfig{
		UDPPort: cfg.UDPPort, Parser: parser, FrameBuilder: fb,
		Paced: network.RealtimeReplayConfig{SpeedMultiplier: runtime.pacedSpeed},
	})

	// Drain before closing the recorder, or the tail of the capture is lost.
	fb.Close()
	if replayErr == nil {
		replayErr = preStepSnapshot.err
	}

	var refinementReport *RefinementReport
	if refinement != nil {
		var refinementErr error
		refinementReport, refinementErr = refinement.finish(observationSourceID)
		if refinementErr != nil && replayErr == nil {
			replayErr = refinementErr
		}
	}

	if cerr := runtime.closeRecorder(rec); cerr != nil && replayErr == nil {
		replayErr = fmt.Errorf("close recording: %w", cerr)
	}
	if cerr := filterRecord.Close(); cerr != nil && replayErr == nil {
		replayErr = fmt.Errorf("close filter record: %w", cerr)
	}
	if frameEvidenceErr := frameEvidenceSink.Err(); frameEvidenceErr != nil && replayErr == nil {
		replayErr = fmt.Errorf("store frame evidence: %w", frameEvidenceErr)
	}
	observationFrames, observationFrameErr := observationFrameSink.result()
	if observationFrameErr != nil && replayErr == nil {
		replayErr = fmt.Errorf("observation frames: %w", observationFrameErr)
	}
	// All frame callbacks and refinement writes have finished. Consolidate
	// and sync the WAL before returning a recording that an exporter can use.
	if evidenceDB != nil {
		if cerr := runtime.checkpointEvidence(evidenceDB); cerr != nil && replayErr == nil {
			replayErr = cerr
		}
	}
	if replayErr != nil {
		observationLogFailure = "pcap replay failed: " + replayErr.Error()
		return nil, fmt.Errorf("pcap replay: %w", replayErr)
	}
	var observationLogSummary *vrlog.Summary
	var observationLogStats *vrlog.WriterStats
	if observationLog != nil {
		summary, err := observationLog.Close()
		if err != nil {
			return nil, fmt.Errorf("close observation log: %w", err)
		}
		stats := observationLog.Stats()
		observationLogSummary, observationLogStats = &summary, &stats
	}
	if pub.writeErr != nil {
		return nil, fmt.Errorf("record frame: %w", pub.writeErr)
	}
	if pub.recorded == 0 {
		return nil, fmt.Errorf("replay produced no frames: check the UDP port filter (%d) and the capture window", cfg.UDPPort)
	}
	// Last of the evidence, once every check above has passed, so a replay
	// that fails writes no region map.
	if err := regionMap.finish(lastFrameTime); err != nil {
		return nil, fmt.Errorf("store region evidence: %w", err)
	}
	parserJSON, err := runtime.marshal(parserCfg)
	if err != nil {
		return nil, fmt.Errorf("marshal calibration: %w", err)
	}
	timeDomain := tracker.TimeDomainStats()
	continuity := tracker.ContinuityStats()
	manifest := map[string]interface{}{
		// source_sha256/source_basename are retained for single-file consumers;
		// the plural fields carry the complete ordered multi-file provenance.
		"schema_version": 2, "source_sha256": pcapHashes[0], "source_basename": filepath.Base(pcapFiles[0]),
		"source_sha256s": pcapHashes, "source_paths": pcapFiles,
		"source_first_ns": firstTimestampNs, "source_last_ns": lastTimestampNs,
		"processing_start_seconds": cfg.StartSeconds - cfg.WarmupSeconds,
		"scoring_start_seconds":    cfg.StartSeconds, "scoring_start_ns": scoreStart,
		"scoring_duration_seconds": cfg.DurationSeconds, "warmup_seconds": cfg.WarmupSeconds,
		"tracker_boundary_policy": "retain", "settled_at_boundary": settledAtBoundary,
		"require_settled": cfg.RequireSettled, "sensor_id": cfg.SensorID, "udp_port": cfg.UDPPort,
		"include_points": cfg.IncludePoints, "include_debug": cfg.IncludeDebug, "params_sha256": paramsHash,
		"foreground_only":    cfg.ForegroundOnly,
		"calibration_sha256": "sha256:" + hex.EncodeToString(sha256Sum(parserJSON)),
		"build_version":      version.Version, "build_git_sha": version.GitSHA,
		"build_stamped":    version.GitSHA != "" && version.GitSHA != "unknown" && version.GitSHA != "dev",
		"frames_processed": frameCount, "frames_recorded": pub.recorded, "warmup_frames": pub.warmupFrames,
		"warmup_static_verified":  false,
		"measurement_source_mode": stateObservationModelID,
		"experiments":             experiments,
		// Capture-time diagnostics for the whole processed window, warm-up
		// included: backward or duplicate frame timestamps, and gaps the
		// tracker clamped. Descriptive only; see l5tracks.TimeDomainStats.
		"time_domain": timeDomain,
		// Continuity diagnostics for the scoring window only: support per
		// track-instant, expiries by reason, coast age at expiry and at
		// reacquisition, births and confirmations. Label-free, so a default
		// replay and an occlusion_continuity one compare on any capture. See
		// l5tracks.ContinuityStats.
		"continuity": continuity,
	}
	if cfg.UncertaintyReport {
		manifest["uncertainty_report"] = uncertaintyReportFile
		manifest["uncertainty_samples"] = uncertaintySamplesFile
	}
	if noiseCalibration != nil {
		manifest["uncertainty_calibration_id"] = noiseCalibration.ID
	}
	var dwellReport *pipeline.DwellReport
	if dwell != nil {
		// Present only under the experiment, so a replay without it writes
		// the manifest it always wrote.
		report := dwell.Report()
		dwellReport = &report
		manifest["dwell_policy"] = dwellReport
	}
	if hasExperiment(experiments, ExperimentSolidBody) {
		x, y, source := solidBodyOrigin(cfg.ContinuityCoverage)
		manifest["solid_body_sensor_origin"] = map[string]any{"x_m": x, "y_m": y, "source": source}
	}
	if c := cfg.ContinuityCoverage; c != nil {
		manifest["continuity_coverage"] = c
		manifest["continuity_coverage_id"] = c.ID()
		manifest["continuity_coverage_applied"] = coverageApplied
	}
	if cfg.Split != nil {
		manifest["split"] = cfg.Split
	}
	if observationSourceID != "" {
		manifest["observation_source_id"] = observationSourceID
		manifest["observation_calibration_id"] = observationCalibrationID
	}
	if cfg.ObservationDBPath != "" {
		manifest["observation_max_sample_points"] = maxSamplePoints
	}
	if observationFrameSink != nil {
		// The records themselves were delivered in memory; the manifest only
		// declares which profile the caller received and how many frames.
		manifest["observation_frame_profile"] = string(l4bobserve.ProfileForegroundComplete)
		manifest["observation_frames"] = observationFrames
	}
	if observationLogSummary != nil {
		manifest["observation_log"] = map[string]interface{}{
			"path": filepath.Clean(cfg.ObservationLogDir), "semantic_sha256": observationLogSummary.Semantic.String(),
			"chunks": observationLogSummary.Chunks, "records": observationLogSummary.Records,
		}
	}
	manifestJSON, err := runtime.marshalIndent(manifest, "", "  ")
	if err != nil {
		return nil, fmt.Errorf("marshal replay manifest: %w", err)
	}
	if err := runtime.writeFile(filepath.Join(cfg.OutDir, "replay_manifest.json"), append(manifestJSON, '\n'), 0644); err != nil {
		return nil, fmt.Errorf("write replay manifest: %w", err)
	}

	if refinementReport != nil {
		reportJSON, err := runtime.marshalIndent(refinementReport, "", "  ")
		if err != nil {
			return nil, fmt.Errorf("marshal refinement report: %w", err)
		}
		if err := runtime.writeFile(filepath.Join(cfg.OutDir, "refinement_report.json"), append(reportJSON, '\n'), 0644); err != nil {
			return nil, fmt.Errorf("write refinement report: %w", err)
		}
	}

	// Phase 0 scoring-window aggregates include empty frames and ended tracks.
	// Debug VRLOGs also carry individual innovations, but not these banded NIS
	// and association summaries. Keep the population declaration beside the run.
	baseline := canonicalTrackingBaseline(tracker.GetWindowBaseline())
	if err := runtime.writeBaseline(cfg.OutDir, baseline); err != nil {
		return nil, err
	}
	var uncertainty *l8analytics.UncertaintyReport
	var uncertaintySamples []l5tracks.UncertaintySample
	if cfg.UncertaintyReport {
		window := tracker.UncertaintyWindow()
		report, err := uncertaintyReportFor(window, continuity, tracker.GetConfig())
		if err != nil {
			return nil, err
		}
		if err := writeUncertaintyReport(runtime, cfg.OutDir, report); err != nil {
			return nil, err
		}
		if err := writeUncertaintySamples(runtime, cfg.OutDir, window.Samples); err != nil {
			return nil, err
		}
		uncertainty, uncertaintySamples = &report, window.Samples
	}

	var leakReport *BackgroundLeakReport
	if leak != nil {
		report := leak.finish(bgMgr)
		leakReport = &report
		reportJSON, err := runtime.marshalIndent(leakReport, "", "  ")
		if err != nil {
			return nil, fmt.Errorf("marshal background leak report: %w", err)
		}
		if err := runtime.writeFile(filepath.Join(cfg.OutDir, backgroundLeakFile), append(reportJSON, '\n'), 0644); err != nil {
			return nil, fmt.Errorf("write background leak report: %w", err)
		}
	}
	if campaign != nil {
		if err := campaign.write(runtime, cfg.OutDir); err != nil {
			return nil, fmt.Errorf("write campaign metrics: %w", err)
		}
	}
	result := &Result{
		Steadiness:          baseline.Steadiness,
		FragmentJoin:        fragmentJoinStats,
		VRLOGPath:           filepath.Clean(cfg.OutDir),
		FramesRead:          frameCount,
		FramesEmpty:         pub.emptyFrames,
		FramesRecorded:      pub.recorded,
		WarmupFrames:        pub.warmupFrames,
		Elapsed:             time.Since(start),
		TuningFile:          cfg.TuningFile,
		SensorID:            cfg.SensorID,
		SourcePCAP:          pcapFiles[0],
		SourcePCAPs:         append([]string(nil), pcapFiles...),
		ObservationSourceID: observationSourceID,
		SolidBody:           solidBodyEnabled(tuningCfg, experiments),
		ObservationFrames:   observationFrames,
		ObservationLog:      observationLogSummary,
		ObservationLogStats: observationLogStats,
		EvidencePersistence: func() *observationsqlite.FrameEvidenceStats {
			if !cfg.ProfileEvidence || frameEvidenceStore == nil {
				return nil
			}
			stats := frameEvidenceStore.Stats()
			return &stats
		}(),
		Refinement:       refinementReport,
		GroundSurfaceFit: groundSurfaceFit.Load(),
		TimeDomain:       timeDomain,
		Continuity:       continuity,
		Dwell:            dwellReport,
		BackgroundLeak:   leakReport,

		SettlingTrajectory: bgMgr.SettlingTrajectory(),
	}
	if after, onConvergence, ok := bgMgr.SettledAfter(); ok {
		result.Settled, result.SettledAfterSeconds, result.SettledOnConvergence = true, after.Seconds(), onConvergence
	}
	if !bgMgr.StartTime.IsZero() {
		result.BackgroundStartUnixNanos = bgMgr.StartTime.UnixNano()
	}
	result.Uncertainty, result.UncertaintySamples = uncertainty, uncertaintySamples
	return result, nil
}

// trackerConfigFor is the replay's tracker configuration: the tuning file's
// L5 block, the requested position model, and each tracker experiment
// switched on by name. Everything else stays at the shipped default.
func trackerConfigFor(l5 *config.L5CvKfV1, mode l5tracks.MeasurementSource, experiments []string, coverage *ContinuityCoverage) (l5tracks.TrackerConfig, error) {
	trackerConfig := l5tracks.TrackerConfigFromTuning(l5)
	trackerConfig.MeasurementSourceMode = mode
	trackerConfig.AdaptiveMeasurementNoise = hasExperiment(experiments, ExperimentAdaptiveUncertainty)
	trackerConfig.LikelihoodAssociationCost = trackerConfig.LikelihoodAssociationCost || hasExperiment(experiments, ExperimentLikelihoodCost)
	trackerConfig.RobustLikelihoodAssociationCost = trackerConfig.RobustLikelihoodAssociationCost || hasExperiment(experiments, ExperimentRobustLikelihoodCost)
	if trackerConfig.RobustLikelihoodAssociationCost && trackerConfig.LikelihoodAssociationCost {
		// Both are the assignment cost. The tracker would run the robust one
		// alone, so the arm would be reported under a name it did not run.
		return l5tracks.TrackerConfig{}, fmt.Errorf(
			"replay experiment %s replaces the Gaussian likelihood cost with the Student-t one, and %s (named, or association.likelihood_cost in the tuning file) asks for the Gaussian; name one",
			ExperimentRobustLikelihoodCost, ExperimentLikelihoodCost)
	}
	trackerConfig.FragmentBirthGate = hasExperiment(experiments, ExperimentRobustBirthGate)
	// The gate reads only the fragment guard and a track's box, so either
	// likelihood cost qualifies it (l5id0021 found its population under the
	// robust cost; l5id0023 reads it under the Gaussian one). Under d² the
	// duplicates that took these fragments remain, so it is refused there.
	if trackerConfig.FragmentBirthGate && !trackerConfig.RobustLikelihoodAssociationCost && !trackerConfig.LikelihoodAssociationCost {
		return l5tracks.TrackerConfig{}, fmt.Errorf(
			"replay experiment %s is the birth rule for the clusters a likelihood cost leaves; name %s or %s with it",
			ExperimentRobustBirthGate, ExperimentRobustLikelihoodCost, ExperimentLikelihoodCost)
	}
	trackerConfig.CascadedAssociation = hasExperiment(experiments, ExperimentCascade)
	trackerConfig.OBBHeadingFlipRule = hasExperiment(experiments, ExperimentFlipRule)
	trackerConfig.MeasurementTimePrediction = hasExperiment(experiments, ExperimentMeasurementTime)
	trackerConfig.CaptureGapPrediction = hasExperiment(experiments, ExperimentCaptureGapPredict)
	trackerConfig.TwoPointVelocityInit = hasExperiment(experiments, ExperimentTwoPointVelocityInit)
	trackerConfig.ConsistentCovarianceCap = hasExperiment(experiments, ExperimentConsistentCovarianceCap)
	trackerConfig.ConsistentSpeedClamp = hasExperiment(experiments, ExperimentConsistentSpeedClamp)
	trackerConfig.VelocityPriorShadowRefusal = hasExperiment(experiments, ExperimentVelocityPriorInit75GatedShadow)
	trackerConfig.VelocityPriorGated = hasExperiment(experiments, ExperimentVelocityPriorInit75Gated) || trackerConfig.VelocityPriorShadowRefusal
	trackerConfig.VelocityPriorInit = hasExperiment(experiments, ExperimentVelocityPriorInit75) || trackerConfig.VelocityPriorGated
	if trackerConfig.VelocityPriorGated && trackerConfig.TwoPointVelocityInit {
		// The two-point update replaces the second update, which the gate's
		// shadow covariance does not follow.
		return l5tracks.TrackerConfig{}, fmt.Errorf(
			"replay experiment %s gates with the shipped prior's covariance, which %s does not maintain; name one",
			ExperimentVelocityPriorInit75Gated, ExperimentTwoPointVelocityInit)
	}
	trackerConfig.TentativePriority = trackerConfig.TentativePriority || hasExperiment(experiments, ExperimentTentativePriority)
	trackerConfig.ClassIdentity = hasExperiment(experiments, ExperimentClassIdentity)
	overlapEnd, err := overlapEndFramesFor(experiments)
	if err != nil {
		return l5tracks.TrackerConfig{}, err
	}
	if overlapEnd != 0 {
		if trackerConfig.OverlapEndFrames != 0 && trackerConfig.OverlapEndFrames != overlapEnd {
			return l5tracks.TrackerConfig{}, fmt.Errorf("overlap-end replay alias conflicts with tuning identity.overlap_end_frames (tuning=%d, alias=%d)", trackerConfig.OverlapEndFrames, overlapEnd)
		}
		trackerConfig.OverlapEndFrames = overlapEnd
	}
	if hasExperiment(experiments, ExperimentBoxGround) {
		if !trackerConfig.BoxModel.Enabled {
			return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s stands the box model's box on the ground, and the tuning file's box model is off", ExperimentBoxGround)
		}
		trackerConfig.BoxModel.GroundAnchor = true
	}
	trackerConfig.OverlapEndOnBody = trackerConfig.OverlapEndOnBody || hasExperiment(experiments, ExperimentOverlapEndBody)
	trackerConfig.OverlapEndKeepOlder = trackerConfig.OverlapEndKeepOlder || hasExperiment(experiments, ExperimentOverlapEndOlder)
	trackerConfig.BirthGateOnBody = trackerConfig.BirthGateOnBody || hasExperiment(experiments, ExperimentBirthGateBody)
	if trackerConfig.BirthGateOnBody && !trackerConfig.OverlapEndOnBody {
		return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s reads the overlap end's on-body test; name overlap_end_body with it", ExperimentBirthGateBody)
	}
	trackerConfig.ArtefactBirthGate = hasExperiment(experiments, ExperimentArtefactBirthGate)
	trackerConfig.ArtefactAbsorb = hasExperiment(experiments, ExperimentArtefactAbsorb)
	if trackerConfig.OverlapEndFrames == 0 && (trackerConfig.OverlapEndOnBody || trackerConfig.OverlapEndKeepOlder) {
		return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiments %q qualify the overlap end without it; name overlap_end_1 or overlap_end_3", experiments)
	}
	oc, err := occlusionContinuityFor(experiments, coverage)
	if err != nil {
		return l5tracks.TrackerConfig{}, err
	}
	trackerConfig.OcclusionContinuity = oc
	hysteresis := hasExperiment(experiments, ExperimentSolidBodyFaceHysteresis)
	consider := hasExperiment(experiments, ExperimentSolidBodyFaceConsider)
	course := hasExperiment(experiments, ExperimentSolidBodyCourseFaces)
	translation := hasExperiment(experiments, ExperimentSolidBodyReferenceTranslation)
	courseHeading := hasExperiment(experiments, ExperimentSolidBodyCourseHeading)
	priorFloor := hasExperiment(experiments, ExperimentSolidBodyExtentPriorFloor)
	planeSpans := hasExperiment(experiments, ExperimentSolidBodyFacePlaneSpans)
	growth := hasExperiment(experiments, ExperimentSolidBodyExtentGrowth)
	vehicleFloor := hasExperiment(experiments, ExperimentSolidBodyVehicleExtentFloor)
	if err := nearEdgeTrackRefusal(experiments, trackerConfig.NearEdgeTracking, mode); err != nil {
		return l5tracks.TrackerConfig{}, err
	}
	rankOne, err := rankOneMedoidScaleFor(experiments)
	if err != nil {
		return l5tracks.TrackerConfig{}, err
	}
	centring, openPrior, err := endFaceCentringFor(experiments)
	if err != nil {
		return l5tracks.TrackerConfig{}, err
	}
	containment := hasExperiment(experiments, ExperimentSolidBodyContainment)
	rectangle := hasExperiment(experiments, ExperimentSolidBodyRectangleFit)
	rectangleHeading := hasExperiment(experiments, ExperimentSolidBodyRectangleHeading)
	courseFusion := hasExperiment(experiments, ExperimentSolidBodyRectangleCourseFusion)
	sigmaScale, err := rectangleSigmaScaleFor(experiments)
	if err != nil {
		return l5tracks.TrackerConfig{}, err
	}
	faceState := faceStateFor(experiments)
	sharedOrientation := hasExperiment(experiments, ExperimentSolidBodySharedOrientation)
	accrual := hasExperiment(experiments, ExperimentSolidBodyExtentAccrual)
	profile := hasExperiment(experiments, ExperimentSolidBodyExtentProfile)
	anchored := hasExperiment(experiments, ExperimentSolidBodyExtentProfileAnchored)
	// The experiments are aliases for the tuning file's solid_body block:
	// each switches its option on over whatever the block set, so a block
	// and a name that agree are one configuration, and a name adds to a
	// block it does not contradict. A scale named by experiment replaces the
	// block's. The origin is the coverage declaration's when there is one,
	// and the sensor frame's otherwise, whichever way the body was enabled.
	opts := trackerConfig.SolidBody
	if hasExperiment(experiments, ExperimentSolidBody) {
		opts.Enabled = true
	}
	if opts.Enabled {
		x, y, source := solidBodyOrigin(coverage)
		opts.SensorX, opts.SensorY, opts.OriginSource = x, y, source
		opts.FaceHysteresis = opts.FaceHysteresis || hysteresis
		opts.FaceEntryConsider = opts.FaceEntryConsider || consider
		opts.CourseAlignedFaces = opts.CourseAlignedFaces || course
		opts.ReferenceTranslation = opts.ReferenceTranslation || translation
		if rankOne > 0 {
			opts.RankOneMedoidScale = rankOne
		}
		opts.CourseHeading = opts.CourseHeading || courseHeading
		opts.ExtentPriorFloor = opts.ExtentPriorFloor || priorFloor
		opts.FacePlaneSpans = opts.FacePlaneSpans || planeSpans
		opts.ExtentGrowthAdmission = opts.ExtentGrowthAdmission || growth
		opts.VehicleExtentFloor = opts.VehicleExtentFloor || vehicleFloor
		opts.EndFaceCentring = opts.EndFaceCentring || centring
		opts.EndFaceCentringOpenPrior = opts.EndFaceCentringOpenPrior || openPrior
		opts.Containment = opts.Containment || containment
		opts.RectangleFit = opts.RectangleFit || rectangle
		opts.RectangleHeading = opts.RectangleHeading || rectangleHeading
		opts.RectangleCourseFusion = opts.RectangleCourseFusion || courseFusion
		if sigmaScale > 0 {
			opts.RectangleSigmaScale = sigmaScale
		}
		opts.ExtentState = opts.ExtentState || faceState.ExtentState
		opts.CensoredExtent = opts.CensoredExtent || faceState.CensoredExtent
		opts.SpanBoundsBelief = opts.SpanBoundsBelief || faceState.SpanBoundsBelief
		opts.HeadingFaceNoise = opts.HeadingFaceNoise || faceState.HeadingFaceNoise
		opts.AnisotropicReferenceBias = opts.AnisotropicReferenceBias || faceState.AnisotropicReferenceBias
		opts.SharedOrientation = opts.SharedOrientation || sharedOrientation
		if accrual {
			// The option qualifies the extent state's span bounds: without
			// both there are no bounds to accrue, and the arm would run as
			// the one it names.
			if !opts.ExtentState || !(opts.CensoredExtent || opts.SpanBoundsBelief) {
				return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s accrues the extent state's span bounds, so it needs %s, or %s with %s or %s, and %q lacks one",
					ExperimentSolidBodyExtentAccrual, ExperimentSolidBodyFaceState, ExperimentSolidBodyExtentState,
					ExperimentSolidBodyCensoredExtent, ExperimentSolidBodySpanBoundsBelief, experiments)
			}
			opts.ExtentBoundAccrual = true
		}
		opts.ExtentProfile = opts.ExtentProfile || profile
		if anchored {
			// It is the profile with two changes, so naming both would run
			// one under the other's name; and its axis is the box's.
			switch {
			case opts.ExtentProfile:
				return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s replaces %s, so name one",
					ExperimentSolidBodyExtentProfileAnchored, ExperimentSolidBodyExtentProfile)
			case !trackerConfig.BoxModel.Enabled:
				return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s reads the box model's heading filter, and the tuning file's box model is off",
					ExperimentSolidBodyExtentProfileAnchored)
			}
			opts.ExtentProfileAnchored = true
		}
		trackerConfig.SolidBody = opts
		trackerConfig.NearEdgeTracking = trackerConfig.NearEdgeTracking || hasExperiment(experiments, ExperimentNearEdgeTrack)
		trackerConfig.NearEdgeMedoidGate = trackerConfig.NearEdgeMedoidGate || hasExperiment(experiments, ExperimentNearEdgeTrackA1)
		trackerConfig.NearEdgeCommonGate = trackerConfig.NearEdgeCommonGate || hasExperiment(experiments, ExperimentNearEdgeTrackCommonGate)
		// With near_edge_track the extent state is the tracked filter's: it
		// carries the extent block through prediction, the cap, the speed
		// clamp and the medoid update, and the faces update it jointly
		// (l5tracks near_edge_tracking.go), so the combination is an arm of
		// its own and needs no refusal.
		if err := sharedOrientationRefusal(trackerConfig); err != nil {
			return l5tracks.TrackerConfig{}, err
		}
	} else if hysteresis || consider || course || translation || rankOne > 0 ||
		courseHeading || priorFloor || planeSpans || growth || vehicleFloor || centring || containment || rectangle || rectangleHeading || courseFusion || sigmaScale > 0 ||
		faceState != (l5tracks.SolidBodyOptions{}) || sharedOrientation || accrual || profile || anchored ||
		hasExperiment(experiments, ExperimentSolidBodyFullMembers) {
		return l5tracks.TrackerConfig{}, fmt.Errorf(
			"replay experiments %q qualify the solid body without %s, so there is no solid body for them to change",
			experiments, ExperimentSolidBody)
	}
	if hasExperiment(experiments, ExperimentBoxExtentSolidBody) {
		// The box reads the solid body's extent state: without the box model
		// there is no box to change, and without the state there is nothing
		// to read, so either arm would run as the baseline under this name.
		switch {
		case !trackerConfig.BoxModel.Enabled:
			return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s draws the box model's box from the solid body's extent state, and the tuning file's box model is off", ExperimentBoxExtentSolidBody)
		case !trackerConfig.SolidBody.Enabled || !trackerConfig.SolidBody.ExtentState:
			return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s reads the solid body's extent state, so it needs %s and %s (or %s), and %q lacks one",
				ExperimentBoxExtentSolidBody, ExperimentSolidBody, ExperimentSolidBodyExtentState, ExperimentSolidBodyFaceState, experiments)
		}
		trackerConfig.BoxModel.BoxExtentFromSolidBody = true
		trackerConfig.BoxModel.BoxExtentMeasuredOnly = hasExperiment(experiments, ExperimentBoxExtentMeasuredLength)
	} else if hasExperiment(experiments, ExperimentBoxExtentMeasuredLength) {
		// It qualifies which of the extent state's dimensions the box takes,
		// so without box_extent_solid_body it would change nothing and run
		// as the baseline under its name.
		return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s qualifies %s and is refused without it",
			ExperimentBoxExtentMeasuredLength, ExperimentBoxExtentSolidBody)
	}
	if hasExperiment(experiments, ExperimentBoxExtentSharedAxis) {
		// The axis test it changes is box_extent_solid_body's, and the axis
		// it reads is the shared one: without either it would run as the
		// arm the other names.
		if !trackerConfig.BoxModel.BoxExtentFromSolidBody || !trackerConfig.SolidBody.SharedOrientation {
			return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s reads box_extent_solid_body's axis test against the shared heading, so it needs %s and %s, and %q lacks one",
				ExperimentBoxExtentSharedAxis, ExperimentBoxExtentSolidBody, ExperimentSolidBodySharedOrientation, experiments)
		}
		trackerConfig.BoxModel.BodyExtentSharedAxis = true
	}
	if trackerConfig.ContainmentClaim || hasExperiment(experiments, ExperimentContainmentClaim) {
		// The claim changes which track takes a cluster, so the returns it
		// judges must reach the tracker on every replay, the determinism
		// repeat included, which keeps no evidence sample: the full members
		// do, as near_edge_track requires for the same reason.
		if !trackerConfig.SolidBody.Enabled || !trackerConfig.SolidBody.Containment || !solidBodyFullMembers(l5, experiments) {
			return l5tracks.TrackerConfig{}, fmt.Errorf("replay experiment %s reads the contained box on the cluster's full members, so it needs %s, %s and %s, and %q lacks one",
				ExperimentContainmentClaim, ExperimentSolidBody, ExperimentSolidBodyContainment, ExperimentSolidBodyFullMembers, experiments)
		}
		trackerConfig.ContainmentClaim = true
	}
	if trackerConfig.NearEdgeTracking && trackerConfig.LikelihoodAssociationCost {
		return l5tracks.TrackerConfig{}, fmt.Errorf("%s does not combine with %s: the A2 gate does not carry its noise model", ExperimentNearEdgeTrack, ExperimentLikelihoodCost)
	}
	return trackerConfig, nil
}

// sharedOrientationRefusal refuses solid_body_shared_orientation where it
// would not be the arm its name reports: without the box model there is no
// heading filter to share; under near_edge_track the tracked body ignores it;
// and with another source of the same orientation or face axis switched on,
// which source ran would depend on the frame. Nil when the option is off.
func sharedOrientationRefusal(c l5tracks.TrackerConfig) error {
	o := c.SolidBody
	if !o.SharedOrientation {
		return nil
	}
	switch {
	case !c.BoxModel.Enabled:
		return fmt.Errorf("replay experiment %s shares the box model's heading filter, and the tuning file's box model is off", ExperimentSolidBodySharedOrientation)
	case c.NearEdgeTracking:
		return fmt.Errorf("replay experiment %s gives the shadow solid body the box's heading, which %s replaces with the tracked one; name one",
			ExperimentSolidBodySharedOrientation, ExperimentNearEdgeTrack)
	case o.RectangleHeading || o.CourseHeading || o.CourseAlignedFaces:
		return fmt.Errorf("replay experiment %s is the solid body's orientation and face axis, and %s, %s and %s are other sources of them; name one",
			ExperimentSolidBodySharedOrientation, ExperimentSolidBodyRectangleHeading, ExperimentSolidBodyCourseHeading, ExperimentSolidBodyCourseFaces)
	}
	return nil
}

// tuningNearEdge says the tuning file's block runs the body on the tracked
// filter.
func tuningNearEdge(cfg *config.TuningConfig) bool {
	if cfg == nil || cfg.L5.CvKfV1 == nil || cfg.L5.CvKfV1.SolidBody == nil {
		return false
	}
	return cfg.L5.CvKfV1.SolidBody.Enabled && cfg.L5.CvKfV1.SolidBody.NearEdgeTracking
}

// solidBodyEnabled says the replay runs the solid body: the tuning file's
// solid_body.enabled, or the experiment of that name.
func solidBodyEnabled(cfg *config.TuningConfig, experiments []string) bool {
	if cfg != nil && cfg.L5.CvKfV1 != nil && cfg.L5.CvKfV1.SolidBody != nil && cfg.L5.CvKfV1.SolidBody.Enabled {
		return true
	}
	return hasExperiment(experiments, ExperimentSolidBody)
}

// solidBodyFullMembers says the tracker is handed every cluster member: the
// tuning file's solid_body.full_members, or the experiment of that name.
// boxModelMembers is whether the tuning's box model reads the cluster members;
// false without an L5 block.
func boxModelMembers(l5 *config.L5CvKfV1) bool {
	return l5 != nil && l5.BoxModel.NeedsMembers()
}

func solidBodyFullMembers(l5 *config.L5CvKfV1, experiments []string) bool {
	if l5 != nil && l5.SolidBody != nil && l5.SolidBody.Enabled && l5.SolidBody.FullMembers {
		return true
	}
	return hasExperiment(experiments, ExperimentSolidBodyFullMembers)
}

// endFaceCentringFor is end-face centring's two settings: on, and on with
// its narrow-face refusal kept for measured widths. Naming both is refused,
// as T5's two settings are.
func endFaceCentringFor(experiments []string) (centring, openPrior bool, err error) {
	plain := hasExperiment(experiments, ExperimentSolidBodyEndFaceCentring)
	open := hasExperiment(experiments, ExperimentSolidBodyEndFaceCentringOpenPrior)
	if plain && open {
		return false, false, fmt.Errorf("replay experiments %s and %s are two settings of one option; name one",
			ExperimentSolidBodyEndFaceCentring, ExperimentSolidBodyEndFaceCentringOpenPrior)
	}
	return plain || open, open, nil
}

// rankOneMedoidScaleFor is remedy T5's half-extent scale: one for
// solid_body_rank_one_medoid, a quarter for its tight setting, and zero,
// off, for neither. Naming both is refused rather than resolved, because
// either choice would run an arm that is not the one reported.
func rankOneMedoidScaleFor(experiments []string) (float32, error) {
	plain := hasExperiment(experiments, ExperimentSolidBodyRankOneMedoid)
	tight := hasExperiment(experiments, ExperimentSolidBodyRankOneMedoidTight)
	switch {
	case plain && tight:
		return 0, fmt.Errorf("replay experiments %s and %s are two settings of one option; name one",
			ExperimentSolidBodyRankOneMedoid, ExperimentSolidBodyRankOneMedoidTight)
	case plain:
		return 1, nil
	case tight:
		return 0.25, nil
	}
	return 0, nil
}

// faceStateFor is the face-state options the named experiments switch on, as
// the SolidBodyOptions fields they set and nothing else: each option by its
// own name, and all five by solid_body_face_state.
func faceStateFor(experiments []string) l5tracks.SolidBodyOptions {
	all := hasExperiment(experiments, ExperimentSolidBodyFaceState)
	return l5tracks.SolidBodyOptions{
		ExtentState:              all || hasExperiment(experiments, ExperimentSolidBodyExtentState),
		CensoredExtent:           all || hasExperiment(experiments, ExperimentSolidBodyCensoredExtent),
		SpanBoundsBelief:         all || hasExperiment(experiments, ExperimentSolidBodySpanBoundsBelief),
		HeadingFaceNoise:         all || hasExperiment(experiments, ExperimentSolidBodyHeadingFaceNoise),
		AnisotropicReferenceBias: all || hasExperiment(experiments, ExperimentSolidBodyAnisotropicReferenceBias),
	}
}

// rectangleSigmaScaleFor reads the rectangle fit's sigma scale from its two
// settings, refusing both together; zero when neither is named.
func rectangleSigmaScaleFor(experiments []string) (float32, error) {
	wide := hasExperiment(experiments, ExperimentSolidBodyRectangleSigmaWide)
	mid := hasExperiment(experiments, ExperimentSolidBodyRectangleSigmaMid)
	switch {
	case wide && mid:
		return 0, fmt.Errorf("replay experiments %s and %s are two settings of one option; name one",
			ExperimentSolidBodyRectangleSigmaWide, ExperimentSolidBodyRectangleSigmaMid)
	case wide:
		return 2, nil
	case mid:
		return 1.5, nil
	}
	return 0, nil
}

// stateObservationModelFor names the observation model the online estimate
// rows record: the near-edge faces under near_edge_track, which update the
// tracked state once a track is re-referenced, and otherwise the position
// model the replay runs.
func stateObservationModelFor(experiments []string, tuningNearEdge bool, mode l5tracks.MeasurementSource) string {
	switch {
	case tuningNearEdge || hasExperiment(experiments, ExperimentNearEdgeTrack):
		return string(l5tracks.MeasurementNearEdgeCandidateV1)
	case mode == l5tracks.MeasurementOBBCentreV1:
		return string(l5tracks.MeasurementOBBCentreV1)
	default:
		return string(l5tracks.MeasurementMedoidV0)
	}
}

// nearEdgeTrackRefusal refuses near_edge_track in a combination whose meaning
// it would change without saying so. It runs the solid body it names, from
// full members (see ExperimentNearEdgeTrack). Its face updates carry the
// isotropic tracked noise and its gate its own innovation covariance, so it
// refuses the adaptive noise model and the likelihood cost, whose terms are
// the medoid update's; and it re-references a medoid-referenced state, so it
// refuses a position model that is not the medoid. It combines with
// fixed_lag_rts: the smoother ends a chain at each reference change rather
// than smooth across the translation, and files a refined solid body beside
// each refined estimate.
func nearEdgeTrackRefusal(experiments []string, tuningNearEdge bool, mode l5tracks.MeasurementSource) error {
	named := hasExperiment(experiments, ExperimentNearEdgeTrack)
	if !named && !tuningNearEdge {
		if hasExperiment(experiments, ExperimentNearEdgeTrackA1) {
			return fmt.Errorf("replay experiment %s is an ablation of %s and is refused without it",
				ExperimentNearEdgeTrackA1, ExperimentNearEdgeTrack)
		}
		if hasExperiment(experiments, ExperimentNearEdgeTrackCommonGate) {
			return fmt.Errorf("replay experiment %s qualifies the gate of %s and is refused without it",
				ExperimentNearEdgeTrackCommonGate, ExperimentNearEdgeTrack)
		}
		return nil
	}
	if hasExperiment(experiments, ExperimentNearEdgeTrackCommonGate) && hasExperiment(experiments, ExperimentNearEdgeTrackA1) {
		return fmt.Errorf("replay experiment %s takes the A2 gate on a common point, and %s replaces A2 with the medoid gate; name one",
			ExperimentNearEdgeTrackCommonGate, ExperimentNearEdgeTrackA1)
	}
	if named {
		// The tuning file's block validated its own needs; a named
		// experiment must bring its own.
		for _, needed := range []string{ExperimentSolidBody, ExperimentSolidBodyFullMembers} {
			if !hasExperiment(experiments, needed) {
				return fmt.Errorf("replay experiment %s needs %s and %s, and %q lacks %s",
					ExperimentNearEdgeTrack, ExperimentSolidBody, ExperimentSolidBodyFullMembers, experiments, needed)
			}
		}
	}
	for _, refused := range []string{ExperimentAdaptiveUncertainty, ExperimentLikelihoodCost} {
		if hasExperiment(experiments, refused) {
			return fmt.Errorf("replay experiment %s does not combine with %s: the face updates and the A2 gate do not carry its noise model", ExperimentNearEdgeTrack, refused)
		}
	}
	if mode == l5tracks.MeasurementOBBCentreV1 {
		return fmt.Errorf("replay experiment %s re-references a medoid-referenced state, so it needs the medoid position model, not %s", ExperimentNearEdgeTrack, mode)
	}
	return nil
}

// OriginTrackingTransformIdentity names the solid body's sensor origin when
// no declaration gives one: the replay tracks in the sensor frame, as the
// pipeline does, so the origin is the identity transform's (0, 0), derived
// rather than assumed (l5tracks.OriginTrackingTransformIdentity).
const OriginTrackingTransformIdentity = l5tracks.OriginTrackingTransformIdentity

// solidBodyOrigin is the solid body's sensor origin and where it came from:
// a coverage declaration's, which the continuity experiments use too, or the
// tracking transform's.
func solidBodyOrigin(coverage *ContinuityCoverage) (float32, float32, string) {
	if coverage != nil {
		return coverage.SensorXMetres, coverage.SensorYMetres, "continuity_coverage:" + coverage.ID()
	}
	return 0, 0, OriginTrackingTransformIdentity
}

// occlusionContinuityFor switches on the continuity options the experiments
// name, with l5tracks' starting values. With none named it is the zero
// value, so the tracker configuration is exactly the shipped one. The
// options that classify an absence, or bound a coast by one, run only with a
// valid coverage declaration, which sets the sensor origin and coverage.
func occlusionContinuityFor(experiments []string, coverage *ContinuityCoverage) (l5tracks.OcclusionContinuityConfig, error) {
	all := hasExperiment(experiments, ExperimentOcclusionContinuity)
	oc := l5tracks.DefaultOcclusionContinuity()
	oc.ExplainAbsence = all || hasExperiment(experiments, ExperimentCoastSupport)
	oc.CaptureTimeInflation = all || hasExperiment(experiments, ExperimentCoastTimeInflation)
	oc.ClassCoastBounds = all || hasExperiment(experiments, ExperimentClassCoastBounds)
	oc.ContestedRejoin = hasExperiment(experiments, ExperimentContestedRejoin)
	oc.ReacquisitionGuard = all || oc.ContestedRejoin || hasExperiment(experiments, ExperimentReacquisitionGuard)
	if !oc.ExplainAbsence && !oc.CaptureTimeInflation && !oc.ClassCoastBounds && !oc.ReacquisitionGuard {
		return l5tracks.OcclusionContinuityConfig{}, nil
	}
	if oc.ExplainAbsence || oc.ClassCoastBounds {
		if coverage == nil {
			return l5tracks.OcclusionContinuityConfig{}, fmt.Errorf(
				"replay experiments %q require explicit sensor coverage before absence classification or class-bounded coasting can run: declare it with --continuity-coverage",
				experiments,
			)
		}
		if err := coverage.Validate(); err != nil {
			return l5tracks.OcclusionContinuityConfig{}, err
		}
		coverage.apply(&oc)
	}
	return oc, nil
}

// overlapEndFramesFor is the overlap end's frame count from its two
// settings, which a replay may not name together.
func overlapEndFramesFor(experiments []string) (int, error) {
	one, three := hasExperiment(experiments, ExperimentOverlapEnd1), hasExperiment(experiments, ExperimentOverlapEnd3)
	switch {
	case one && three:
		return 0, fmt.Errorf("replay experiments %q name both overlap end settings; name one", experiments)
	case one:
		return 1, nil
	case three:
		return 3, nil
	}
	return 0, nil
}

// needsCoverage reports whether the experiments classify an absence or bound
// a coast by one, which is what a coverage declaration is for.
func needsCoverage(experiments []string) bool {
	return hasExperiment(experiments, ExperimentOcclusionContinuity) ||
		hasExperiment(experiments, ExperimentCoastSupport) ||
		hasExperiment(experiments, ExperimentClassCoastBounds)
}

func fileSHA256(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return "sha256:" + hex.EncodeToString(h.Sum(nil)), nil
}

// TrackingBaseline is the Phase 0 filter-consistency baseline for one run.
type TrackingBaseline struct {
	Steadiness            *l5tracks.SteadinessSummary       `json:"steadiness,omitempty"`
	SchemaVersion         int                               `json:"schema_version"`
	Population            string                            `json:"population"`
	NISSelection          string                            `json:"nis_selection"`
	AssociationPopulation string                            `json:"association_population"`
	Residuals             []l5tracks.ResidualBandSummary    `json:"residual_bands"`
	Association           []l5tracks.AssociationBandSummary `json:"association_bands"`
}

// baselineMetricPrecision is the published precision of the Phase 0
// filter-consistency report. The tracker uses float32 state and may visit
// otherwise identical accepted observations in a different scheduling order;
// retaining binary float64 accumulator tails would turn that harmless detail
// into a false failed repeat. Six decimal places is sub-micrometre precision,
// matches the tuning-document precision, and still leaves the baseline files
// compared byte-for-byte.
const baselineMetricPrecision = 1e6

func roundBaselineMetric(v float64) float64 {
	return math.Round(v*baselineMetricPrecision) / baselineMetricPrecision
}

func canonicalTrackingBaseline(m l5tracks.TrackingMetrics) l5tracks.TrackingMetrics {
	canonical := m
	if m.Steadiness != nil {
		s := *m.Steadiness
		for _, field := range []**float64{&s.HeadingJitterDeg, &s.SpeedJitterMps, &s.CourseAlignmentP50Deg, &s.CourseAlignmentP90Deg} {
			if *field != nil {
				v := roundBaselineMetric(**field)
				*field = &v
			}
		}
		canonical.Steadiness = &s
	}
	canonical.Residuals = append([]l5tracks.ResidualBandSummary(nil), m.Residuals...)
	for i := range canonical.Residuals {
		r := &canonical.Residuals[i]
		r.LateralRMSMetres = roundBaselineMetric(r.LateralRMSMetres)
		r.LongitudinalRMSMetres = roundBaselineMetric(r.LongitudinalRMSMetres)
		r.LateralBiasMetres = roundBaselineMetric(r.LateralBiasMetres)
		r.LongitudinalBias = roundBaselineMetric(r.LongitudinalBias)
		r.MeanNIS = roundBaselineMetric(r.MeanNIS)
		r.NISExceedanceRatio = roundBaselineMetric(r.NISExceedanceRatio)
	}
	canonical.Association = append([]l5tracks.AssociationBandSummary(nil), m.Association...)
	for i := range canonical.Association {
		canonical.Association[i].Rate = roundBaselineMetric(canonical.Association[i].Rate)
	}
	return canonical
}

// writeTrackingBaseline records the residual and association bands beside the
// recording.
//
// It includes the scoring window only, retaining contributions after tracks
// die. Schema 1 pooled surviving tracks' lifetimes, including warm-up, and is
// not population-compatible with this baseline.
func writeTrackingBaseline(outDir string, m l5tracks.TrackingMetrics) error {
	m = canonicalTrackingBaseline(m)
	b, err := json.MarshalIndent(TrackingBaseline{
		SchemaVersion:         3,
		Steadiness:            m.Steadiness,
		Population:            "scoring_window_including_terminated_tracks",
		NISSelection:          "accepted_associations_only",
		AssociationPopulation: "preexisting_active_tracks_including_empty_frames_and_terminal_misses",
		Residuals:             m.Residuals,
		Association:           m.Association,
	}, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal tracking baseline: %w", err)
	}
	if err := os.WriteFile(filepath.Join(outDir, "tracking_baseline.json"), append(b, '\n'), 0644); err != nil {
		return fmt.Errorf("write tracking baseline: %w", err)
	}
	return nil
}

// validateObservationIdentity checks the explicit identities both evidence
// outputs bind before either is derived. An unset calibration is reported as
// unset, not as a mismatch between an empty sensor and the replay's.
func validateObservationIdentity(cfg Config) error {
	if strings.TrimSpace(cfg.ClipID) == "" {
		return fmt.Errorf("ClipID is required when ObservationDBPath, ObservationFrames or ObservationLogDir is set")
	}
	cal := cfg.ObservationCalibration
	if strings.TrimSpace(cal.SensorID) == "" || strings.TrimSpace(cal.FromFrame) == "" || strings.TrimSpace(cal.ToFrame) == "" {
		return fmt.Errorf("ObservationCalibration (sensor, source frame and site frame) is required when ObservationDBPath, ObservationFrames or ObservationLogDir is set")
	}
	if cal.SensorID != cfg.SensorID {
		return fmt.Errorf("observation calibration sensor %q does not match replay sensor %q", cal.SensorID, cfg.SensorID)
	}
	return nil
}

// surfaceGroundFor resolves a single reproducible setting. Named arms carry
// exact defaults; files and flags may agree but cannot silently override it.
func surfaceGroundFor(cfg Config, tuning *config.TuningConfig, experiments []string) (*config.L4SurfaceGround, error) {
	var requested *config.L4SurfaceGround
	for _, arm := range []struct {
		name string
		cell float64
	}{{ExperimentSurfaceGround, 10}, {ExperimentSurfaceGroundGlobal, 0}, {ExperimentSurfaceGround5m, 5}} {
		if hasExperiment(experiments, arm.name) {
			if requested != nil {
				return nil, fmt.Errorf("surface-ground replay aliases are mutually exclusive")
			}
			requested = &config.L4SurfaceGround{Enabled: true, FloorMetres: .2, CeilingMetres: 4.5, CellMetres: arm.cell}
		}
	}
	if cfg.UseSurfaceGround {
		flags := config.L4SurfaceGround{Enabled: true, FloorMetres: cfg.SurfaceGroundFloor, CeilingMetres: cfg.SurfaceGroundCeiling, CellMetres: cfg.SurfaceGroundRegionMetres}
		if flags.FloorMetres == 0 {
			flags.FloorMetres = .2
		}
		if flags.CeilingMetres == 0 {
			flags.CeilingMetres = 4.5
		}
		if requested != nil && *requested != flags {
			return nil, fmt.Errorf("surface-ground flags conflict with replay alias")
		}
		requested = &flags
	}
	block := tuning.GetSurfaceGround()
	if requested != nil {
		if block != nil && *block != *requested {
			return nil, fmt.Errorf("surface-ground tuning conflicts with replay alias or flags")
		}
		block = requested
	}
	if err := block.Validate(); err != nil {
		return nil, fmt.Errorf("surface-ground: %w", err)
	}
	return block, nil
}

// openOfflineEvidenceDB keeps the offline writer's working B-tree pages in a
// bounded cache and consolidates the WAL after replay. On an attached rotating
// volume, periodic checkpoints otherwise alternate capture reads with random
// database writes and device-wide flushes. WAL/NORMAL and atomic per-frame
// transactions remain in use; successful publication requires the final sync. URI
// parameters apply to every pooled connection, including prepared statements.
func openOfflineEvidenceDB(path string) (*db.DB, error) {
	absolute, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	u := url.URL{Scheme: "file", Path: absolute}
	q := url.Values{}
	q.Add("_pragma", "cache_size(-524288)")
	q.Add("_pragma", "wal_autocheckpoint(0)")
	u.RawQuery = q.Encode()
	return db.NewDB(u.String())
}

func checkpointOfflineEvidence(database observationsqlite.DBClient) error {
	var busy, logFrames, checkpointed int
	if err := database.QueryRow("PRAGMA wal_checkpoint(TRUNCATE)").Scan(&busy, &logFrames, &checkpointed); err != nil {
		return fmt.Errorf("checkpoint observation database: %w", err)
	}
	if busy != 0 || logFrames != 0 || checkpointed != 0 {
		return fmt.Errorf("checkpoint observation database incomplete: busy=%d log=%d checkpointed=%d", busy, logFrames, checkpointed)
	}
	return nil
}
