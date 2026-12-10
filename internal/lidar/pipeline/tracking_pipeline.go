package pipeline

import (
	"fmt"
	"reflect"
	"runtime"
	"sort"
	"sync"
	"sync/atomic"
	"time"

	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/debug"
	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"github.com/banshee-data/velocity.report/internal/lidar/l3grid"
	"github.com/banshee-data/velocity.report/internal/lidar/l4bobserve"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l6objects"
	"github.com/banshee-data/velocity.report/internal/lidar/storage/sqlite"
)

// ForegroundForwarder interface allows forwarding foreground points without importing network package.
type ForegroundForwarder interface {
	ForwardForeground(points []l2frames.PointPolar)
}

// shouldThrottleFrame reports whether the expensive downstream pipeline should
// be skipped for a frame that has just arrived.
//
// Three things must all hold. A replay has to be driving the pipeline: the
// throttle exists to stop a PCAP replaying faster than real time from flooding
// clustering and tracking, and it has no business acting on live input. A
// minimum interval has to be configured. And the previous processed frame has
// to be recent enough that this one falls inside that interval.
//
// The replay condition is the one that was missing. The throttle used to run
// unconditionally, justified by setting the cap above the sensor's maximum
// rotation rate — but rotation rate is not arrival spacing. Frames are
// assembled from packets and delivered to the callback in clumps, so two
// completing within the interval trip the gate however slowly the sensor turns.
// A 10 Hz sensor had 5,500 frames throttled against a 25 fps cap in sixteen
// minutes on 2026-08-26, and each throttled frame also skipped AdvanceMisses,
// quietly slowing live track ageing.
func shouldThrottleFrame(replayActive, analysisModeActive *atomic.Bool, minInterval time.Duration, lastProcessed, now time.Time) bool {
	if replayActive == nil || !replayActive.Load() {
		return false
	}
	// Persisted analysis output must never be silently thinned: a throttled
	// frame is recorded as empty, which preserves frame count but drops the
	// clustering/tracking content the recording exists to capture.
	if analysisModeActive != nil && analysisModeActive.Load() {
		return false
	}
	if minInterval <= 0 {
		return false
	}
	if lastProcessed.IsZero() {
		return false
	}
	return now.Sub(lastProcessed) < minInterval
}

// VisualiserPublisher interface allows publishing frames to the gRPC visualiser endpoints (l9endpoints).
type VisualiserPublisher interface {
	Publish(frame interface{})
}

// VisualiserAdapter interface converts tracking outputs to FrameBundle.
type VisualiserAdapter interface {
	AdaptFrame(frame *l2frames.LiDARFrame, foregroundMask []bool, clusters []l4perception.WorldCluster, tracker l5tracks.TrackerInterface, debugFrame interface{}) interface{}
	// AdaptEmptyFrame creates a minimal FrameBundle with no perception
	// data, preserving the frame's timestamp and ID for 1:1 PCAP-to-VRLOG
	// deterministic recording. The frame is marked as FrameTypeEmpty.
	AdaptEmptyFrame(frame *l2frames.LiDARFrame) interface{}
}

// maskedEmptyFrameAdapter is the optional half of VisualiserAdapter that
// takes the foreground mask for a frame that would be published empty, so
// the full-frames replay mode can still give clients the frame's points.
type maskedEmptyFrameAdapter interface {
	AdaptEmptyFrameWithMask(frame *l2frames.LiDARFrame, mask []bool) interface{}
}

// trackedEmptyFrameAdapter preserves predicted and expired track state even
// when a frame has no detections. No cluster or observation is invented.
type trackedEmptyFrameAdapter interface {
	AdaptEmptyFrameWithTracks(frame *l2frames.LiDARFrame, mask []bool, tracker l5tracks.TrackerInterface) interface{}
}

// LidarViewAdapter interface forwards FrameBundle to UDP (LidarView format).
type LidarViewAdapter interface {
	PublishFrameBundle(bundle interface{}, foregroundPoints []l2frames.PointPolar)
}

// isNilInterface checks if an interface value is nil or contains a nil pointer.
// This handles the Go interface nil pitfall where interface{} != nil but the underlying value is nil.
func isNilInterface(i interface{}) bool {
	if i == nil {
		return true
	}
	v := reflect.ValueOf(i)
	switch v.Kind() {
	case reflect.Ptr, reflect.Map, reflect.Slice, reflect.Chan, reflect.Func, reflect.Interface:
		return v.IsNil()
	}
	return false
}

// IsNilInterface is the exported version of isNilInterface for use by
// backward-compatible alias packages.
var IsNilInterface = isNilInterface

// fitGroundSurface fits the regional ground surface from the settled
// background. It is a variable so a test can stand in a surface without
// settling a grid with ring elevations; nothing else replaces it.
var fitGroundSurface = func(manager *l3grid.BackgroundManager, cellMetres float64) (l3grid.RegionalGroundSurface, error) {
	if cellMetres == 0 {
		global, err := l3grid.FitGroundSurfaceFromBackground(manager)
		return l3grid.RegionalGroundSurface{Global: global}, err
	}
	return l3grid.FitRegionalGroundSurfaceFromBackground(manager, cellMetres)
}

// heapBytes returns the current heap allocation in bytes.
func heapBytes() uint64 {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	return m.HeapAlloc
}

// ---------------------------------------------------------------------------
// Stage interfaces — layer-aligned contracts for the tracking pipeline.
//
// These interfaces define the boundaries between processing stages as
// described in docs/lidar/architecture/lidar-layer-alignment-refactor-review.md.
// Current code still uses the monolithic callback below; these contracts
// exist to guide incremental extraction of each stage into its own package.
// ---------------------------------------------------------------------------

// ForegroundStage extracts foreground (moving) points from a frame using
// the learned background model (L3 Grid).
type ForegroundStage interface {
	// ExtractForeground returns a boolean mask where true indicates a foreground point.
	ExtractForeground(polar []l2frames.PointPolar) (mask []bool, err error)
}

// PerceptionStage transforms foreground points into world coordinates,
// applies ground removal, and clusters them (L4 Perception).
type PerceptionStage interface {
	// Perceive takes foreground points and returns world-frame clusters.
	Perceive(foreground []l2frames.PointPolar, sensorID string) ([]l4perception.WorldCluster, error)
}

// TrackingStage updates the tracker state with new cluster observations
// and returns confirmed tracks (L5 Tracks).
type TrackingStage interface {
	// UpdateTracks feeds clusters into the tracker and returns confirmed tracks.
	UpdateTracks(clusters []l4perception.WorldCluster, frameTime time.Time) ([]*l5tracks.TrackedObject, error)
}

// ObjectStage classifies confirmed tracks and attaches semantic labels (L6 Objects).
type ObjectStage interface {
	// Classify assigns or updates object class labels on each track.
	Classify(tracks []*l5tracks.TrackedObject)
}

// PersistenceSink writes pipeline outputs (tracks, observations) to storage.
// It is an adapter — not a domain layer — so implementations live outside
// L3-L6 packages (e.g. internal/lidar/storage/sqlite).
type PersistenceSink interface {
	// PersistTrack writes or updates a track record.
	PersistTrack(track *l5tracks.TrackedObject, frameID string) error
	// PersistObservation writes a single observation for a track.
	PersistObservation(obs *sqlite.TrackObservation) error
}

// DetectionObservationSink is the write-once persistence boundary for L4
// evidence. It is intentionally separate from PersistenceSink: observations
// exist whether an L5 association is accepted, rejected, or never attempted.
type DetectionObservationSink interface {
	Insert(l4bobserve.DetectionObservation) error
}

// StateEstimateSink persists versioned derived state. It is separate from the
// observation sink because estimates may be recomputed, while observations may
// not be revised.
type StateEstimateSink interface {
	Insert(estimate sqlite.TrackEstimate, residual sqlite.TrackResidual) error
}

// FrameEvidenceSink commits immutable observations and their derived online
// state together after L5 has finished a frame. It is optional so live paths
// retain their existing independently configured persistence boundaries.
type FrameEvidenceSink interface {
	InsertFrame([]l4bobserve.DetectionObservation, []sqlite.FrameStateEstimate) error
}

// FrameEvidenceFailureSink is an optional strict-mode extension for offline
// replay. The live callback cannot return an error, so a replay wrapper uses
// this hook to retain preparation failures that occur before a transaction can
// be opened.
type FrameEvidenceFailureSink interface {
	RecordFrameEvidenceFailure(error)
}

func recordFrameEvidenceFailure(sink FrameEvidenceSink, err error) {
	if strict, ok := sink.(FrameEvidenceFailureSink); ok {
		strict.RecordFrameEvidenceFailure(err)
	}
}

// PublishSink sends pipeline outputs to external consumers (visualiser, gRPC).
type PublishSink interface {
	// PublishFrame sends a processed frame to external subscribers.
	PublishFrame(frame *l2frames.LiDARFrame, mask []bool, clusters []l4perception.WorldCluster, tracker l5tracks.TrackerInterface)
}

// TrackingPipelineConfig holds dependencies for the tracking pipeline callback.
type TrackingPipelineConfig struct {
	// ScottPoseFixture applies declared capture-time intervals in offline replay.
	ScottPoseFixture    bool
	PoseSnapshotStore   l3grid.BgStore
	BackgroundManager   *l3grid.BackgroundManager
	FgForwarder         ForegroundForwarder       // Use interface to avoid import cycle
	Tracker             l5tracks.TrackerInterface // Use interface for dependency injection and testing
	Classifier          *l6objects.TrackClassifier
	DB                  *sqlite.SQLDB // Use sqlite.SQLDB to avoid importing database/sql directly
	SensorID            string
	RunManager          *sqlite.RunManager  // Optional: for recording analysis runs
	VisualiserPublisher VisualiserPublisher // Optional: gRPC publisher
	VisualiserAdapter   VisualiserAdapter   // Optional: adapter for gRPC
	LidarViewAdapter    LidarViewAdapter    // Optional: adapter for UDP forwarding

	// ObservationSink persists frozen L4 evidence before L5 tracking. It is
	// disabled unless all three fields are supplied: source and calibration
	// identities must be owned by the capture/pose provider, never guessed by
	// the tracker from a sensor name or an S2 location.
	ObservationSink          DetectionObservationSink
	ObservationSourceID      string
	ObservationCalibrationID string

	// ObservationFrameSink opts into the foreground-complete evidence tap: one
	// l4bobserve.FrameRecord per frame, built from every L3 foreground return
	// and DBSCAN's membership, emitted before L5. It needs the same explicit
	// source and calibration identities as ObservationSink and is independent
	// of it. Nil (the default) leaves the callback's work unchanged.
	ObservationFrameSink ObservationFrameSink

	// StateEstimateSink is enabled only for a source with explicit capture and
	// calibration identities. The live server deliberately leaves it unset
	// until those identities are provided by the capture/pose owner.
	StateEstimateSink       StateEstimateSink
	StateEstimatorID        string
	StateObservationModelID string
	StateParameterHash      string

	// FrameEvidenceSink is the offline full-fidelity path. When present it
	// receives all L4 observations and L5 pairs in one frame transaction.
	FrameEvidenceSink FrameEvidenceSink

	// DebugCollector is shared with the tracker at construction, before callbacks
	// start. Its lifecycle belongs to this serial callback; do not toggle it or
	// share it across pipelines while processing frames.
	DebugCollector *debug.DebugCollector
	// MaxSamplePoints opts an offline caller into bounded cluster evidence.
	// Live callers leave this at zero until the target-device budget is measured.
	MaxSamplePoints int
	// KeepClusterMembers hands the tracker every cluster member for the frame
	// (l4perception.DBSCANParams.KeepMembers), for the near-edge measurement.
	// Nothing records them. Default false.
	KeepClusterMembers bool
	// KeepClusterMembersRuntime, when set, is read beside KeepClusterMembers
	// on every frame: the server stores the tuning config's
	// solid_body.full_members in it, so a config applied at runtime hands
	// the members over without rebuilding the pipeline. Nil means the
	// static value alone.
	KeepClusterMembersRuntime *atomic.Bool

	// MaxFrameRate caps the rate at which frames are fully processed through
	// the tracking pipeline. When frames arrive faster than this rate (e.g.
	// during PCAP catch-up bursts), excess frames are dropped after background
	// update but before the expensive clustering/tracking/serialisation path.
	// Zero means no limit (process every frame).
	//
	// It applies to replays only — see ReplayActive. Headroom above the
	// sensor's rotation rate is not sufficient protection for live data,
	// because the throttle measures how far apart frames arrive at the
	// callback rather than how fast the sensor turns.
	MaxFrameRate float64

	// ReplayActive gates the frame-rate throttle. When nil or false the
	// throttle is disabled entirely and every frame is processed.
	//
	// The throttle exists for one situation: a PCAP replaying faster than real
	// time, where unbounded catch-up floods clustering and tracking. It used to
	// run unconditionally, on the reasoning that a cap above the sensor's
	// maximum rotation rate could never catch live data. That conflates two
	// different quantities. Frames do not arrive evenly spaced just because the
	// sensor turns evenly: they are assembled from packets and delivered in
	// clumps, so any two completing within the minimum interval trip the gate
	// no matter how slowly the sensor is turning. On 2026-08-26 a 10 Hz sensor
	// had 5,500 frames throttled in sixteen minutes against a 25 fps cap.
	//
	// That was not a harmless loss of surplus frames. A throttled frame skips
	// AdvanceMisses — correct for replay catch-up, where advancing misses on a
	// flood of frames would delete tentative tracks within a few hundred
	// milliseconds — but on live data it means track ageing quietly runs slower
	// than configured.
	ReplayActive *atomic.Bool

	// AnalysisModeActive gates the frame-rate throttle off entirely, even
	// during a replay. An analysis-mode replay persists an observation
	// database and/or VRLOG that downstream tooling treats as a complete,
	// semantically-processed record (Phase 0 corpus evidence, HINT scoring,
	// side-by-side comparison). The throttle's publishEmptyFrame path
	// silently converts a throttled foreground frame into an empty one,
	// which only preserves frame cardinality, not the semantic content
	// those consumers actually need. A nil flag is treated as false (not
	// analysis mode), matching ReplayActive's nil handling, so existing
	// callers that never set this field keep today's throttle behaviour.
	AnalysisModeActive *atomic.Bool

	// VoxelLeafSize, when > 0, enables voxel grid downsampling before
	// DBSCAN clustering. Each cubic voxel of this side length (metres) is
	// reduced to a single representative point. Typical value: 0.08.
	// Zero disables voxel downsampling.
	VoxelLeafSize float64

	// DensityPreservingCap scales DBSCAN's MinPts with the subsample fraction
	// whenever a frame exceeds foreground_max_input_points, so the busiest
	// frames keep the density threshold the quiet ones run at (gap analysis
	// D6). Off by default; see l4perception.DBSCANParams.
	DensityPreservingCap bool

	// BorderClasses withholds from L4 the foreground returns that carry the veil border
	// trait (l3bg0028; l3grid.WithholdVeil). Off by default. The published mask, L3's state
	// and the tap's mask are unchanged: only the points handed on to clustering differ.
	BorderClasses bool

	// HeldToL4 hands L4 the returns the track guard holds this frame as well as L3's
	// foreground (l3bg0027). Off by default.
	HeldToL4 bool

	// RadiusGraph clusters by connected components of the XY radius graph (l4clus0005);
	// RadiusGraphOverlap adds a 0.3 m height condition. Off by default.
	RadiusGraph        bool
	RadiusGraphOverlap bool

	// Dwell, when set, runs the dwell policy after each frame's tracking: a
	// confirmed track stationary for the policy's T (DwellAbsorbAfter unless
	// DwellPolicy.AbsorbAfter sets another) has its object absorbed into the
	// L3 background and is ended. NewFrameCallback sets the tracker's
	// stationary drift rule to the policy's (DwellPolicy.Stationary), and
	// refuses a policy DwellPolicy.Validate rejects (BuildFrameCallback
	// returns that as an error). Nil,
	// the default, runs nothing and leaves every frame as it was. Replay
	// experiments dwell_policy, dwell_policy_t40, dwell_policy_t60,
	// dwell_policy_t40_drift2m and dwell_policy_t40_median; see DwellPolicy.
	Dwell *DwellPolicy

	// RangeAdaptiveEps grows DBSCAN's neighbourhood with each point's range
	// from the sensor at l4perception.DefaultRangeAdaptiveEps, never below
	// the tuned eps (experiment l4clus0001). Off by default; see
	// l4perception.RangeAdaptiveEps.
	RangeAdaptiveEps bool

	// FragmentJoin is a default-off motion-supported joining experiment. It
	// uses the previous observed body's prediction, before current association.
	FragmentJoin *config.L4FragmentJoin
	// FragmentJoinTrackerConfig reads the same current noise law used by L5,
	// including runtime changes, even when instrumentation wraps the tracker.
	FragmentJoinTrackerConfig func() l5tracks.TrackerConfig
	// FragmentJoinTrackMembership widens each motion footprint by its
	// projected position uncertainty along and across the body
	// (motionFragmentHints, l4clus0010). Default off; it changes nothing
	// unless FragmentJoin is enabled.
	FragmentJoinTrackMembership bool
	// OnFragmentJoin is an optional offline counter hook, called only when
	// the joining experiment runs. It does not control the partition.
	OnFragmentJoin func(componentsJoined int)
	// OnFragmentJoinRecords is an optional offline hook, called on each frame
	// where the join changed the partition, with one record per joined
	// cluster (fragmentJoinRecords; l4clus0011's merge reference). It does
	// not control the partition.
	OnFragmentJoinRecords func([]FragmentJoinRecord)

	// FeatureExportFunc, when non-nil, is called for every confirmed track
	// after classification. This hook allows exporting feature vectors for
	// ML training data collection. The callback receives the track's
	// extracted features and the current classification result.
	FeatureExportFunc func(trackID string, features l6objects.TrackFeatures, class string, confidence float32)

	// MaxClusterDiameter, MinClusterDiameter and MaxClusterAspectRatio are L4's
	// cluster size filters from the run's tuning. Zero keeps the default
	// configuration's value.
	MaxClusterDiameter    float64
	MinClusterDiameter    float64
	MaxClusterAspectRatio float64
	// ClusterCentre selects the position a cluster reports: "mean", or the
	// medoid otherwise.
	ClusterCentre string
	// HeightBandFloor is the lower bound (metres) for the vertical height
	// band filter. Values are in the same frame as the points passed to
	// FilterVertical — typically sensor frame where Z=0 is the sensor's
	// horizontal plane. Default: −2.8, chosen as ≈ 0.2 m above the road for a
	// ~3 m mount; at the deployed ~2.3 m it is ≈ 0.5 m below the road.
	HeightBandFloor float64

	// HeightBandCeiling is the upper bound (metres) for the vertical height
	// band filter. Default: +1.5 (allows tall trucks above sensor height).
	HeightBandCeiling float64

	// RemoveGround, when true (the default), enables the height band filter
	// that removes ground-plane and overhead-structure returns before
	// clustering. Set to false to disable ground removal entirely.
	RemoveGround bool

	// UseSurfaceGround changes lower clipping from an absolute sensor Z band to
	// height above a plane fitted from settled L3 background. It remains opt-in
	// until the Phase 0 corpus supplies real-site timing and geometry evidence.
	UseSurfaceGround bool
	// SurfaceGround is the tuning file's immutable initial snapshot.
	// SurfaceGroundRuntime, when wired, atomically replaces the entire block.
	SurfaceGround        *config.L4SurfaceGround
	SurfaceGroundRuntime *atomic.Pointer[config.L4SurfaceGround]
	SurfaceGroundFloor   float64 // metres above the fitted surface; default 0.2
	SurfaceGroundCeiling float64 // metres above the fitted surface; default 4.5

	// L3MaskObserver, when set, is handed each published frame's L3
	// foreground mask just before the frame is published: L3's own
	// classification, before the track guard gives the returns it holds
	// inside a tracked object's box the foreground class for clients. It
	// must treat the mask as read-only. Nil, the default, hands it to nobody.
	L3MaskObserver func(frame *l2frames.LiDARFrame, mask []bool)

	// GroundSurfaceForTracker fits the same surface for the tracker's
	// published box (l5tracks.BoxModelConfig.GroundAnchor) and hands it to
	// the tracker, whether or not UseSurfaceGround clips by it: the clip is
	// unchanged. Off by default; the replay experiment box_ground sets it.
	GroundSurfaceForTracker bool

	// GroundSurfaceForReport fits the same surface only to publish it
	// through GroundSurfaceFit, for a caller that reads it beside the
	// defaults' tracks (ground0001's ground report): it neither clips by it
	// nor hands it to the tracker. Off by default.
	GroundSurfaceForReport bool

	// SurfaceGroundRegionMetres is the per-side size of the grid cells the
	// surface-ground fit re-fits independently, so a crest, valley, or a
	// driveway apron meeting the road at a different grade is not forced
	// onto one global plane. 0 uses l3grid.DefaultRegionSizeMetres.
	SurfaceGroundRegionMetres float64

	// GroundSurfaceFit publishes the P11 fit once it succeeds, for a caller
	// that wants the measured gradient after the run (an offline replay
	// reporting a per-site number, or a future live status endpoint) rather
	// than the per-frame filtering path. A nil field, the default, means no
	// caller asked to see it; nothing stores into a nil pointer. Set to a
	// fresh atomic.Pointer before running when this is wanted.
	GroundSurfaceFit *atomic.Pointer[l3grid.RegionalGroundSurface]

	// BenchmarkMode, when non-nil and true, enables per-frame performance
	// tracing: stage timing via FrameTimer, slow-frame alerts, periodic
	// health summaries (heap/goroutines), and pipeline lag detection.
	// When nil or false, all timing logic is skipped (zero overhead).
	// Toggle at runtime via atomic store; the pipeline checks each frame.
	BenchmarkMode *atomic.Bool

	// Profile selects how far up the layer stack this pipeline runs. The
	// zero value resolves to config.DefaultProfile (full), so a config built
	// before profiles existed behaves exactly as it did.
	//
	// The gates land on boundaries the pipeline already had: each one is an
	// early return that emits timing and publishes an empty frame, the same
	// shape as the existing nil-dependency returns beside them.
	Profile config.Profile

	// DisableTrackPersistence, when non-nil and true, skips all DB writes
	// (InsertTrack / InsertTrackObservation) for the frame. Use during
	// analysis replays and parameter sweeps to avoid polluting the
	// production track store. Toggle at runtime via atomic store.
	// When nil or false, normal persistence applies.
	DisableTrackPersistence *atomic.Bool
}

// DBSCANInputCap is the input cap the pipeline clusters under for a
// configured foreground_max_input_points: the value itself, or 8000 when it
// is unset.
func DBSCANInputCap(configured int) int {
	if configured <= 0 {
		return 8000
	}
	return configured
}

// BuildFrameCallback is NewFrameCallback for a config whose options come
// from input: an invalid dwell policy (DwellPolicy.Validate) is refused with
// an error before anything is applied, where NewFrameCallback panics.
func (cfg *TrackingPipelineConfig) BuildFrameCallback() (func(*l2frames.LiDARFrame), error) {
	if cfg.ScottPoseFixture && !isNilInterface(cfg.Tracker) {
		if _, ok := cfg.Tracker.(interface{ UpdatePoseGap(time.Time, string) }); !ok {
			return nil, fmt.Errorf("Scott pose fixture requires a tracker supporting explicit pose gaps")
		}
	}
	if cfg.Dwell != nil {
		if err := cfg.Dwell.Validate(); err != nil {
			return nil, err
		}
	}
	return cfg.NewFrameCallback(), nil
}

// NewFrameCallback creates a FrameBuilder callback that processes frames through
// the full tracking pipeline: foreground extraction, clustering, tracking, and persistence.
//
// It panics if the dwell policy is invalid (DwellPolicy.Validate): such a
// policy would run another rule than the one its report names, and that is a
// programming error, not a run. A caller whose policy comes from input uses
// BuildFrameCallback, which returns the error. Without a policy nothing is
// checked.
func (cfg *TrackingPipelineConfig) NewFrameCallback() func(*l2frames.LiDARFrame) {
	// Snapshot scalar config values so the closure is immune to the caller
	// mutating *cfg after NewFrameCallback returns. Interface/pointer fields
	// (BackgroundManager, Tracker, etc.) are intentionally shared — they
	// carry mutable state that the pipeline must see.
	maxFrameRate := cfg.MaxFrameRate
	voxelLeafSize := cfg.VoxelLeafSize
	heightBandFloor := cfg.HeightBandFloor
	heightBandCeiling := cfg.HeightBandCeiling
	removeGround := cfg.RemoveGround
	useSurfaceGround := cfg.UseSurfaceGround
	surfaceForTracker := cfg.GroundSurfaceForTracker
	surfaceForReport := cfg.GroundSurfaceForReport
	surfaceGroundFloor := cfg.SurfaceGroundFloor
	surfaceGroundCeiling := cfg.SurfaceGroundCeiling
	surfaceGroundRegionMetres := cfg.SurfaceGroundRegionMetres
	sensorID := cfg.SensorID
	// The policy's pointer is shared, like the dependencies below: the
	// callback writes its report there for the caller to read afterwards.
	dwell := cfg.Dwell
	// The clock the policy reads is L5's, so the policy's drift rule goes to
	// the tracker here, before any frame, and the rule the report names is
	// the one the tracker runs. Without a policy the tracker's rule is left
	// as it was configured. A rule the clock does not know is refused here,
	// where it would be applied.
	if dwell != nil {
		if err := dwell.Validate(); err != nil {
			panic(fmt.Sprintf("pipeline.NewFrameCallback: %v (BuildFrameCallback returns this as an error)", err))
		}
	}
	if dwell != nil && !isNilInterface(cfg.Tracker) {
		rule := dwell.Stationary
		cfg.Tracker.UpdateConfig(func(c *l5tracks.TrackerConfig) { c.Stationary = rule })
	}

	// An unset profile means "everything", which is what every caller written
	// before profiles existed intends.
	profile := cfg.Profile
	if profile == "" {
		profile = config.ProfileFull
	}

	// Get RunManager from registry if not explicitly set
	// This allows analysis runs to be started/stopped dynamically via webserver
	getRunManager := func() *sqlite.RunManager {
		if cfg.RunManager != nil {
			return cfg.RunManager
		}
		return sqlite.GetRunManager(sensorID)
	}

	// Frame-rate throttle state. We always run ProcessFramePolarWithMask to
	// keep the background model up to date, but skip the expensive
	// clustering→tracking→serialisation path when frames arrive faster than
	// MaxFrameRate. This prevents burst processing during PCAP catch-up
	// from consuming 250%+ CPU and flooding the gRPC client with drops.
	var lastProcessedTime time.Time
	var minFrameInterval time.Duration
	if maxFrameRate > 0 {
		minFrameInterval = time.Duration(float64(time.Second) / maxFrameRate)
	}
	var throttledFrames atomic.Uint64

	// Periodic DB pruning state.  Prune deleted tracks once per minute to
	// avoid unbounded storage growth from short-lived spurious tracks.
	const deletedTrackTTL = 5 * time.Minute
	const pruneInterval = 1 * time.Minute
	var lastPruneTime time.Time

	// One-shot diag warnings for disabled features. Fires at most once per
	// callback instance (i.e. per PCAP/session) to avoid flooding the log.
	var logFgForwarderNilOnce sync.Once
	var logGroundDisabledOnce sync.Once
	var logSurfaceGroundFallbackOnce sync.Once
	var groundSurface *l3grid.RegionalGroundSurface
	var groundSurfaceGrid *l3grid.BackgroundGrid
	var surfaceVersion uint64
	var surfaceFitAt time.Time
	var surfaceAttemptAt time.Time
	var fittedCellMetres float64
	explicitSurfaceGround := false
	initialSurfaceUse, initialSurfaceFloor, initialSurfaceCeiling, initialSurfaceCell := useSurfaceGround, surfaceGroundFloor, surfaceGroundCeiling, surfaceGroundRegionMetres
	var surfaceInitial *config.L4SurfaceGround
	if cfg.SurfaceGround != nil {
		copy := *cfg.SurfaceGround
		surfaceInitial = &copy
	}
	refreshSurface := func(at time.Time) {
		settings := surfaceInitial
		if cfg.SurfaceGroundRuntime != nil {
			settings = cfg.SurfaceGroundRuntime.Load()
		}
		useSurfaceGround = initialSurfaceUse
		surfaceGroundFloor, surfaceGroundCeiling, surfaceGroundRegionMetres = initialSurfaceFloor, initialSurfaceCeiling, initialSurfaceCell
		explicitSurfaceGround = settings != nil && settings.Enabled
		if settings != nil {
			useSurfaceGround = settings.Enabled
			if settings.Enabled {
				surfaceGroundFloor, surfaceGroundCeiling, surfaceGroundRegionMetres = settings.FloorMetres, settings.CeilingMetres, settings.CellMetres
			}
		}
		needed := profile.RunsLayer(4) && ((removeGround && useSurfaceGround) || surfaceForTracker || surfaceForReport)
		clearSurface := func() {
			groundSurface = nil
			if cfg.GroundSurfaceFit != nil {
				cfg.GroundSurfaceFit.Store(nil)
			}
			if surfaceForTracker && !isNilInterface(cfg.Tracker) {
				cfg.Tracker.SetGroundSurface(nil)
			}
		}
		if !needed {
			surfaceAttemptAt = time.Time{}
			if groundSurface != nil {
				clearSurface()
			}
			return
		}
		version, settled := cfg.BackgroundManager.GroundSurfaceVersion()
		if !settled {
			if groundSurface != nil {
				clearSurface()
			}
			surfaceAttemptAt = time.Time{}
			return
		}
		if groundSurface != nil && groundSurfaceGrid != cfg.BackgroundManager.Grid {
			clearSurface()
			surfaceAttemptAt = time.Time{}
		}
		changed := version != surfaceVersion && (at.Before(surfaceFitAt) || at.Sub(surfaceFitAt) >= time.Second)
		if groundSurface != nil && !changed && fittedCellMetres == surfaceGroundRegionMetres {
			return
		}
		if groundSurface == nil && !surfaceAttemptAt.IsZero() && !at.Before(surfaceAttemptAt) && at.Sub(surfaceAttemptAt) < time.Second && fittedCellMetres == surfaceGroundRegionMetres {
			return
		}
		surfaceAttemptAt, fittedCellMetres = at, surfaceGroundRegionMetres
		surface, err := fitGroundSurface(cfg.BackgroundManager, surfaceGroundRegionMetres)
		if err != nil {
			// A changed background must not keep publishing an obsolete model.
			if groundSurface != nil {
				clearSurface()
			}
			logSurfaceGroundFallbackOnce.Do(func() { diagf("Surface-ground fit waiting for settled background: %v", err) })
			return
		}
		groundSurface, groundSurfaceGrid = &surface, cfg.BackgroundManager.Grid
		tracef("Ground surface: support=%d gradient=%.4f rmse=%.3fm regions=%d cell=%.1fm revision=%d", surface.Global.Support, surface.Global.GradientMetre, surface.Global.RMSEMetres, surface.RegionCount, surface.CellMetres, version)
		surfaceVersion, surfaceFitAt, fittedCellMetres = version, at, surfaceGroundRegionMetres
		if cfg.GroundSurfaceFit != nil {
			cfg.GroundSurfaceFit.Store(groundSurface)
		}
		if surfaceForTracker && !isNilInterface(cfg.Tracker) {
			cfg.Tracker.SetGroundSurface(l3grid.BlendedSurface{Surface: groundSurface})
		}
	}

	// Cache the default DBSCAN params once at callback creation time rather
	// than loading from disk on every frame. The per-frame overrides
	// (Eps, MinPts, MaxInputPoints) from BackgroundParams still apply.
	defaultDBSCANParams := cfg.clusterParams()
	var fragmentJoin config.L4FragmentJoin
	if cfg.FragmentJoin != nil {
		fragmentJoin = *cfg.FragmentJoin
	}
	defaultDBSCANParams.MaxSamplePoints = cfg.MaxSamplePoints
	defaultDBSCANParams.KeepMembers = cfg.KeepClusterMembers
	defaultDBSCANParams.RadiusGraph = cfg.RadiusGraph
	if cfg.RadiusGraphOverlap {
		defaultDBSCANParams.RadiusGraph = true
		defaultDBSCANParams.RadiusGraphZGap = 0.3
	}
	if cfg.RangeAdaptiveEps {
		// The points reach DBSCAN in the sensor frame (identity pose), so
		// the default's origin at (0, 0) is the sensor.
		rangeAdaptive := l4perception.DefaultRangeAdaptiveEps()
		defaultDBSCANParams.RangeAdaptive = &rangeAdaptive
	}

	// One extraction per callback instance: the tap numbers the frames this
	// callback sees. Nil when no ObservationFrameSink is configured.
	tap := newObservationFrameTap(cfg)

	// Pipeline performance tracing state.
	const slowFrameThresholdMs = 50.0  // emit diagf alert when frame exceeds this
	const healthSummaryInterval = 100  // emit health summary every N processed frames
	const timingWindowSize = 100       // rolling window for mean/p95 computation
	var processedFrameCount uint64     // frames that passed throttle and were fully processed
	var frameDurations []float64       // rolling window of frame durations (ms)
	var lastFrameCaptureTime time.Time // for lag ratio computation
	var consecutiveBehind int          // consecutive frames where lag > 1.0

	// Deterministic recording: when a visualiser adapter and publisher are
	// configured, every sensor frame must produce a VRLOG entry — even
	// frames with no foreground objects. This helper publishes a minimal
	// empty FrameBundle (FrameTypeEmpty) at early-return points that would
	// otherwise skip Publish().
	//
	// mask is the frame's foreground mask once it is known, nil before. An
	// adapter in full-frames mode uses it to send the frame's whole classified
	// cloud to clients in place of the empty bundle (the recording still gets
	// the empty one): the frames with nothing in the foreground are the ones
	// a background is best accumulated from.
	hasVisualiser := !isNilInterface(cfg.VisualiserAdapter) && !isNilInterface(cfg.VisualiserPublisher)
	maskedEmpty, _ := cfg.VisualiserAdapter.(maskedEmptyFrameAdapter)
	trackedEmpty, _ := cfg.VisualiserAdapter.(trackedEmptyFrameAdapter)
	// published is the mask as clients get it: under the track guard's edge
	// follow, the returns L3 held inside a tracked object's box are
	// foreground (l3grid.BackgroundManager.PublishedMask). It is a copy then,
	// in a buffer reused frame to frame; otherwise the mask itself.
	var publishBuf []bool
	published := func(mask []bool) []bool {
		out := cfg.BackgroundManager.PublishedMask(mask, publishBuf)
		if len(out) > 0 && !sameBacking(out, mask) {
			publishBuf = out
		}
		return out
	}
	var poseReason string
	publishEmptyFrame := func(frame *l2frames.LiDARFrame, mask []bool, draft *l4bobserve.FrameDraft, gap bool) {
		if profile.RunsLayer(5) && !isNilInterface(cfg.Tracker) {
			// Evidence precedes the state it advances, including on early exits.
			// The deferred finish is idempotent.
			tap.finish(draft)
			if poseReason != "" {
				cfg.Tracker.(interface{ UpdatePoseGap(time.Time, string) }).UpdatePoseGap(frame.StartTimestamp, poseReason)
			} else if gapTracker, ok := cfg.Tracker.(interface{ UpdateGap(time.Time) }); gap && ok {
				gapTracker.UpdateGap(frame.StartTimestamp)
			} else {
				cfg.Tracker.Update(nil, frame.StartTimestamp)
			}
			if runManager := getRunManager(); runManager != nil && runManager.IsRunActive() {
				for _, track := range cfg.Tracker.GetConfirmedTracks() {
					runManager.RecordTrack(track)
				}
			}
		}
		if !hasVisualiser {
			return
		}
		var emptyBundle interface{}
		if trackedEmpty != nil && profile.RunsLayer(5) && !isNilInterface(cfg.Tracker) {
			if mask != nil && cfg.L3MaskObserver != nil {
				cfg.L3MaskObserver(frame, mask)
			}
			if mask != nil {
				mask = published(mask)
			}
			emptyBundle = trackedEmpty.AdaptEmptyFrameWithTracks(frame, mask, cfg.Tracker)
		} else if maskedEmpty != nil && mask != nil {
			if cfg.L3MaskObserver != nil {
				cfg.L3MaskObserver(frame, mask)
			}
			emptyBundle = maskedEmpty.AdaptEmptyFrameWithMask(frame, published(mask))
		} else {
			emptyBundle = cfg.VisualiserAdapter.AdaptEmptyFrame(frame)
		}
		cfg.VisualiserPublisher.Publish(emptyBundle)
	}

	var pose scottPoseReplay
	return func(frame *l2frames.LiDARFrame) {
		if frame == nil {
			return
		}
		// Every frame gets an evidence record when the tap is on, including
		// those that leave through the early returns below. The explicit finish
		// after clustering emits it before L5; this deferred one is then a no-op.
		draft := tap.begin(frame)
		if draft != nil {
			defer tap.finish(draft)
		}
		// Count the rotation here, before any stage can return early. A frame
		// is one sensor rotation whether or not it yields clusters, so an
		// empty street must still advance the count; otherwise the run record
		// undercounts exactly the quiet frames the VRLOG does record, and the
		// two can never be reconciled.
		if runManager := getRunManager(); runManager != nil && runManager.IsRunActive() {
			runManager.RecordFrame(frame.StartTimestamp.UnixNano())
		}

		if cfg.ScottPoseFixture {
			poseReason = pose.beforeFrame(frame, cfg)
			if poseReason != "" {
				draft.Suppress(l4bobserve.StageL3Foreground, poseReason)
				publishEmptyFrame(frame, nil, draft, true)
				return
			}
		}
		if len(frame.Points) == 0 {
			refreshSurface(frame.StartTimestamp)
			publishEmptyFrame(frame, nil, draft, true)
			return
		}

		// Route frame completion to trace log to keep main log quiet during normal runs.
		tracef("[FrameBuilder] Completed frame: %s, Points: %d, Azimuth: %.1f°-%.1f°",
			frame.FrameID, len(frame.Points), frame.MinAzimuth, frame.MaxAzimuth)

		// Use the frame-owned polar representation directly. The L2
		// frame builder populates PolarPoints alongside Points when
		// AddPointsPolar is used, eliminating the per-frame rebuild.
		polar := frame.PolarPoints

		if cfg.BackgroundManager == nil {
			draft.Fail(l4bobserve.StageL3Foreground, "no background model configured")
			publishEmptyFrame(frame, nil, draft, true)
			return
		}

		// Provide extra context at the handoff so we can trace delivery
		var firstAz, lastAz float64
		var firstTS, lastTS int64
		if len(polar) > 0 {
			firstAz = polar[0].Azimuth
			lastAz = polar[len(polar)-1].Azimuth
			firstTS = polar[0].Timestamp
			lastTS = polar[len(polar)-1].Timestamp
		}
		tracef("[FrameBuilder->Pipeline] Delivering frame %s -> %d points (azimuth: %.1f°->%.1f°, ts: %d->%d)",
			frame.FrameID, len(polar), firstAz, lastAz, firstTS, lastTS)

		// Stage 1: Foreground extraction
		// Frame timestamps are wall time for live sensors and capture time for
		// PCAP replay. Using them here lets warm-up duration advance correctly
		// even when an offline replay is intentionally unpaced.
		mask, err := cfg.BackgroundManager.ProcessFramePolarWithMaskAt(polar, frame.StartTimestamp)
		if err != nil || mask == nil {
			opsf("Failed to get foreground mask: %v", err)
			if draft != nil {
				draft.Fail(l4bobserve.StageL3Foreground, fmt.Sprintf("foreground mask unavailable: %v", err))
			}
			publishEmptyFrame(frame, nil, draft, true)
			return
		}

		refreshSurface(frame.StartTimestamp)

		extractMask := mask
		if cfg.HeldToL4 {
			extractMask = cfg.BackgroundManager.MaskWithHeld(mask, nil)
		}
		var withheld bool
		if pose.rebuilt {
			extractMask, withheld = cfg.BackgroundManager.LockedForeground(polar, extractMask)
		}
		if cfg.BorderClasses {
			extractMask, _ = l3grid.WithholdVeil(polar, extractMask, l3grid.DefaultBorderParams())
		}
		foregroundPoints := l3grid.ExtractForegroundPoints(polar, extractMask)
		// The retained evidence ordinals index the actual L4 input. The
		// published mask still describes the raw L3 classification.
		tap.foreground(draft, cfg.BackgroundManager, extractMask, len(foregroundPoints))
		totalPoints := len(polar)

		// Build downsampled background subset for debug overlay.
		// Instead of copying all ~67k background points into an intermediate
		// slice then downsampling, count background points first and stride
		// through the mask in a single pass. This avoids a ~5 MB allocation
		// per frame.
		const maxBackgroundChartPoints = 5000
		backgroundCount := totalPoints - len(foregroundPoints)
		stride := 1
		if backgroundCount > maxBackgroundChartPoints {
			stride = backgroundCount / maxBackgroundChartPoints
		}
		cap := backgroundCount
		if cap > maxBackgroundChartPoints {
			cap = maxBackgroundChartPoints
		}
		backgroundPolar := make([]l2frames.PointPolar, 0, cap)
		bgIdx := 0
		for i, isForeground := range mask {
			if isForeground {
				continue
			}
			if bgIdx%stride == 0 && len(backgroundPolar) < maxBackgroundChartPoints {
				backgroundPolar = append(backgroundPolar, polar[i])
			}
			bgIdx++
		}

		// Cache sensor-frame projections for debug visualization (aligns with polar background chart)
		l3grid.StoreForegroundSnapshot(sensorID, frame.StartTimestamp, foregroundPoints, backgroundPolar, totalPoints, len(foregroundPoints))

		if len(foregroundPoints) == 0 {
			if withheld {
				poseReason = "pose_unavailable:unlocked_cells"
				draft.Suppress(l4bobserve.StageL4Transform, poseReason)
				publishEmptyFrame(frame, mask, draft, true)
				return
			}
			// An observed empty detection set still advances prediction,
			// support and expiry, and produces one recorded frame.
			publishEmptyFrame(frame, mask, draft, false)
			return
		}

		// Frame-rate throttle: skip the expensive downstream pipeline
		// (clustering, tracking, serialisation) when frames arrive faster
		// than MaxFrameRate. Background model update above still runs on
		// every frame so foreground extraction stays accurate.
		//
		// Replays only. Live input is processed frame for frame: there is no
		// catch-up flood to defend against, and skipping AdvanceMisses on live
		// data slows track ageing.
		if shouldThrottleFrame(cfg.ReplayActive, cfg.AnalysisModeActive, minFrameInterval, lastProcessedTime, time.Now()) {
			count := throttledFrames.Add(1)
			if count%50 == 0 {
				diagf("[Pipeline] Throttled %d frames (max %.0f fps)", count, maxFrameRate)
			}
			// Missing processing is explicit unknown support. Advance in capture
			// time just as live input does, without fabricating detections.
			draft.Suppress(l4bobserve.StageL4Transform, "replay frame-rate throttle")
			publishEmptyFrame(frame, mask, draft, true)
			return
		}
		// Kept current even when the throttle is inactive, so a replay
		// starting mid-stream measures from the last frame actually
		// processed rather than from whenever the flag flipped.
		if minFrameInterval > 0 {
			lastProcessedTime = time.Now()
		}

		// --- Performance Tracing ---
		// Timer starts after throttle check to capture only fully-processed frames.
		// Only active when BenchmarkMode is enabled (zero overhead otherwise).
		// All benchmark output uses opsf() (always visible) because the user
		// explicitly opted in via the dashboard checkbox. Using tracef/diagf
		// would hide output at the default --log-level=ops.
		var ft *frameTimer
		var emitTiming func(nPoints, nClusters, nTracks int)
		if cfg.BenchmarkMode != nil && cfg.BenchmarkMode.Load() {
			ft = newFrameTimer(frame.FrameID)
			emitTiming = func(nPoints, nClusters, nTracks int) {
				ft.End()
				totalMs := ft.TotalMs()
				processedFrameCount++

				opsf("[Benchmark] frame=%s total=%.1fms %s points=%d clusters=%d tracks=%d",
					frame.FrameID, totalMs, ft.Format(), nPoints, nClusters, nTracks)

				if totalMs > slowFrameThresholdMs {
					slowName, slowDur := ft.SlowestStage()
					opsf("[Benchmark] SLOW frame=%s total=%.1fms slowest=%s(%.1fms) %s points=%d clusters=%d tracks=%d",
						frame.FrameID, totalMs, slowName, float64(slowDur.Nanoseconds())/1e6,
						ft.Format(), nPoints, nClusters, nTracks)
				}

				// Rolling window of frame durations
				if len(frameDurations) >= timingWindowSize {
					frameDurations = frameDurations[1:]
				}
				frameDurations = append(frameDurations, totalMs)

				// Periodic health summary
				if processedFrameCount%uint64(healthSummaryInterval) == 0 && len(frameDurations) > 0 {
					window := make([]float64, len(frameDurations))
					copy(window, frameDurations)
					sort.Float64s(window)
					var sum float64
					for _, d := range window {
						sum += d
					}
					mean := sum / float64(len(window))
					p95Idx := int(float64(len(window)) * 0.95)
					if p95Idx >= len(window) {
						p95Idx = len(window) - 1
					}
					opsf("[Benchmark] health: processed=%d throttled=%d mean=%.1fms p95=%.1fms heap=%.1fMB goroutines=%d",
						processedFrameCount, throttledFrames.Load(), mean, window[p95Idx],
						float64(heapBytes())/1024/1024, runtime.NumGoroutine())
				}

				// Lag tracking compares processing time with the capture interval. Wall
				// time between synchronous callback completions includes the current
				// processing cost and therefore cannot reveal that replay is behind.
				if !lastFrameCaptureTime.IsZero() {
					interFrameGap := frame.StartTimestamp.Sub(lastFrameCaptureTime)
					frameDur := ft.Total()
					if interFrameGap > 0 && frameDur > interFrameGap {
						consecutiveBehind++
						if consecutiveBehind >= 3 {
							lagRatio := float64(frameDur) / float64(interFrameGap)
							opsf("[Benchmark] BEHIND: lag=%.1fx (processing %.1fms, interval %.1fms) behind for %d frames",
								lagRatio, totalMs, float64(interFrameGap.Nanoseconds())/1e6, consecutiveBehind)
						}
					} else {
						consecutiveBehind = 0
					}
				}
				lastFrameCaptureTime = frame.StartTimestamp
			}
			ft.Stage("forward")
		}

		// Forward foreground points on 2370-style stream if configured
		// Use isNilInterface to handle Go interface nil pitfall
		if !isNilInterface(cfg.FgForwarder) {
			pointsToForward := foregroundPoints
			// If debug range is configured, only forward points within that range
			// This allows isolating specific regions for debugging without flooding the stream
			params := cfg.BackgroundManager.GetParams()
			if params.HasDebugRange() {
				filtered := make([]l2frames.PointPolar, 0, len(foregroundPoints))
				for _, p := range foregroundPoints {
					// Channel is 1-based in PointPolar, but 0-based in params/grid
					if params.IsInDebugRange(p.Channel-1, p.Azimuth) {
						filtered = append(filtered, p)
					}
				}
				pointsToForward = filtered
			}
			if len(pointsToForward) > 0 {
				cfg.FgForwarder.ForwardForeground(pointsToForward)
			}
		} else {
			logFgForwarderNilOnce.Do(func() {
				diagf("FgForwarder is nil, skipping foreground forwarding")
			})
		}

		// Always log foreground extraction for tracking debugging
		tracef("Extracted %d foreground points from %d total", len(foregroundPoints), len(polar))

		// Profile gate: l3-only stops here. The background model has been
		// updated and the foreground mask computed; nothing downstream of L3
		// runs, which is the whole point of the profile.
		if !profile.RunsLayer(4) {
			draft.Suppress(l4bobserve.StageL4Transform, "pipeline profile stops at L3")
			if emitTiming != nil {
				emitTiming(len(foregroundPoints), 0, 0)
			}
			publishEmptyFrame(frame, mask, draft, false)
			return
		}

		// Stage 2: Transform to world coordinates
		if ft != nil {
			ft.Stage("transform")
		}
		worldPoints := l4perception.TransformToWorld(foregroundPoints, nil, sensorID)
		// The retained domain is copied here, before the height-band filter
		// compacts worldPoints in place; the draft also stamps each point's
		// source ordinal so later stages can be traced back to it.
		draft.Retain(worldPoints)

		// Stage 2b: Ground removal (vertical filtering)
		// Remove ground plane and overhead structure returns to reduce false clusters.
		// Bounds are in sensor frame (identity pose): Z=0 is the sensor's horizontal
		// plane, and the road is at approximately −2.3 m for the deployed ~2.3 m mount.
		filteredPoints := worldPoints
		var lowerGroundRejected []l4perception.WorldPoint
		if removeGround {
			if useSurfaceGround && groundSurface != nil {
				floor, ceiling := surfaceGroundFloor, surfaceGroundCeiling
				if floor == 0 && !explicitSurfaceGround {
					floor = .2
				}
				if ceiling == 0 && !explicitSurfaceGround {
					ceiling = 4.5
				}
				filteredPoints, lowerGroundRejected = (l4perception.SurfaceHeightFilter{Surface: *groundSurface, Floor: floor, Ceiling: ceiling}).Filter(worldPoints)
				draft.SurfaceFiltered(filteredPoints, lowerGroundRejected)
			} else {
				var groundFilter *l4perception.HeightBandFilter
				if heightBandFloor != 0 || heightBandCeiling != 0 {
					groundFilter = l4perception.NewHeightBandFilter(heightBandFloor, heightBandCeiling)
				} else {
					groundFilter = l4perception.DefaultHeightBandFilter()
				}
				filteredPoints = groundFilter.FilterVertical(worldPoints)
				draft.HeightBandFiltered(filteredPoints)
				proc, kept, below, above := groundFilter.Stats()
				tracef("Ground filter: %d processed, %d kept, %d below floor, %d above ceiling",
					proc, kept, below, above)
			}
		} else {
			logGroundDisabledOnce.Do(func() {
				diagf("Ground removal disabled, passing %d points through", len(worldPoints))
			})
		}

		if len(filteredPoints) == 0 {
			if emitTiming != nil {
				emitTiming(len(foregroundPoints), 0, 0)
			}
			publishEmptyFrame(frame, mask, draft, false)
			return
		}

		// Stage 2c: Voxel grid downsampling (optional).
		// Reduces point density while preserving spatial structure, which
		// tightens cluster boundaries and speeds up DBSCAN.
		if voxelLeafSize > 0 {
			before := len(filteredPoints)
			filteredPoints = l4perception.VoxelGrid(filteredPoints, voxelLeafSize)
			draft.Voxelled(filteredPoints)
			tracef("Voxel downsample: %d → %d (leaf=%.3fm)",
				before, len(filteredPoints), voxelLeafSize)
		}

		// Stage 3: Clustering (runtime-tunable via background params)
		if ft != nil {
			ft.Stage("cluster")
		}
		dbscanParams := defaultDBSCANParams
		if cfg.KeepClusterMembersRuntime != nil {
			dbscanParams.KeepMembers = cfg.KeepClusterMembers || cfg.KeepClusterMembersRuntime.Load()
		}
		params := cfg.BackgroundManager.GetParams()
		if params.ForegroundMinClusterPoints > 0 {
			dbscanParams.MinPts = params.ForegroundMinClusterPoints
		}
		if params.ForegroundDBSCANEps > 0 {
			dbscanParams.Eps = float64(params.ForegroundDBSCANEps)
		}
		// Cap input points to bound worst-case DBSCAN runtime.
		// Uses foreground_max_input_points from tuning (default 8000) so
		// operators can trade detection accuracy for performance at runtime.
		dbscanParams.MaxInputPoints = DBSCANInputCap(params.ForegroundMaxInputPoints)
		dbscanParams.ScaleMinPtsWhenSubsampled = cfg.DensityPreservingCap

		// Both calls share one implementation; the traced form only returns the
		// labels DBSCAN already computed, so the tap cannot change the clusters.
		var clusters []l4perception.WorldCluster
		var trace l4perception.DBSCANTrace
		if draft != nil || fragmentJoin.Enabled {
			clusters, trace = l4perception.DBSCANWithTrace(filteredPoints, dbscanParams)
		} else {
			clusters = l4perception.DBSCAN(filteredPoints, dbscanParams)
		}
		if fragmentJoin.Enabled && profile.RunsLayer(5) && !isNilInterface(cfg.Tracker) {
			var hints []l4perception.FragmentHint
			var confirmed []*l5tracks.TrackedObject
			if cfg.FragmentJoinTrackerConfig != nil {
				confirmed = cfg.Tracker.GetConfirmedTracks()
				hints = motionFragmentHints(confirmed, frame.StartTimestamp, fragmentJoin, cfg.FragmentJoinTrackerConfig(), cfg.FragmentJoinTrackMembership)
			}
			// JoinMotionFragments neither mutates its input partition nor its
			// trace's labels, so the record reads the partition it was given.
			before, beforeTrace := clusters, trace
			var joined int
			clusters, trace, joined = l4perception.JoinMotionFragments(clusters, trace, dbscanParams, hints, fragmentJoin.MaxGapMetres, fragmentJoin.MarginMetres)
			if cfg.OnFragmentJoin != nil {
				cfg.OnFragmentJoin(joined)
			}
			if joined > 0 && cfg.OnFragmentJoinRecords != nil {
				cfg.OnFragmentJoinRecords(fragmentJoinRecords(before, beforeTrace, clusters, trace, hints, confirmed, frame.FrameID, frame.StartTimestamp, fragmentJoin.MarginMetres))
			}
		}
		if len(lowerGroundRejected) > 0 {
			l4perception.MarkGroundClipped(clusters, lowerGroundRejected)
		}
		// L4 evidence is complete: emit it before L5 can run or return early.
		draft.Clustered(trace, clusters)
		tap.finish(draft)
		if len(clusters) == 0 {
			// No clusters, but still record foreground stats (all points are noise)
			if cfg.Tracker != nil {
				cfg.Tracker.RecordFrameStats(len(filteredPoints), 0)
			}
			if emitTiming != nil {
				emitTiming(len(foregroundPoints), 0, 0)
			}
			publishEmptyFrame(frame, mask, draft, false)
			return
		}

		// Record foreground capture stats: total foreground vs clustered points
		if cfg.Tracker != nil {
			clusteredPointCount := 0
			for _, c := range clusters {
				clusteredPointCount += c.PointsCount
			}
			cfg.Tracker.RecordFrameStats(len(filteredPoints), clusteredPointCount)
		}

		// Record clusters for analysis run if active. The frame itself was
		// already counted on entry.
		if runManager := getRunManager(); runManager != nil && runManager.IsRunActive() {
			runManager.RecordClusters(len(clusters))
		}

		// Always log clustering for tracking debugging
		tracef("Clustered into %d objects", len(clusters))
		var frameObservations []l4bobserve.DetectionObservation
		frameEvidenceReady := cfg.FrameEvidenceSink != nil
		if frameEvidenceReady {
			var err error
			frameObservations, err = freezeDetectionObservations(cfg, frame, clusters)
			if err != nil {
				opsf("Failed to freeze immutable observations: %v", err)
				recordFrameEvidenceFailure(cfg.FrameEvidenceSink, err)
				frameEvidenceReady = false
			}
		} else if err := persistDetectionObservations(cfg, frame, clusters); err != nil {
			opsf("Failed to persist immutable observations: %v", err)
		}
		flushFrameEvidence := func(estimates []sqlite.FrameStateEstimate) {
			if !frameEvidenceReady {
				return
			}
			if err := cfg.FrameEvidenceSink.InsertFrame(frameObservations, estimates); err != nil {
				opsf("Failed to persist frame evidence: %v", err)
			}
		}

		// Profile gate: detect stops here. Clusters exist for this frame but
		// no tracker state is created and no track is ever persisted, which is
		// the distinction that justifies the profile — the CPU saving over
		// full is under 1%.
		if !profile.RunsLayer(5) {
			flushFrameEvidence(nil)
			if emitTiming != nil {
				emitTiming(len(foregroundPoints), len(clusters), 0)
			}
			publishEmptyFrame(frame, mask, draft, false)
			return
		}

		// Stage 4: Track update
		if ft != nil {
			ft.Stage("track")
		}
		if cfg.Tracker == nil {
			flushFrameEvidence(nil)
			if emitTiming != nil {
				emitTiming(len(foregroundPoints), len(clusters), 0)
			}
			publishEmptyFrame(frame, mask, draft, false)
			return
		}

		var debugFrame *debug.DebugFrame
		if cfg.DebugCollector != nil {
			// The adapter assigns the enclosing bundle's frame ID on publication.
			cfg.DebugCollector.BeginFrame(0)
		}
		cfg.Tracker.Update(clusters, frame.StartTimestamp)
		if cfg.DebugCollector != nil {
			debugFrame = cfg.DebugCollector.Emit()
		}

		// Stage 5: Classify and persist confirmed tracks
		if ft != nil {
			ft.Stage("classify")
		}
		confirmedTracks := cfg.Tracker.GetConfirmedTracks()
		tracef("%d confirmed tracks to persist", len(confirmedTracks))

		// Open a per-frame transaction for batching all track/observation writes.
		// Skip entirely when DisableTrackPersistence is set (e.g. analysis replay)
		// or when there are no confirmed tracks to persist.
		var (
			dbTx     *sqlite.SQLTx
			frameID  string
			txFailed bool
		)
		if len(confirmedTracks) > 0 && cfg.DB != nil && (cfg.DisableTrackPersistence == nil || !cfg.DisableTrackPersistence.Load()) {
			frameID = fmt.Sprintf("site/%s", sensorID)
			if tx, txErr := cfg.DB.Begin(); txErr != nil {
				opsf("Failed to begin track persistence tx: %v", txErr)
			} else {
				dbTx = tx
			}
		}

		frameEstimates := make([]sqlite.FrameStateEstimate, 0, len(confirmedTracks))
		for _, track := range confirmedTracks {
			// Re-classify periodically as more observations accumulate.
			// Run every 5 observations after the initial classification
			// so the label improves as kinematic history grows.
			if profile.RunsLayer(6) && cfg.Classifier != nil && track.ObservationCount >= cfg.Classifier.MinObservations {
				needsClassify := track.ObjectClass == "" ||
					(track.ObservationCount%5 == 0)
				if needsClassify {
					cfg.Classifier.ClassifyAndUpdate(track)
					// Write classification back to the live track under the
					// tracker lock so subsequent snapshots carry the label
					// and concurrent readers see consistent state (task 4.3).
					cfg.Tracker.UpdateClassification(
						track.TrackID,
						track.ObjectClass,
						track.ObjectConfidence,
						track.ClassificationModel,
					)
				}
			}

			// Export feature vector via hook (for ML training data)
			if cfg.FeatureExportFunc != nil && cfg.Classifier != nil && track.ObservationCount >= cfg.Classifier.MinObservations {
				features := l6objects.ExtractTrackFeatures(track)
				cfg.FeatureExportFunc(track.TrackID, features, track.ObjectClass, track.ObjectConfidence)
			}

			// Record track for analysis run if active
			if runManager := getRunManager(); runManager != nil && runManager.IsRunActive() {
				runManager.RecordTrack(track)
			}

			// Persist track to database
			if dbTx != nil && !txFailed {
				if err := sqlite.InsertTrack(dbTx, track, frameID); err != nil {
					opsf("Failed to insert track %s: %v", track.TrackID, err)
					txFailed = true
				}

				// Only persist observations for tracks that were matched to a
				// cluster this frame (Misses == 0).  Coasting tracks have
				// Misses > 0 and their position is a Kalman prediction, not a
				// real measurement — persisting those creates phantom straight
				// segments and contaminates quality metrics.
				if track.Misses == 0 {
					obs := trackObservation(track, frame.StartTimestamp.UnixNano(), frameID)
					if err := sqlite.InsertTrackObservation(dbTx, obs); err != nil {
						opsf("Failed to insert observation for track %s: %v", track.TrackID, err)
						txFailed = true
					}
				}
			}

			// The derived record has its own versioned store. It is intentionally
			// allowed in replay when legacy track persistence is disabled, but it
			// must still link to the immutable observation that reached the filter.
			if track.Misses == 0 {
				if cfg.FrameEvidenceSink != nil && track.LastResidual.Valid {
					pair, err := onlineStateEstimate(cfg, track, frame.StartTimestamp.UnixNano())
					if err != nil {
						opsf("Failed to prepare state estimate for track %s: %v", track.TrackID, err)
						recordFrameEvidenceFailure(cfg.FrameEvidenceSink, err)
						frameEvidenceReady = false
					} else {
						// The track row and its observation go in beside the
						// estimate, as the live server files them, so the
						// evidence holds the published box and the label.
						pair.Track = track
						pair.Observation = trackObservation(track, frame.StartTimestamp.UnixNano(), "site/"+sensorID)
						frameEstimates = append(frameEstimates, pair)
					}
				} else if err := persistOnlineStateEstimate(cfg, track, frame.StartTimestamp.UnixNano()); err != nil {
					opsf("Failed to persist state estimate for track %s: %v", track.TrackID, err)
				}
			}
		}

		if dbTx != nil {
			if txFailed {
				if err := dbTx.Rollback(); err != nil {
					opsf("Failed to rollback track persistence tx: %v", err)
				}
			} else if err := dbTx.Commit(); err != nil {
				opsf("Failed to commit track persistence tx: %v", err)
			}
		}
		flushFrameEvidence(frameEstimates)

		if len(confirmedTracks) > 0 {
			diagf("%d confirmed tracks active", len(confirmedTracks))
		}

		// Stage 6: Publish to visualiser (if enabled)
		if ft != nil {
			ft.Stage("publish")
		}
		if !isNilInterface(cfg.VisualiserAdapter) && !isNilInterface(cfg.VisualiserPublisher) {
			if cfg.L3MaskObserver != nil {
				cfg.L3MaskObserver(frame, mask)
			}
			// The published mask: L3's, with the track guard's edge follow
			// giving each tracked object's background returns its class.
			publishMask := published(mask)
			if guard := params.TrackGuard; guard != nil && guard.EdgeFollowCluster && !sameBacking(publishMask, mask) {
				l3grid.FollowBoxes(polar, publishMask,
					edgeBoxes(confirmedTracks, clusters, cfg.Tracker.GetLastAssociations()), guard.EdgeMarginMetres)
			}
			frameBundle := cfg.VisualiserAdapter.AdaptFrame(frame, publishMask, clusters, cfg.Tracker, debugFrame)

			// Publish to gRPC stream
			cfg.VisualiserPublisher.Publish(frameBundle)

			// Also forward to LidarView UDP if adapter is configured
			if !isNilInterface(cfg.LidarViewAdapter) {
				cfg.LidarViewAdapter.PublishFrameBundle(frameBundle, foregroundPoints)
			}

			tracef("[Visualiser] Published frame %s to gRPC", frame.FrameID)
		} else if !isNilInterface(cfg.LidarViewAdapter) {
			// LidarView-only mode (no gRPC)
			// Create a minimal bundle just for LidarView forwarding
			// This preserves the existing behavior when gRPC is disabled
			cfg.LidarViewAdapter.PublishFrameBundle(nil, foregroundPoints)
		}

		// Stage 6b: dwell policy (default off). It runs after the frame's
		// outputs, so the frame that decides reports the track as it was; the
		// absorbed cells and the ended track take effect from the next frame.
		if dwell != nil {
			if ft != nil {
				ft.Stage("dwell")
			}
			dwell.absorbDue(cfg.BackgroundManager, cfg.Tracker, confirmedTracks, clusters,
				foregroundPoints, sensorID, frame.StartTimestamp)
		}

		// Stage 6c: the track guard's holds for the frames that follow: the
		// boxes of the tracks confirmed now, after the dwell policy has ended
		// any it absorbed.
		if guard := params.TrackGuard; guard != nil && guard.HoldTracks {
			held := confirmedTracks
			if dwell != nil {
				held = cfg.Tracker.GetConfirmedTracks()
			}
			cfg.BackgroundManager.SetTrackHolds(holdBoxes(held, guard.HoldMinSpeedMps), frame.StartTimestamp)
		}

		if emitTiming != nil {
			emitTiming(len(foregroundPoints), len(clusters), len(confirmedTracks))
		}

		// Stage 7: Periodic DB pruning of deleted tracks.
		// Runs at most once per pruneInterval to avoid contention.
		if cfg.DB != nil {
			now := time.Now()
			if lastPruneTime.IsZero() || now.Sub(lastPruneTime) >= pruneInterval {
				lastPruneTime = now
				if pruned, err := sqlite.PruneDeletedTracks(cfg.DB, sensorID, deletedTrackTTL); err != nil {
					opsf("Prune deleted tracks failed: %v", err)
				} else if pruned > 0 {
					diagf("Pruned %d deleted tracks older than %v", pruned, deletedTrackTTL)
				}
			}
		}
	}
}

// trackObservation is a confirmed track's lidar_track_observations row at an
// associated frame. It records the per-frame OBB dimensions (not running
// averages) so each observation faithfully records the cluster shape at this
// instant; the averaged values are stored on the track record itself for
// classification and reporting. It also records the published box, which the
// web app's live view draws in place of the OBB when it is present. Its speed
// is the filter's at this instant, |(VX, VY)|, as its velocity is: the
// running mean is the track record's avg_speed_mps. The row carried the
// running mean until figure0002 found it read a third to a half of a truck's
// reference speed, and the lane field and the live view read it as the speed
// at the instant.
func trackObservation(track *l5tracks.TrackedObject, frameUnixNanos int64, frameID string) *sqlite.TrackObservation {
	return &sqlite.TrackObservation{
		TrackID:           track.TrackID,
		TSUnixNanos:       track.LastMeasurementUnixNanos,
		FrameUnixNanos:    frameUnixNanos,
		FrameID:           frameID,
		MeasurementSource: string(track.LastMeasurementSource),
		X:                 track.X,
		Y:                 track.Y,
		Z:                 track.LatestZ,
		VelocityX:         track.VX,
		VelocityY:         track.VY,
		SpeedMps:          track.Speed(),
		HeadingRad:        track.OBBHeadingRad,
		BoundingBoxLength: track.OBBLength,
		BoundingBoxWidth:  track.OBBWidth,
		BoundingBoxHeight: track.OBBHeight,
		HeightP95:         track.HeightP95Max,
		IntensityMean:     track.IntensityMeanAvg,
		BoxX:              track.BoxX,
		BoxY:              track.BoxY,
		BoxHeadingRad:     track.BoxHeadingRad,
		BoxLength:         track.BoxLength,
		BoxWidth:          track.BoxWidth,
	}
}

// clusterParams is the default DBSCAN configuration with the run's cluster size
// filters. Those filters are tuning keys, so a run's file must reach them: the
// default configuration alone would leave a parameter set's values unread.
func (cfg *TrackingPipelineConfig) clusterParams() l4perception.DBSCANParams {
	params := l4perception.DefaultDBSCANParams()
	if cfg.MaxClusterDiameter > 0 {
		params.MaxClusterDiameter = cfg.MaxClusterDiameter
	}
	if cfg.MinClusterDiameter > 0 {
		params.MinClusterDiameter = cfg.MinClusterDiameter
	}
	if cfg.MaxClusterAspectRatio > 0 {
		params.MaxClusterAspectRatio = cfg.MaxClusterAspectRatio
	}
	params.MeanCentre = cfg.ClusterCentre == "mean"
	return params
}
