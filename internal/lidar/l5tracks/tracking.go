package l5tracks

import (
	"fmt"
	"math"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
)

const (
	// CourseAlignmentBins is the number of histogram bins spanning [0, 90]
	// degrees of course-alignment error. Twenty gives 4.5° resolution, which is
	// finer than the quantity is trustworthy at a 5 Hz effective observation
	// rate and cheap enough to keep per track.
	CourseAlignmentBins = 20

	// CourseAlignmentBinWidthDeg is the width of one bin, in degrees.
	CourseAlignmentBinWidthDeg = 90.0 / CourseAlignmentBins

	// CourseAlignmentMinSpeedMps is the speed below which course is not a
	// meaningful reference direction: the velocity heading is dominated by
	// estimator noise, so comparing the box against it measures nothing.
	CourseAlignmentMinSpeedMps = 2.0

	// StationarySpeedMps is the Kalman speed at or below which L5 treats a
	// track as not moving. It is the threshold under which the velocity no
	// longer resolves the OBB heading and the velocity-trail alignment is not
	// sampled (tracking_update.go), and the stationary clock (StationaryFor)
	// reads the same value, so L5 has one notion of stationary, not two.
	StationarySpeedMps = 0.5

	// StationaryDriftMetres bounds how far a track may move from where its
	// stationary run began and still be in that run. Speed alone admits a
	// creep: a queue edging forward at 0.3 m/s is under StationarySpeedMps
	// and covers 6 m in 20 s. A metre is a sixth of that creep and just above
	// the jitter of a still object's measured position (on kirk0, within
	// 0.67 m of its median over 71 s), so a run survives the jitter and
	// restarts on the creep. It is a judgement, not a fit: a track whose
	// position jumps further, as a fragment's can, restarts its run, which
	// errs towards leaving the track alone. It is the default of
	// StationaryRule.DriftMetres.
	StationaryDriftMetres = 1.0

	// StationaryMedianWindowFrames bounds the running median of
	// StationaryAnchorMedian to the run's last this many observed estimates,
	// so a frame costs the same however long the run. It is 40 s at 10 Hz,
	// the T of the dwell policy that uses the median, so up to the frame the
	// policy can act the median is the whole run's. A shorter window lets a
	// steady creep carry the median along with it: the median trails the
	// track by half the window's span, so a creep slower than twice the
	// drift over the window (0.1 m/s at 200 frames) never restarts the run.
	StationaryMedianWindowFrames = 400

	// SustainedLockFrames is how many consecutive locked frames count as a
	// sustained heading lock, and equally how many consecutive unlocked frames
	// count as a genuine release. Short locks are the guards doing their job on
	// a single bad cluster; a sustained one that never releases is the trap.
	SustainedLockFrames = 5
)

// TrailAnchor identifies the display point without allocating per-sample tokens.
type TrailAnchor uint8

const (
	TrailAnchorUnrecorded TrailAnchor = iota
	TrailAnchorFilterState
	TrailAnchorPublishedBox
)

func (a TrailAnchor) String() string {
	switch a {
	case TrailAnchorFilterState:
		return "filter_state"
	case TrailAnchorPublishedBox:
		return "published_box_center"
	default:
		return ""
	}
}

// TrackPoint represents a single point in a track's history.
type TrackPoint struct {
	X         float32
	Y         float32
	Timestamp int64 // Unix nanos
	// Support says whether this point was observed or coasted, and when
	// coasted, why. A trail is otherwise a smooth line through evidence and
	// hypothesis alike. Zero for points not produced by the live tracker,
	// such as history restored from storage. See continuity.go.
	Support ObservationSupport
	// Display geometry is captured after the published box update. X/Y above
	// remain filter history for metrics; never replace them with a box centre.
	FrameUnixNanos               int64
	DisplayX, DisplayY, DisplayZ float32
	DisplayAnchor                TrailAnchor
}

// TrackedObject represents a single tracked object in the tracker.
type TrackedObject struct {
	bumperMotion bumperMotionState
	// Identity + shared measurement fields (persisted to both lidar_tracks
	// and lidar_run_tracks)
	TrackID          string
	CreationSequence int64 // Deterministic association ordering; UUID remains public identity
	TrackMeasurement

	// Lifecycle counters
	Hits   int // Consecutive successful associations
	Misses int // Consecutive missed associations

	// Kalman state (world frame): [x, y, vx, vy]
	X  float32 // Position X
	Y  float32 // Position Y
	VX float32 // Velocity X
	VY float32 // Velocity Y

	// Kalman covariance (4x4, row-major)
	P [16]float32

	// LastMeasurement is the source and acquisition time of the accepted L4
	// geometry that produced the current state. It is copied into the legacy
	// per-track observation row; it is not a mutable replacement for the raw
	// DetectionObservation record.
	LastMeasurementSource    MeasurementSource
	LastMeasurementUnixNanos int64
	LastClusterID            int64
	LastResidual             FilterResidual
	// foundingMeasurement is the measurement initTrack seeded the state
	// from, and foundingExtent its cluster's footprint. TwoPointVelocityInit
	// differences the second measurement against the first and compares the
	// two footprints; nothing else reads either.
	foundingMeasurement PositionMeasurement
	foundingExtent      clusterFootprint
	// gate is the covariance a tentative track is gated and costed with under
	// VelocityPriorGated: the one it would hold under the shipped birth
	// prior. See velocity_prior_gated.go.
	gate gateCovariance

	// Capture-time state and coast accounting; see time_domain.go.
	//
	// StateUnixNanos is the capture time the Kalman state refers to: the
	// frame time after each prediction, or the measurement time after a
	// MeasurementTimePrediction update. When an interval is clamped (to
	// MaxPredictDt by default, or to the CaptureGapPrediction limit) the
	// state is re-anchored at the frame time and the unpredicted remainder is
	// counted in TimeDomainStats, the convention the default clamp has always
	// followed. LastObservedUnixNanos is the state
	// time of the last accepted observation. It differs from
	// LastMeasurementUnixNanos, which is evidence (the acquisition time of
	// the cluster geometry), while this is the estimator's own clock.
	//
	// CoastAgeSecs is how long, in capture time, the track has now gone
	// without an observation: zero on a frame it is observed. MaxCoastAgeSecs
	// is the longest unobserved interval it has closed. Unlike Misses and
	// MaxOcclusionFrames these count elapsed capture time, so frames that
	// never reached the tracker are not silently forgiven.
	StateUnixNanos        int64
	LastObservedUnixNanos int64
	CoastAgeSecs          float32
	MaxCoastAgeSecs       float32

	// Existence, separate from observation; see continuity.go. LastSupport is
	// the latest instant's support token, recorded whether or not the instant
	// reached History. Existence is the continuity hypothesis it implies,
	// distinct from TrackState and from the solid-body EstimationState.
	// ExpiryReason says why a deleted track was deleted. inflatedCoastSecs is
	// the coast age CaptureTimeInflation has already charged for.
	LastSupport       ObservationSupport
	Existence         ExistenceState
	ExpiryReason      ExpiryReason
	inflatedCoastSecs float32

	// The stationary clock; see observeStationary and StationaryFor.
	// stationaryRun says the track is in a stationary run, which began at
	// frame time stationarySinceNanos with the track at the anchor.
	// stationaryWindow holds the run's recent estimates under
	// StationaryAnchorMedian and is nil under the default rule. A snapshot
	// shares the pointer; only the tracker, under its lock, reads or writes
	// it.
	stationaryRun                        bool
	stationarySinceNanos                 int64
	stationaryAnchorX, stationaryAnchorY float32
	stationaryWindow                     *stationaryWindow

	// History of positions
	History []TrackPoint

	// Speed history for jitter/variance analysis and classification features
	speedHistory []float32

	// OBB heading (smoothed via exponential moving average)
	OBBHeadingRad float32       // Smoothed heading from oriented bounding box
	HeadingSource HeadingSource // Source of the current heading (for debug rendering)

	// Latest per-frame OBB dimensions (instantaneous, for real-time rendering)
	OBBLength         float32 // Latest frame bounding box length (metres)
	OBBWidth          float32 // Latest frame bounding box width (metres)
	OBBHeight         float32 // Latest frame bounding box height (metres)
	AxisScoreGap      float32 // Heuristic cost margin, not calibrated confidence
	AxisAbstentionRun int     // Consecutive axis-path abstentions, running

	// The published box under the box model (TrackerConfig.BoxModel; see
	// box_model.go): centre, heading and extents that agree with each other
	// and with the points. Zero length when the model is off or has not
	// seen the track's points; viewers then draw the legacy OBB fields at
	// the tracked position.
	BoxX, BoxY    float32
	BoxHeadingRad float32
	BoxLength     float32
	BoxWidth      float32
	// BoxZ and BoxHeight are the published box's base and height when
	// BoxModelConfig.GroundAnchor stands it on the fitted surface; zero
	// otherwise, when viewers draw LatestZ and OBBHeight, which stay this
	// frame's cluster values either way.
	BoxZ      float32
	BoxHeight float32
	box       *BoxEstimator
	// overlapCoasts counts this coast's frames whose drawn box lay on a
	// live confirmed track's (TrackerConfig.OverlapEndFrames).
	overlapCoasts int
	// birthGated counts the frames a tentative track's update lay inside a
	// live confirmed body (TrackerConfig.BirthGateOnBody).
	birthGated int
	// artefact is what TrackerConfig.ArtefactBirthGate reads of a
	// tentative track's clusters; untouched with the gate off.
	artefact artefactEvidence

	// Extent beliefs: revisable lower-bound estimates of the object's body
	// dimensions, built from confidently assigned observations only. They are
	// deliberately not running means of raw spans; see heading_extent.go.
	lengthBelief, widthBelief extentBelief
	// reacquisitionExtent is the same kind of belief about the longest span,
	// fed only under OcclusionContinuity.ReacquisitionGuard, which reads it;
	// see reacquisitionBelief.
	reacquisitionExtent extentBelief

	// solidBody is the near-edge solid-body estimate, populated only under
	// TrackerConfig.SolidBody and read through SolidBody(). It is a value, so
	// a snapshot copy of the track is an independent copy of it.
	solidBody solidBodyTrack

	// Latest Z from the associated cluster OBB (ground-level, used for rendering)
	LatestZ float32

	// Track quality metrics
	TrackLengthMeters  float32 // Distance travelled between observed positions, across gaps (metres)
	TrackDurationSecs  float32 // Total lifetime (seconds)
	OcclusionCount     int     // Number of missed frames (gaps)
	MaxOcclusionFrames int     // Longest gap in observations
	// The same over gaps the track was observed again after. A confirmed
	// track coasts out for up to MaxMissesConfirmed frames before deletion;
	// that open gap is in the two counters above and not in these.
	ClosedOcclusionCount     int
	MaxClosedOcclusionFrames int
	SpatialCoverage          float32 // % of bounding box covered by observations
	NoisePointRatio          float32 // Ratio of noise points to cluster points

	// Velocity-Trail Alignment Metrics
	// Measures how well the Kalman velocity vector aligns with the actual
	// direction of travel computed from recent trail positions. A perfectly
	// aligned track has AlignmentMeanRad ≈ 0.
	AlignmentSampleCount int     // Number of alignment samples taken
	AlignmentSumRad      float32 // Running sum of angular differences (radians)
	AlignmentMeanRad     float32 // Running mean angular difference (radians, [0, π])
	AlignmentMisaligned  int     // Count of samples where angular diff > π/4 (45°)

	// Heading Jitter Metrics
	// Measures frame-to-frame OBB heading instability (spinning bounding boxes).
	//
	// Caution: a heading that never updates has zero jitter. This metric alone
	// cannot distinguish a stable box from a locked one, so it must be read
	// alongside CourseAlignment below, which measures whether the box is
	// pointing the right way at all.
	HeadingJitterSumSq float64 // Running sum of squared heading deltas (radians²)
	HeadingJitterCount int     // Number of heading delta samples

	// Course Alignment Metrics
	// Measures the angle between the OBB heading and the direction of travel,
	// folded to [0, 90]: 0 means the box is aligned with the course, 90 means
	// it lies across it. An OBB is symmetric, so a 180° difference is the same
	// physical box and folds to 0; a 90° difference is a length/width swap and
	// is the worst case.
	//
	// Stored as a fixed-bin histogram rather than a sample slice so that the
	// per-track cost stays constant on the Pi. Percentiles are recovered by
	// CourseAlignmentPercentileDeg.
	CourseAlignmentHist  [CourseAlignmentBins]uint32 // 5° bins over [0, 90]
	CourseAlignmentCount int                         // Number of samples taken

	// Heading Lock Telemetry
	// The heading guards in tracking_update.go suppress the OBB heading update
	// and record HeadingSourceLocked. Guard 3 compares each measurement against
	// the *smoothed* heading, so once that has drifted more than 60° from the
	// truth every correct measurement is rejected and the lock cannot release
	// on its own. These counters exist to make that trap visible: a track that
	// enters a sustained lock and never leaves it is the failure mode.
	HeadingSourceCounts  [HeadingSourceCount]uint32 // Frames attributed to each source
	HeadingLockedFrames  int                        // Total frames with the heading locked
	CurrentLockRun       int                        // Consecutive locked frames, running
	LongestLockRun       int                        // Longest consecutive locked run
	currentUnlockRun     int                        // Consecutive unlocked frames, running
	EnteredSustainedLock bool                       // Reached SustainedLockFrames consecutively
	RecoveredAfterLock   bool                       // Any unlocked frame after a sustained lock
	ReleasedAfterLock    bool                       // Ran unlocked for SustainedLockFrames after that
	LockEpisodes         int                        // Number of distinct lock runs
	HeadingRejectionRun  int                        // Consecutive Guard 3 rejections, running
	HeadingLockReleases  int                        // Times the rejection counter forced a release
	HeadingEpisodes      HeadingEpisodeState        // Terminal episode, unlike the lifetime flags above

	// Residuals and Association are Phase 0 filter-consistency instrumentation:
	// what the observation disagreed with the prediction about, and how often
	// there was an observation at all. See residuals.go.
	Residuals   ResidualBands
	Association AssociationBands

	// FragmentPairingsRejected counts cluster/track pairings forbidden by the
	// fragment guard in associate(). It is per evaluated pairing per frame, not
	// per frame, so it indicates pressure rather than a count of lost frames.
	FragmentPairingsRejected int

	// Speed Jitter Metrics
	// Measures frame-to-frame Kalman speed instability (m/s).
	SpeedJitterSumSq float64 // Running sum of squared speed deltas ((m/s)²)
	SpeedJitterCount int     // Number of speed delta samples
	PrevSpeedMps     float32 // Previous frame speed for delta computation

	// Merge/split coherence (task 3.3)
	// When a cluster is significantly larger than the track's historical
	// OBB, it may be a merge of two objects. When a confirmed track's
	// cluster suddenly shrinks while a new track appears nearby, it is
	// likely a split. These flags are advisory — used by quality metrics
	// and labelling rather than hard rejection.
	MergeCandidate bool   // true when current cluster area ≫ historical average
	SplitCandidate bool   // true when current cluster area ≪ historical average while nearby new track appears
	LinkedTrackID  string // if non-empty, the track this one was split from or merged with
}

// Tracker manages multi-object tracking with explicit lifecycle states.
type Tracker struct {
	Tracks      map[string]*TrackedObject
	NextTrackID int64
	Config      TrackerConfig

	// Last update timestamp for dt computation: the frame clock, in capture
	// time. See time_domain.go.
	LastUpdateNanos int64

	// frameClusters are this update's clusters, for the published box's
	// neighbours; nil outside Update.
	frameClusters []WorldCluster

	// groundSurface is the fitted ground surface the published box stands
	// on under BoxModelConfig.GroundAnchor; nil until SetGroundSurface.
	groundSurface l4perception.HeightSurface

	// timeStats records the capture-time stream for diagnostics.
	timeStats TimeDomainStats
	// continuity records support, expiry and reacquisition for diagnostics.
	// A track whose CreationSequence exceeds continuityBornAfter was born in
	// the current continuity window.
	continuity          ContinuityStats
	continuityBornAfter int64

	// Fragmentation counters (reset via ResetFragmentation)
	TracksCreated   int
	TracksConfirmed int

	// Scene-level foreground capture accumulators.
	// Updated via RecordFrameStats() from the tracking pipeline.
	TotalForegroundPoints int64 // Running total of foreground points entering DBSCAN
	ClusteredPoints       int64 // Running total of points assigned to DBSCAN clusters

	// Empty box accumulators — updated in Update() per frame.
	EmptyBoxFrames int64 // Running sum of unmatched active tracks across frames
	TotalBoxFrames int64 // Running sum of active tracks across frames

	// solidBodyReferenceChanges counts the solid bodies' reference changes;
	// read via SolidBodyReferenceChanges().
	solidBodyReferenceChanges SolidBodyReferenceChanges
	// nearEdgePairs keeps this frame's near-edge measurement per pairing the
	// A2 gate made, for the update to reuse. Cleared per frame.
	nearEdgePairs map[nearEdgePairKey]nearEdgeFrame

	// lastAssociations stores the result of the most recent associate() call.
	// It is a slice indexed by cluster index; each element is the trackID
	// the cluster was associated with, or "" if unassociated.
	// Protected by mu — read via GetLastAssociations().
	lastAssociations []string

	// DebugCollector captures algorithm internals for visualisation (optional)
	DebugCollector DebugCollector
	// filterSteps records each frame's prior and posterior for an attached
	// offline observer (a smoother). Nil, the default, records nothing. See
	// filter_steps.go.
	filterSteps *filterStepRecorder
	// Window baselines outlive individual tracks and exclude warm-up when reset
	// at the scoring boundary. Per-track lifetime metrics remain unchanged.
	baselineEnabled     bool
	baselineResiduals   ResidualBands
	baselineAssociation AssociationBands
	baselineSteadiness  steadinessWindow

	// Calibration window: pre-gate samples, the pre-gate band set and open
	// gate-rejection events (pregate.go). Off unless
	// BeginUncertaintyCalibration opened it; read-only with respect to tracks.
	calibrationEnabled        bool
	preGate                   PreGateBands
	uncertaintySamples        []UncertaintySample
	uncertaintySamplesDropped int
	uncertaintySampleCap      int
	pendingRejections         map[string]*pendingGateRejection

	mu sync.RWMutex
}

// DebugCollector interface for tracking algorithm instrumentation.
// Allows decoupling from the debug package to avoid circular dependencies.
type DebugCollector interface {
	IsEnabled() bool
	RecordAssociation(clusterID int64, trackID string, distSquared float32, accepted bool)
	RecordGatingRegion(trackID string, centerX, centerY, semiMajor, semiMinor, rotation float32)
	RecordInnovation(trackID string, predX, predY, measX, measY, residualMag float32)
	RecordPrediction(trackID string, x, y, vx, vy float32)
}

// UpdateConfig applies the given function to the tracker's configuration
// under the tracker lock. This is the safe way to mutate Config fields
// from outside the tracking goroutine (e.g. HTTP tuning handlers).
func (t *Tracker) UpdateConfig(fn func(*TrackerConfig)) {
	t.mu.Lock()
	defer t.mu.Unlock()
	previousAxisMode := t.Config.OBBAxisCoherenceEnabled
	previousSolidBody := t.Config.SolidBody
	previousNearEdge := t.Config.NearEdgeTracking
	fn(&t.Config)
	if previousAxisMode != t.Config.OBBAxisCoherenceEnabled {
		for _, track := range t.Tracks {
			track.lengthBelief, track.widthBelief = extentBelief{}, extentBelief{}
			track.AxisScoreGap, track.AxisAbstentionRun = 0, 0
		}
	}
	if previousSolidBody != t.Config.SolidBody || previousNearEdge != t.Config.NearEdgeTracking {
		// A solid body built under other options, or no longer maintained,
		// would be read as current. Each track reseeds at its next
		// observation if the option is still on. A tracked state already on
		// the body centre keeps its position: the reseeded body is on the
		// medoid, so its next fix translates by the little that remains.
		// Nothing switches these options at runtime today.
		for _, track := range t.Tracks {
			track.solidBody = solidBodyTrack{}
		}
	}
}

// GetConfig returns a snapshot of the tracker's current configuration
// under a read lock. Safe to call from any goroutine.
func (t *Tracker) GetConfig() TrackerConfig {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return t.Config
}

// Reset clears all tracks and resets the tracker to its initial state.
// This is used between sweep permutations to ensure each combination
// starts with a clean tracker (no residual Kalman filter state).
func (t *Tracker) Reset() {
	t.mu.Lock()
	defer t.mu.Unlock()
	clearedTracks := len(t.Tracks)
	t.Tracks = make(map[string]*TrackedObject)
	t.NextTrackID = 1
	t.LastUpdateNanos = 0
	t.timeStats = TimeDomainStats{}
	t.continuity = ContinuityStats{}
	t.continuityBornAfter = 0
	t.lastAssociations = nil
	t.TotalForegroundPoints = 0
	t.ClusteredPoints = 0
	t.EmptyBoxFrames = 0
	t.TotalBoxFrames = 0
	t.baselineEnabled = false
	t.baselineResiduals = ResidualBands{}
	t.baselineSteadiness = steadinessWindow{}
	t.baselineAssociation = AssociationBands{}
	t.filterSteps.endAll(ChainEndReset)
	t.calibrationEnabled = false
	t.preGate = PreGateBands{}
	t.uncertaintySamples = nil
	t.uncertaintySamplesDropped = 0
	t.pendingRejections = nil
	t.solidBodyReferenceChanges = SolidBodyReferenceChanges{}
	t.nearEdgePairs = nil
	diagf("Tracker reset: cleared_tracks=%d", clearedTracks)
}

// NewTracker creates a new tracker with the specified configuration.
func NewTracker(config TrackerConfig) *Tracker {
	tracker := &Tracker{
		Tracks:      make(map[string]*TrackedObject),
		NextTrackID: 1,
		Config:      config,
	}
	diagf("Tracker created: max_tracks=%d hits_to_confirm=%d max_misses=%d max_misses_confirmed=%d",
		config.MaxTracks, config.HitsToConfirm, config.MaxMisses, config.MaxMissesConfirmed)
	return tracker
}

// Update processes a new frame of clusters and updates tracks.
// This is the main entry point for the tracking pipeline.
//
// timestamp is the frame's capture time, never the host's wall clock: it is
// the only source of elapsed time the estimator has. See time_domain.go.
func (t *Tracker) Update(clusters []WorldCluster, timestamp time.Time) {
	t.updateFrame(clusters, timestamp, false, "")
}

// UpdateGap advances the estimator over an explicit unavailable frame. Unlike
// an observed empty detection set, a gap cannot explain an absence as an exit
// or occlusion. Predictions, support, coast age and expiry still advance in
// capture time, without adding an observation.
func (t *Tracker) UpdateGap(timestamp time.Time) {
	t.updateFrame(nil, timestamp, true, "")
}

// UpdatePoseGap records why this rotation supplied prediction only.
func (t *Tracker) UpdatePoseGap(timestamp time.Time, reason string) {
	t.updateFrame(nil, timestamp, true, reason)
}

func (t *Tracker) updateFrame(clusters []WorldCluster, timestamp time.Time, gap bool, reason string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.frameClusters = clusters
	defer func() { t.frameClusters = nil }()

	nowNanos := timestamp.UnixNano()

	// Compute dt (time delta since last update). Never negative; a gap beyond
	// MaxPredictDt is clamped unless CaptureGapPrediction is set, and the
	// unclamped gap is recorded either way. See frameInterval.
	dt := t.frameInterval(nowNanos)
	t.LastUpdateNanos = nowNanos

	if traceLogger != nil {
		activeBefore := 0
		for _, track := range t.Tracks {
			if track.TrackState != TrackDeleted {
				activeBefore++
			}
		}
		tracef("Update start: ts=%d clusters=%d active_tracks=%d dt=%.3f gap=%.3f",
			nowNanos, len(clusters), activeBefore, dt, t.timeStats.LastGapSecs)
	}

	// Step 1: Refresh each active track's capture-time coast age, expire any
	// that have outlived their capture-time bound (a no-op unless
	// MaxCoastSecs* or ClassCoastBounds is set), and predict the rest to the
	// current time. The expiry precedes association on purpose: see
	// TrackerConfig. The class bound is judged here against the last
	// instant's explanation, the latest there is.
	deletedThisFrame := 0
	for _, track := range t.Tracks {
		if track.TrackState == TrackDeleted {
			continue
		}
		if t.observeCoastAge(track, nowNanos) {
			t.deleteExpired(track, nowNanos, ExpiryCoastAge)
			deletedThisFrame++
			continue
		}
		if reason, expired := t.classCoastExpired(track, track.LastSupport); expired {
			t.deleteExpired(track, nowNanos, reason)
			deletedThisFrame++
			continue
		}
		t.predictSpan(track, t.trackInterval(track, dt, nowNanos))
		track.StateUnixNanos = nowNanos
	}

	// Step 2: Associate clusters to tracks using gating. Inside a calibration
	// window the pairings are also evaluated before the gate, from the same
	// predicted state, and resolved against the assignment; neither step
	// writes to a track.
	var preGate *preGateFrame
	if t.calibrationEnabled {
		preGate = t.observePreGate(clusters, dt)
	}
	associations := t.associate(clusters, dt)
	t.lastAssociations = associations
	if preGate != nil {
		t.resolvePreGate(preGate, associations)
	}
	sharedDetections := t.observeSharedDetections(clusters, associations, nowNanos)

	// Step 3: Update matched tracks
	matchedTracks := make(map[string]bool)
	newlyConfirmed := 0
	// The live bodies a tentative track may not be born inside: the
	// confirmed tracks matched this frame, measured before any update or
	// promotion, so the test reads the same bodies whatever the order.
	var birthBodies []drawnRect
	if t.Config.BirthGateOnBody {
		birthBodies = t.liveConfirmedBodies(clusters, associations)
	}
	for clusterIdx, trackID := range associations {
		if trackID != "" {
			track := t.Tracks[trackID]
			t.observeBaselineAssociation(track, true)
			matchedTracks[trackID] = true
			t.attachNearEdgePair(track, clusterIdx)
			if !t.updateMatched(track, clusters[clusterIdx], nowNanos) {
				continue
			}
			if t.Config.BirthGateOnBody && track.TrackState == TrackTentative {
				if t.birthGate(track, birthBodies, nowNanos) {
					deletedThisFrame++
					continue
				}
			}
			if t.Config.ArtefactBirthGate && track.TrackState == TrackTentative {
				track.artefact.observe(clusters[clusterIdx])
			}

			// Promote tentative → confirmed
			if track.TrackState == TrackTentative && track.Hits >= t.Config.HitsToConfirm {
				if t.Config.ArtefactBirthGate && t.holdArtefactBirth(track, nowNanos) {
					continue
				}
				track.TrackState = TrackConfirmed
				t.TracksConfirmed++
				if track.CreationSequence > t.continuityBornAfter {
					t.continuity.TracksConfirmed++
				}
				newlyConfirmed++
				diagf("Track confirmed: track_id=%s hits=%d observations=%d cluster_id=%d",
					track.TrackID, track.Hits, track.ObservationCount, clusters[clusterIdx].ClusterID)
			}
		}
	}

	// Step 3b: Merge/split coherence detection (task 3.3).
	// After association, flag tracks whose associated cluster dimensions
	// deviate significantly from their historical averages. A cluster
	// much larger than the track's average suggests a merge; much smaller
	// suggests a split. These flags are advisory for quality metrics.
	mergeSizeRatio := float64(t.Config.MergeSizeRatio)
	splitSizeRatio := float64(t.Config.SplitSizeRatio)
	for clusterIdx, trackID := range associations {
		if trackID == "" {
			continue
		}
		track := t.Tracks[trackID]
		if track.ObservationCount < 3 {
			continue // need history to compare against
		}
		clusterArea := float64(clusters[clusterIdx].BoundingBoxLength) * float64(clusters[clusterIdx].BoundingBoxWidth)
		historicalArea := float64(track.BoundingBoxLengthAvg) * float64(track.BoundingBoxWidthAvg)
		if historicalArea < 0.01 {
			continue // avoid division by zero
		}
		ratio := clusterArea / historicalArea
		track.MergeCandidate = ratio > mergeSizeRatio
		track.SplitCandidate = ratio < splitSizeRatio
	}

	// Step 3c: Update each matched track's solid body (default off). It runs
	// after 3b so this frame's merge flag can refuse this frame's extents, and
	// it reads the tracked state without writing it.
	if t.Config.SolidBody.Enabled {
		for clusterIdx, trackID := range associations {
			if trackID != "" {
				if track := t.Tracks[trackID]; t.Config.SolidBody.SharedOrientation && track != nil && track.TrackState != TrackDeleted {
					// The solid body takes the box's heading posterior, so the
					// box's heading half runs first; 3d places the box.
					t.advanceBoxHeading(track, &clusters[clusterIdx], nowNanos)
				}
				t.updateSolidBody(t.Tracks[trackID], clusters[clusterIdx])
			}
		}
		if t.Config.SolidBody.ExtentProfile && !t.Config.SolidBody.ExtentProfileAnchored {
			// The profile reads the updated bodies and writes only its own
			// grids (solid_body_extent_profile.go).
			t.updateExtentProfiles(clusters, associations, nowNanos, false)
		}
	}

	// Step 3d: Update each matched track's published box (default off). It
	// reads the tracked state after this frame's update and writes only the
	// box fields; with the model off it only drops a box left from when it
	// was on.
	for clusterIdx, trackID := range associations {
		if track := t.Tracks[trackID]; trackID != "" && track != nil && track.TrackState != TrackDeleted {
			t.updateBox(track, &clusters[clusterIdx], nowNanos)
			t.updateBumperMotion(track, &clusters[clusterIdx], nowNanos)
			stampTrailDisplay(track, nowNanos)
		}
	}
	if t.Config.SolidBody.Enabled && t.Config.SolidBody.ExtentProfileAnchored {
		// The anchored profile reads the box's heading posterior, which this
		// frame's step 3d has just made, and writes only its own grids
		// (solid_body_extent_profile_anchored.go).
		t.updateExtentProfiles(clusters, associations, nowNanos, true)
	}

	// Step 4: Handle unmatched tracks with occlusion-aware coasting.
	// Confirmed tracks are allowed more miss frames (MaxMissesConfirmed)
	// than tentative tracks (MaxMisses). During occlusion the Kalman
	// prediction step (already applied above) keeps the position estimate
	// coasting, and we inflate the covariance to widen the gating gate
	// so re-association is easier when the object reappears. The instant is
	// recorded as coasted, or classified when absence explanation is on;
	// under ClassCoastBounds the capture-time class bound replaces the miss
	// count as the expiry rule.
	//
	// The tracks are visited in creation order, not map order. The overlap
	// end can end a live track, which then no longer ends the next coasting
	// track on it, so the order the coasting tracks are judged in decides
	// which survive; Go randomises map order and track IDs are random per
	// run, so map order would let one replay differ from its repeat.
	order := t.sortedActiveTrackIDs()
	var live []drawnRect
	if t.Config.OverlapEndFrames > 0 {
		if t.Config.OverlapEndOnBody {
			live = t.liveConfirmedBodies(clusters, associations)
		} else {
			live = t.liveConfirmedRects(order, matchedTracks)
		}
	}
	for _, trackID := range order {
		track := t.Tracks[trackID]
		if !matchedTracks[trackID] && track.TrackState != TrackDeleted {
			t.observeBaselineAssociation(track, false)
			track.Misses++
			track.Hits = 0
			track.OcclusionCount++
			if track.Misses > track.MaxOcclusionFrames {
				track.MaxOcclusionFrames = track.Misses
			}
			t.updateBumperMotion(track, nil, nowNanos)
			support := t.supportForAbsence(track, clusters)
			if gap {
				support = SupportMissedUnknown
			}
			t.recordSupport(track, support)

			// Inflate covariance during occlusion so the gating
			// ellipse grows and re-association becomes easier.
			inflation := t.inflateCoastCovariance(track)
			if t.Config.SolidBody.Enabled && t.Config.SolidBody.SharedOrientation {
				// The solid body takes the box's coasted heading, so the box
				// coasts first. A coasting box reads nothing of the body.
				t.updateBox(track, nil, nowNanos)
				t.coastSolidBody(track, inflation)
			} else {
				if t.Config.SolidBody.Enabled {
					t.coastSolidBody(track, inflation)
				}
				t.updateBox(track, nil, nowNanos)
			}
			if t.Config.OverlapEndFrames > 0 {
				if on, hit := t.coastsOn(track, live); hit {
					track.overlapCoasts++
					if track.overlapCoasts >= t.Config.OverlapEndFrames {
						victim := t.overlapVictim(track, on)
						t.deleteExpired(victim, nowNanos, ExpiryOverlapped)
						deletedThisFrame++
						if victim == track {
							continue
						}
						live = withoutRect(live, on)
						track.overlapCoasts = 0
					}
				}
			}

			// Append predicted (coasted) position to history
			distFromOrigin := track.X*track.X + track.Y*track.Y
			if distFromOrigin > 0.01 { // > 0.1m squared
				track.History = append(track.History, TrackPoint{
					X:              track.X,
					Y:              track.Y,
					Timestamp:      nowNanos,
					FrameUnixNanos: nowNanos,
					Support:        support,
				})
				stampTrailDisplay(track, nowNanos)
				if len(track.History) > t.Config.MaxTrackHistoryLength {
					track.History = track.History[len(track.History)-t.Config.MaxTrackHistoryLength:]
				}
			}

			if t.Config.OcclusionContinuity.ClassCoastBounds {
				if reason, expired := t.classCoastExpired(track, support); expired {
					t.deleteExpired(track, nowNanos, reason)
					deletedThisFrame++
				}
				continue
			}

			// Determine miss limit based on track maturity.
			maxMisses := t.Config.MaxMisses
			if track.TrackState == TrackConfirmed && t.Config.MaxMissesConfirmed > 0 {
				maxMisses = t.Config.MaxMissesConfirmed
			}
			if track.Misses >= maxMisses {
				prevState := track.TrackState
				t.deleteExpired(track, nowNanos, ExpiryMisses)
				deletedThisFrame++
				diagf("Track deleted after misses: track_id=%s previous_state=%s misses=%d max_misses=%d",
					track.TrackID, prevState, track.Misses, maxMisses)
			}
		}
	}

	// Step 4b: Update empty box accumulators.
	// Count active tracks not matched to any cluster this frame.
	activeCount := int64(0)
	for trackID, track := range t.Tracks {
		if track.TrackState != TrackDeleted {
			activeCount++
			// Phase 0: association rate by speed band. Recorded for every
			// live track each frame, matched or not, so the denominator is
			// frames the track existed for rather than frames it was seen in.
			speed := float32(math.Hypot(float64(track.VX), float64(track.VY)))
			track.Association.Observe(speed, matchedTracks[trackID])
		}
	}
	matchedCount := int64(len(matchedTracks))
	t.TotalBoxFrames += activeCount
	t.EmptyBoxFrames += activeCount - matchedCount

	// Step 5: Initialise new tracks from unassociated clusters
	newTracks := 0
	var absorbers []drawnRect
	if t.Config.ArtefactAbsorb {
		absorbers = t.liveConfirmedRects(t.sortedActiveTrackIDs(), matchedTracks)
	}
	for clusterIdx, trackID := range associations {
		if trackID == "" && len(t.Tracks) < t.Config.MaxTracks {
			if t.Config.FragmentBirthGate && t.absorbsFragment(&clusters[clusterIdx]) {
				t.continuity.FragmentBirthsAbsorbed++
				continue
			}
			if t.Config.ArtefactAbsorb && t.absorbArtefact(&clusters[clusterIdx], absorbers) {
				continue
			}
			track := t.initTrack(clusters[clusterIdx], nowNanos)
			if t.Config.ArtefactBirthGate {
				track.artefact.found(&clusters[clusterIdx])
			}
			newTracks++
		}
	}

	// Step 6: Cleanup deleted tracks (keep for grace period, then remove)
	t.refreshSharedDetectionPriors(matchedTracks, sharedDetections, nowNanos)
	t.filterSteps.endFrame(t.Tracks, nowNanos, sharedDetections, reason)
	t.cleanupDeletedTracks(nowNanos)

	if traceLogger != nil {
		activeAfter := 0
		for _, track := range t.Tracks {
			if track.TrackState != TrackDeleted {
				activeAfter++
			}
		}
		tracef("Update complete: ts=%d active_tracks=%d matched_tracks=%d new_tracks=%d confirmed_tracks=%d deleted_tracks=%d",
			nowNanos, activeAfter, len(matchedTracks), newTracks, newlyConfirmed, deletedThisFrame)
	}
}

// initTrack creates a new track from an unassociated cluster.
// Track IDs are globally unique UUIDs to prevent collisions across tracker
// resets, server restarts, and long-running deployments.
func (t *Tracker) initTrack(cluster WorldCluster, nowNanos int64) *TrackedObject {
	trackID := fmt.Sprintf("trk_%s", uuid.NewString())
	t.NextTrackID++
	measurement := t.measurementForCluster(cluster, nowNanos)
	// The initial state is the measurement itself, so under
	// MeasurementTimePrediction it refers to the measurement's own time.
	stateNanos := nowNanos
	if t.Config.MeasurementTimePrediction && measurement.UnixNanos > 0 {
		stateNanos = measurement.UnixNanos
	}

	track := &TrackedObject{
		TrackID:          trackID,
		CreationSequence: t.NextTrackID,
		TrackMeasurement: TrackMeasurement{
			SensorID:             cluster.SensorID,
			TrackState:           TrackTentative,
			StartUnixNanos:       nowNanos,
			EndUnixNanos:         nowNanos,
			ObservationCount:     1,
			BoundingBoxLengthAvg: cluster.BoundingBoxLength,
			BoundingBoxWidthAvg:  cluster.BoundingBoxWidth,
			BoundingBoxHeightAvg: cluster.BoundingBoxHeight,
			HeightP95Max:         cluster.HeightP95,
			IntensityMeanAvg:     cluster.IntensityMean,
		},
		Hits:   1,
		Misses: 0,

		// Decision D2: use the measured OBB centre when it is valid. The
		// source is retained with the per-frame record so historical medoid
		// rows remain distinguishable from this corrected stopgap.
		X:                        measurement.X,
		Y:                        measurement.Y,
		LastMeasurementSource:    measurement.Source,
		LastMeasurementUnixNanos: measurement.UnixNanos,
		foundingMeasurement:      measurement,
		foundingExtent:           footprintOf(cluster),
		StateUnixNanos:           stateNanos,
		LastObservedUnixNanos:    stateNanos,
		// Initialise velocity to zero
		VX: 0,
		VY: 0,

		// Initialise covariance with high uncertainty
		P: [16]float32{
			10, 0, 0, 0, // High position uncertainty
			0, 10, 0, 0,
			0, 0, 1, 0, // Lower velocity uncertainty
			0, 0, 0, 1,
		},

		TrackLengthMeters: 0,
		TrackDurationSecs: 0,

		History: []TrackPoint{{
			X:              measurement.X,
			Y:              measurement.Y,
			Timestamp:      measurement.UnixNanos,
			FrameUnixNanos: nowNanos,
			Support:        SupportObserved,
		}},
		LastClusterID: cluster.ClusterID,

		speedHistory: make([]float32, 0, t.Config.MaxSpeedHistoryLength),
	}

	// Initialise OBB heading and per-frame dimensions from cluster if available
	if cluster.OBB != nil {
		track.OBBHeadingRad = cluster.OBB.HeadingRad
		track.OBBLength = cluster.OBB.Length
		track.OBBWidth = cluster.OBB.Width
		track.OBBHeight = cluster.OBB.Height
		track.LatestZ = cluster.OBB.CenterZ
	}

	if t.Config.VelocityPriorGated && t.Config.VelocityPriorShadowRefusal &&
		t.inConfirmedShadow(nil, measurement.X, measurement.Y) {
		// Born in a confirmed track's shadow (VelocityPriorShadowRefusal):
		// the shipped prior, so the birth starts as the shipped tracker
		// starts it. No gate shadow: it would equal P.
		t.continuity.ShadowPriorBirths++
	} else {
		if t.Config.VelocityPriorGated {
			// The shipped founding covariance, kept for the newborn's gate
			// before the honest prior widens the filter's own.
			track.gate = gateCovariance{active: true, p: track.P}
		}
		if t.Config.VelocityPriorInit {
			// The honest prior: the velocity is still zero, only its
			// variance says how little is known of it (VelocityPriorInit).
			track.P[2*4+2] = VelocityPriorInitVariance
			track.P[3*4+3] = VelocityPriorInitVariance
		}
	}

	t.Tracks[trackID] = track
	t.observeReacquisitionExtent(track, &cluster)
	if t.Config.OBBAxisCoherenceEnabled {
		t.updateAxisHeading(track, cluster)
	} else {
		track.HeadingEpisodes.Observe(track.HeadingSource, nowNanos)
	}
	if t.Config.SolidBody.Enabled {
		t.seedSolidBody(track, cluster)
	}
	t.updateBox(track, &cluster, nowNanos)
	stampTrailDisplay(track, nowNanos)
	t.TracksCreated++
	t.continuity.TracksBorn++
	t.recordSupport(track, SupportObserved)
	observeStationary(track, nowNanos, t.Config.Stationary)
	diagf("Track initialised: track_id=%s cluster_id=%d sensor=%s points=%d",
		trackID, cluster.ClusterID, cluster.SensorID, cluster.PointsCount)
	return track
}

// cleanupDeletedTracks removes tracks that have been deleted for a grace period.
func (t *Tracker) cleanupDeletedTracks(nowNanos int64) {
	gracePeriod := t.Config.DeletedTrackGracePeriod
	gracePeriodNanos := int64(gracePeriod)

	toRemove := make([]string, 0)
	for id, track := range t.Tracks {
		if track.TrackState == TrackDeleted {
			if nowNanos-track.EndUnixNanos > gracePeriodNanos {
				toRemove = append(toRemove, id)
			}
		}
	}

	for _, id := range toRemove {
		delete(t.Tracks, id)
	}
	if len(toRemove) > 0 {
		tracef("Removed deleted tracks: count=%d", len(toRemove))
	}
}

// AdvanceMisses increments the miss counter for every active track by one
// and deletes tracks that exceed their miss budget. This is called on
// throttled frames where the full Update() is skipped so that tracks are
// not artificially kept alive by the lack of cluster delivery (task 7.2).
//
// timestamp is the skipped frame's capture time. It refreshes coast age and
// applies the capture-time bounds, but it does not move LastUpdateNanos: no
// prediction happened here, so the next Update must still predict across the
// whole interval since the last one. No clusters were seen, so no absence is
// classified and no support instant recorded; a class bound is judged against
// the last instant's explanation, as before association in Update.
func (t *Tracker) AdvanceMisses(timestamp time.Time) {
	t.mu.Lock()
	defer t.mu.Unlock()
	nowNanos := timestamp.UnixNano()
	deletedTracks := 0
	t.timeStats.AdvancedFrames++
	classBounds := t.Config.OcclusionContinuity.ClassCoastBounds

	for _, track := range t.Tracks {
		if track.TrackState == TrackDeleted {
			continue
		}
		t.observeBaselineAssociation(track, false)
		t.updateBumperMotion(track, nil, nowNanos)
		track.Misses++
		track.Hits = 0
		if t.Config.SolidBody.Enabled && track.solidBody.seeded {
			// No prediction and no evidence here, as for the tracked state:
			// only the count of unmeasured frames moves.
			track.solidBody.support.CoastedFrames++
			track.solidBody.support.Instant = SupportCoasted
		}
		coastExpired := t.observeCoastAge(track, nowNanos)

		maxMisses := t.Config.MaxMisses
		if track.TrackState == TrackConfirmed && t.Config.MaxMissesConfirmed > 0 {
			maxMisses = t.Config.MaxMissesConfirmed
		}
		switch {
		case !classBounds && track.Misses >= maxMisses:
			prevState := track.TrackState
			t.deleteExpired(track, nowNanos, ExpiryMisses)
			deletedTracks++
			diagf("Track deleted during AdvanceMisses: track_id=%s previous_state=%s misses=%d max_misses=%d",
				track.TrackID, prevState, track.Misses, maxMisses)
		case coastExpired:
			t.deleteExpired(track, nowNanos, ExpiryCoastAge)
			deletedTracks++
		case classBounds:
			if reason, expired := t.classCoastExpired(track, track.LastSupport); expired {
				t.deleteExpired(track, nowNanos, reason)
				deletedTracks++
			}
		}
	}
	tracef("AdvanceMisses complete: ts=%d deleted_tracks=%d", nowNanos, deletedTracks)
}

// updateMatched applies an associated cluster to its track and does the
// observed bookkeeping: coast reset, support, hit and miss counts. It returns
// false, having done none of that, when the update deleted the track (the
// non-finite guard); a deleted track is never marked observed.
func (t *Tracker) updateMatched(track *TrackedObject, cluster WorldCluster, nowNanos int64) bool {
	if t.Config.MeasurementTimePrediction {
		t.predictToMeasurement(track, cluster, nowNanos)
	}
	t.update(track, cluster, nowNanos)
	if track.TrackState == TrackDeleted {
		return false
	}
	t.markObserved(track)
	t.recordSupport(track, SupportObserved)
	track.Hits++
	// Observed again: the gap the track was in, if any, closes here.
	track.ClosedOcclusionCount = track.OcclusionCount
	if track.Misses > track.MaxClosedOcclusionFrames {
		track.MaxClosedOcclusionFrames = track.Misses
	}
	track.Misses = 0
	track.overlapCoasts = 0
	observeStationary(track, nowNanos, t.Config.Stationary)
	return true
}

// predictToMeasurement moves an associated track's state from the frame time
// Step 1 predicted it to, forward to its measurement's acquisition time, so
// the update compares the measurement with the prediction for the instant it
// was taken (MeasurementTimePrediction, plan question Q3). A cluster without
// its own timestamp falls back to the frame time, which makes this a no-op.
func (t *Tracker) predictToMeasurement(track *TrackedObject, cluster WorldCluster, nowNanos int64) {
	measurement := t.measurementForCluster(cluster, nowNanos)
	dt := t.stateInterval(track, measurement.UnixNanos)
	if dt <= 0 {
		return
	}
	t.predictSpan(track, dt)
	track.StateUnixNanos = measurement.UnixNanos
}

// stampTrailDisplay snapshots the geometry actually published at this state
// instant. Only this frame's point is eligible: an origin-suppressed update
// must not rewrite an older sample or manufacture a historical box centre.
func stampTrailDisplay(track *TrackedObject, frameNanos int64) {
	if len(track.History) == 0 {
		return
	}
	point := &track.History[len(track.History)-1]
	if point.FrameUnixNanos != frameNanos || point.X != track.X || point.Y != track.Y {
		return
	}
	point.DisplayX, point.DisplayY, point.DisplayZ = track.X, track.Y, track.LatestZ
	point.DisplayAnchor = TrailAnchorFilterState
	if track.BoxLength > 0 {
		point.DisplayX, point.DisplayY = track.BoxX, track.BoxY
		point.DisplayAnchor = TrailAnchorPublishedBox
		if track.BoxHeight > 0 {
			point.DisplayZ = track.BoxZ
		}
	}
}
