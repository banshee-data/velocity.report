package l5tracks

import (
	"fmt"
	"math"
	"time"

	"github.com/banshee-data/velocity.report/internal/config"
)

// TrackState represents the lifecycle state of a track.
type TrackState string

const (
	TrackTentative TrackState = "tentative" // New track, needs confirmation
	TrackConfirmed TrackState = "confirmed" // Stable track with sufficient history
	TrackDeleted   TrackState = "deleted"   // Track marked for removal
)

// VelocityPriorInitVariance is VelocityPriorInit's birth velocity variance
// per axis, (7.5 m/s)² in m²/s².
const VelocityPriorInitVariance float32 = 7.5 * 7.5

// HeadingSource indicates which mechanism determined the current track heading.
// This is exposed via the visualiser so that renderers can colour-code boxes
// to help diagnose angular drift (e.g. velocity-blue, PCA-yellow).
type HeadingSource int

const (
	HeadingSourcePCA          HeadingSource = 0 // Raw PCA heading (no disambiguation)
	HeadingSourceVelocity     HeadingSource = 1 // Disambiguated using Kalman velocity
	HeadingSourceDisplacement HeadingSource = 2 // Disambiguated using position displacement
	HeadingSourceLocked       HeadingSource = 3 // Heading locked (aspect ratio guard or jump rejection)
	// HeadingSourceReleased marks the frame on which the rejection counter
	// forced a locked heading to release and snap to the measurement. It is a
	// distinct source rather than a counter so that the event survives into
	// the recorded stream: a VRLOG carries heading source per frame, and
	// without this a forced release is indistinguishable from an ordinary
	// unlocked frame on replay.
	HeadingSourceReleased HeadingSource = 4
	HeadingSourceAxis     HeadingSource = 5 // Supported axis interpretation, not directed body yaw
	// HeadingSourceAmbiguous means the aligned and swapped interpretations
	// scored too closely to separate. This is the genuine quarter-turn
	// ambiguity, and forcing a winner here is not an improvement.
	HeadingSourceAmbiguous    HeadingSource = 6
	HeadingSourceInsufficient HeadingSource = 7 // Missing or invalid geometry, or too few points
	// The two abstentions below were previously reported as ambiguous too.
	// They are separated because they call for different fixes: a near-square
	// observation carries no axis to recover, whereas an observation that
	// matches neither interpretation indicts the support reference.
	HeadingSourceAxisSquare HeadingSource = 8 // No distinguishable long axis
	HeadingSourceAxisNoFit  HeadingSource = 9 // Neither interpretation fits the support reference
	// HeadingSourceAxisReleased marks the frame on which a sustained run of
	// abstentions re-seeded the support reference and snapped the heading to
	// the observation. As with HeadingSourceReleased it is a source rather
	// than a counter so the event survives into a recording.
	HeadingSourceAxisReleased HeadingSource = 10
	// HeadingSourceAxisLowSupport marks a view showing too little of the
	// believed long axis to orient the box. Extent alone cannot refuse it — a
	// short span is consistent with any longer object — so this is the floor
	// that does.
	HeadingSourceAxisLowSupport HeadingSource = 11

	// HeadingSourceCount is the number of heading sources, for sizing
	// per-source counters. Keep it one past the last source above.
	HeadingSourceCount = 12
)

// IsLocked reports a decision that held the previous heading instead of
// accepting a measured one. The complement is the acceptance rate, which is
// the figure to compare across heading paths: the guard path and the axis
// path label their accepted frames differently, so held share alone is not
// like for like between them.
func (h HeadingSource) IsLocked() bool {
	switch h {
	case HeadingSourceLocked, HeadingSourceAmbiguous, HeadingSourceInsufficient,
		HeadingSourceAxisSquare, HeadingSourceAxisNoFit, HeadingSourceAxisLowSupport:
		return true
	}
	return false
}

// String names a heading source for diagnostics and JSON keys.
func (h HeadingSource) String() string {
	switch h {
	case HeadingSourcePCA:
		return "pca"
	case HeadingSourceVelocity:
		return "velocity"
	case HeadingSourceDisplacement:
		return "displacement"
	case HeadingSourceLocked:
		return "locked"
	case HeadingSourceReleased:
		return "released"
	case HeadingSourceAxis:
		return "axis"
	case HeadingSourceAmbiguous:
		return "ambiguous"
	case HeadingSourceInsufficient:
		return "insufficient"
	case HeadingSourceAxisSquare:
		return "axis_square"
	case HeadingSourceAxisNoFit:
		return "axis_no_fit"
	case HeadingSourceAxisReleased:
		return "axis_released"
	case HeadingSourceAxisLowSupport:
		return "axis_low_support"
	default:
		return "unknown"
	}
}

// TrackerConfig holds configuration parameters for the tracker.
type TrackerConfig struct {
	// BumperMotion enables the independent published bumper estimate.
	BumperMotion          bool
	MaxTracks             int     // Maximum number of concurrent tracks
	MaxMisses             int     // Consecutive misses before tentative track deletion
	MaxMissesConfirmed    int     // Consecutive misses before confirmed track deletion (coasting)
	HitsToConfirm         int     // Consecutive hits needed for confirmation
	GatingDistanceSquared float32 // Squared gating distance for association (metres²)
	ProcessNoisePos       float32 // Process noise for position (σ²)
	ProcessNoiseVel       float32 // Process noise for velocity (σ²)
	MeasurementNoise      float32 // Measurement noise (σ²)

	// CoupledProcessNoise switches the prediction step from the shipped
	// diagonal Q to the continuous white-noise-acceleration form, which adds
	// the position-velocity cross terms the diagonal form omits (gap K1).
	//
	// JosephCovarianceUpdate switches the posterior covariance from
	// P' = (I-KH)P to the Joseph stabilised form, which stays symmetric under
	// float error rather than only starting that way (gap K2).
	//
	// Both are Go-level options with the shipped behaviour as the default, and
	// deliberately not tuning keys: TuningConfig.Fingerprint hashes the whole
	// resolved config, so adding keys would make the committed perf baselines
	// refuse to compare before anyone had measured whether the change helps.
	CoupledProcessNoise    bool
	JosephCovarianceUpdate bool

	// Initialisation and covariance hygiene (data/maths/tracking-maths.md
	// §2.3; the face-state maths review §4.2 and §4.6). Each is a Go-level
	// option with the shipped arithmetic as the default, for the fingerprint
	// reason above, and each is reachable from a replay by name.
	//
	// TwoPointVelocityInit replaces a track's second update with
	// initialisation from its two measurements: position the second, velocity
	// their difference over the capture interval between them, and the
	// covariance that pair implies. The shipped track starts at zero velocity
	// with unit variance, so a vehicle at 6.5 m/s is 6.5 sigma from its prior
	// and its velocity takes about a second to converge. It declines a pair
	// whose second measurement lies in another confirmed track's shadow, as a
	// reflection does, and widens the velocity covariance by how far the
	// reference point can slide with the visible extent (two_point_init.go).
	// The shadow is read from NoiseSensorX and NoiseSensorY. See
	// initialiseTwoPoint for when it applies and when it falls back.
	//
	// ConsistentCovarianceCap caps a covariance diagonal by scaling its row
	// and column, P ← D P D, rather than clamping the diagonal alone, which
	// can leave a correlation above one and P indefinite. See
	// capCovarianceConsistent.
	//
	// ConsistentSpeedClamp applies the speed limit as a Gaussian truncation
	// of the speed along the current velocity direction, carried through the
	// state's regression on it, rather than rescaling the velocity and
	// leaving P. See constrainSpeedConsistent.
	TwoPointVelocityInit    bool
	ConsistentCovarianceCap bool
	ConsistentSpeedClamp    bool

	// VelocityPriorInit gives a new track an honest velocity prior: the
	// velocity stays zero, but its variance per axis is
	// VelocityPriorInitVariance, (7.5 m/s)², instead of the shipped
	// 1 m²/s², with the position-velocity covariance zero as shipped. 7.5 m/s
	// is half a 15 m/s urban vehicle speed, the maths review's (v_max/2)²
	// (§4.2). Under the shipped prior a vehicle at 6.5 m/s is 6.5 sigma from
	// it and its velocity takes about a second to converge (l5est0007 found
	// the along-track over-dispersion in each track's first second); under
	// this one the first updates carry most of the velocity. It changes the
	// founding covariance only, so it composes with the covariance cap and
	// with TwoPointVelocityInit as the shipped prior does (experiment
	// l5est0009).
	VelocityPriorInit bool

	// VelocityPriorGated keeps VelocityPriorInit's wide velocity variance
	// for the Kalman update but gates and costs a tentative track's
	// associations with the covariance it would hold under the shipped
	// 1 m²/s² prior: the same founding position covariance, propagated by
	// the same transition, process noise, cap, coast inflation and update
	// gains. A newborn therefore reaches no further than under the shipped
	// prior, while its velocity converges as under the honest one. The
	// shadow covariance is dropped once the track confirms. It needs
	// VelocityPriorInit (experiment l5est0010).
	VelocityPriorGated bool

	// VelocityPriorShadowRefusal, with VelocityPriorGated, refuses the wide
	// birth prior to a track born in a confirmed track's shadow (the test
	// TwoPointVelocityInit's guard reads, inConfirmedShadow: on a bearing
	// inside the confirmed box's corner bearings and farther than its nearest
	// corner). Such a birth takes the shipped velocity variance and no gate
	// shadow, so a reflection or a fragment behind a nearer body starts as
	// the shipped tracker starts it; every other birth is as under
	// VelocityPriorGated. ContinuityStats.ShadowPriorBirths counts the births
	// it touched (experiment l5est0011).
	VelocityPriorShadowRefusal bool

	// LikelihoodAssociationCost changes the assignment cost from the bare
	// squared Mahalanobis distance d² to the Gaussian negative log-likelihood
	// d² + ln|S| (gap analysis S3). With d² alone, a track whose innovation
	// covariance S is large pays less for the same miss, so a track coasting
	// through a missed frame outbids a freshly updated one for the same
	// cluster, and OcclusionCovInflation widens that discount on purpose. The
	// log-determinant charges a vague track for its vagueness. The gate is
	// unchanged: it stays on d². Default false, and not a tuning key, for the
	// same fingerprint reason as the two options above.
	LikelihoodAssociationCost bool

	// RobustLikelihoodAssociationCost ranks admitted pairings by the
	// Student-t negative log-likelihood of the innovation, with ν degrees of
	// freedom (RobustLikelihoodNu), from the likelihood package the
	// multiple-model filter weighs its modes with, so association and mode
	// probabilities use one likelihood (maths review 20261108 §4.5 item 2).
	// Like LikelihoodAssociationCost it charges ln det S, so a coasting
	// track's inflated covariance no longer discounts its bid (gap analysis
	// S3); unlike it, the miss is charged ((ν+2)/2) ln(1 + d²/ν), a
	// polynomial tail, so one heavy-tailed innovation (K9) does not dominate
	// the assignment the way d² lets it. The cost is computed from the same S
	// the gate's d² was, whichever gate that is: the medoid's P + R, the
	// adaptive R, or A2's face residual under NearEdgeTracking. The gate is
	// unchanged: it stays d² against GatingDistanceSquared. See
	// robustLikelihoodCost. It replaces LikelihoodAssociationCost's term when
	// both are set; the replay refuses the pair. Default false, and not a
	// tuning key, for the fingerprint reason above.
	RobustLikelihoodAssociationCost bool
	// RobustLikelihoodNu is the Student-t degrees of freedom of
	// RobustLikelihoodAssociationCost. Zero, or any value that is not finite
	// and positive, means likelihood.DefaultStudentTNu (4), the IMM's.
	RobustLikelihoodNu float64
	// SharedDetectionShadow is read only by the replay filter-step observer.
	SharedDetectionShadow config.L5SharedDetectionShadow

	// CascadedAssociation matches confirmed tracks to clusters first and
	// offers only the clusters they leave to tentative tracks (gap analysis
	// S2, after DeepSORT's final stage; it does not address S3, whose two
	// bidders are both confirmed). With one joint assignment a
	// tentative track a frame old can outbid a confirmed track coasting
	// through one miss for the same cluster, because the assignment sees two
	// costs and no history. Default false: the campaign's ground-truth and
	// label-free harnesses measure it against the shipped behaviour first.
	CascadedAssociation bool
	// AdaptiveMeasurementNoise replaces the isotropic MeasurementNoise with
	// the Phase 3 anisotropic model in adaptive_noise.go: R is diagonal along
	// and across the sensor's line of sight to the measurement, conditioned on
	// range, cluster support, the visible-face aspect under the track's
	// heading and the measurement source, then rotated into the site frame.
	// It applies alike to the gate, the likelihood cost and the update.
	// Default false, and not a tuning key, for the fingerprint reason above;
	// G-UNC-1 decides whether it ships.
	AdaptiveMeasurementNoise bool
	// MeasurementNoiseCalibration supplies the fitted per-stratum
	// coefficients the adaptive model adds to its physics terms. Nil uses the
	// shipped MeasurementNoise as every stratum's coefficient. It has no
	// effect unless AdaptiveMeasurementNoise is set. The table is shared, not
	// copied, when the config is copied, so it must not be mutated after
	// assignment.
	MeasurementNoiseCalibration *NoiseCalibration
	// NoiseSensorX and NoiseSensorY are the sensor origin in the tracker's
	// frame, which fixes each measurement's line of sight: the adaptive
	// noise model's, and TwoPointVelocityInit's shadow test's. The pipeline
	// clusters without a pose, so the tracker frame is the sensor frame and
	// zero is correct today; a site transform must set them.
	NoiseSensorX, NoiseSensorY float32

	// TentativePriority is the gated form of S2's remedy. Confirmed tracks
	// are matched first, but only to clusters inside their χ²₂ 99% ellipse
	// (d² ≤ 9.21), the region in which a cluster is statistically theirs;
	// every track still unmatched, confirmed or tentative, then competes
	// jointly for what is left under the shipped gate. CascadedAssociation
	// gives confirmed tracks first choice anywhere inside the shipped gate,
	// which K10 shows admits almost everything within reach, so a confirmed
	// track whose own object dropped out takes a newborn's cluster instead of
	// coasting. This option cannot do that beyond the 99% ellipse. It
	// supersedes CascadedAssociation when both are set. Default false. See
	// identity.go.
	TentativePriority bool

	// OverlapEndFrames ends a coasting track whose drawn box shares more
	// than half the smaller box's area with a confirmed track matched this
	// frame, once it has done so on this many frames of its current coast:
	// two bodies cannot occupy the same ground, so a prediction lying on a
	// live track is that track's duplicate, not an occluded road user. Zero
	// is off. See overlap_end.go.
	OverlapEndFrames int
	// OverlapEndOnBody changes the overlap end's test: the coasting track's
	// predicted position must lie within a live confirmed track's observed
	// returns (its cluster's extent along the live track's drawn heading,
	// grown by a quarter metre), not its drawn box on the live one's. A
	// drawn box carries a floor and held extents that can reach into the
	// next car in a queue; a prediction inside another track's returns is
	// on that body. OverlapEndKeepOlder ends the younger of the two, so the
	// identity with the longer history survives: when that is the live
	// track, its observation this frame goes with it and the older takes
	// the cluster back next frame.
	OverlapEndOnBody    bool
	OverlapEndKeepOlder bool
	// BirthGateOnBody refuses confirmation to a tentative track inside
	// another confirmed track's observed returns: on each frame its updated
	// position lies within a live confirmed body (OverlapEndOnBody's test,
	// the same quarter-metre margin), its hit does not count toward
	// HitsToConfirm, and after MaxMisses such frames it is ended. It acts
	// before a duplicate is published, where the overlap end acts after, so
	// it leaves no brief confirmed track behind (experiment l5id0014). It
	// reads the on-body test and is refused without OverlapEndOnBody.
	BirthGateOnBody bool
	// FragmentBirthGate stops a fragment of a confirmed body seeding a
	// track. An unassociated cluster seeds no track when, for some
	// confirmed track, it is a fragment the fragment guard refuses
	// (isFragmentFor) and it lies within that track's drawn box grown by a
	// quarter metre plus one standard deviation of the track's position,
	// at most fragmentBirthMaxSigmaMetres. The cluster is absorbed: no
	// track is born and no track is updated with it. It is built for the
	// robust likelihood cost, which removes the duplicate tracks that used
	// to take these fragments, so they are left to seed brief tracks
	// (experiment l5id0021); the replay names it robust_birth_gate and
	// refuses it without that cost. It has no effect with the fragment
	// guard off (MinAssociableExtentMetres zero). Default false; see
	// fragment_birth_gate.go.
	FragmentBirthGate bool
	// ArtefactBirthGate holds a tentative track back from confirmation
	// while it looks like a small artefact: every cluster it has taken
	// under 1.5 m long and wide, its latest centroid under 0.5 m from its
	// first, its clusters averaging under 24 returns, and under 1 s of
	// capture time since its first observation (experiment l6cls0005). It
	// stays tentative, so the shipped tentative miss rule ends it if it
	// flickers, and it confirms on the first frame any of the four stops
	// holding: a stopped car is exempt by its size, a person standing still
	// by persisting. The gate itself deletes nothing. Default false, and not
	// a tuning key, for the fingerprint reason above. See artefact_birth.go.
	ArtefactBirthGate bool
	// ArtefactAbsorb seeds no track from an unassociated cluster under
	// 1.5 m long and wide with under 24 returns whose centroid lies within
	// 1.25 m of the drawn box of a confirmed track matched this frame: the
	// cluster is treated as part of that body and seeds no track, but it is
	// not associated with the track and the track's state is not updated
	// from it (experiment l6cls0005). Default false. See artefact_birth.go.
	ArtefactAbsorb bool

	// ClassIdentity refuses to pair a track L6 has labelled a pedestrian,
	// cyclist or motorcyclist with a cluster outside that label's geometric
	// envelope: larger than anything L6 would accept as the label (gap
	// analysis K4). Such a cluster is a merge with, or a view of, a larger
	// body, and identity must not cross to it. A vehicle label carries no
	// refusal, because a partial view of a vehicle can be any size below it;
	// the soft extent-compatibility cost (AssociationExtentCostWeight) is
	// what charges that direction. Default false. See identity.go.
	ClassIdentity bool
	// ContainmentClaim refuses a confirmed track a cluster its contained box
	// cannot hold when another track bidding for the same cluster can: a
	// cluster the body's box cannot hold is a cluster the body should not
	// claim (W5, experiment l5id0011). The box is the solid body's reported
	// one at the predicted pose, floored under SolidBody.Containment, and
	// "hold" is G5's level, 98 % of the cluster's points. It forbids pairings
	// and makes none cheaper, so it cannot deepen S3's discount. It needs the
	// solid body with Containment and does nothing without it. Default false.
	// See containment_claim.go.
	ContainmentClaim bool
	// ContainmentClaimCardinalityGuard restores all proposed refusals when
	// they lower maximum matching size. Default false; experiment l5id0018.
	ContainmentClaimCardinalityGuard bool
	// MeasurementSourceMode selects the position model. Empty means the
	// production medoid; obb_centre_v1 opts into D2's candidate.
	MeasurementSourceMode   MeasurementSource
	OcclusionCovInflation   float32       // Extra covariance inflation per occluded frame
	DeletedTrackGracePeriod time.Duration // How long to keep deleted tracks before cleanup

	// Capture-time options. Every one is default-off and, like the options
	// above, deliberately not a tuning key: the shipped estimator's temporal
	// behaviour is pinned by replay before any of it is tuned. See
	// time_domain.go for the boundary they sit inside.
	//
	// MaxCoastSecsTentative and MaxCoastSecsConfirmed bound how long, in
	// capture time, a track may go without an accepted observation. Zero
	// disables the bound, leaving the frame-count rule (MaxMisses,
	// MaxMissesConfirmed) as the only expiry. The two rules measure different
	// things: misses count frames that reached the tracker, so a frame that
	// was throttled, lost in transport or dropped at a capture join extends a
	// coasting track's life for free; the capture-time bound does not care
	// how many frames arrived. The bound is checked before association, so an
	// observation arriving after it has lapsed seeds a new track rather than
	// reviving a hypothesis nothing supported in the interval.
	MaxCoastSecsTentative float32
	MaxCoastSecsConfirmed float32

	// CaptureGapPrediction predicts across the whole capture-time gap
	// between frames, in steps of at most MaxPredictDt, instead of clamping
	// the step to MaxPredictDt. The clamp was written for throttle-sized gaps;
	// across a longer transport gap it predicts a moving object a fraction of
	// the distance it travelled, so reacquisition compares the returning
	// cluster against a stale position. Sub-stepping keeps the covariance cap
	// applying per step exactly as it does frame to frame. Default false.
	CaptureGapPrediction bool

	// MeasurementTimePrediction predicts each associated track to its
	// measurement's own acquisition time (WorldCluster.TSUnixNanos) before the
	// update, instead of treating every cluster as observed at the frame's
	// start. A rotation takes about 100 ms, so an object near the end of the
	// sweep is measured up to one frame period after the time the filter
	// assumes, and near the azimuth wrap that offset changes abruptly between
	// consecutive frames. This is state-estimation plan question Q3. Gating
	// and assignment still use the frame-time prediction; only the update is
	// moved. Default false.
	MeasurementTimePrediction bool

	// OcclusionContinuity holds the Sprint 0.5.2.2 continuity options:
	// absence explanation, capture-time coast uncertainty, per-class
	// capture-time coast bounds and the reacquisition guard. The zero value
	// switches every one off; DefaultOcclusionContinuity switches them all
	// on with starting values. See continuity.go.
	OcclusionContinuity OcclusionContinuityConfig

	// SolidBody populates a solid-body estimate per track from the near-edge
	// measurement model, as a shadow of the tracked filter that never feeds
	// back into association or the tracked state. Default off; see
	// solid_body_nearedge.go.
	SolidBody SolidBodyOptions

	// NearEdgeTracking runs the solid body's near-edge state machine on the
	// tracked filter instead of on a shadow of it: fixes, re-references and
	// lapses move the tracked state, association gates a body-centre track
	// on the pair's face residual (A2), and the solid body reads the tracked
	// state. It needs SolidBody, which carries the origin, the remedies and
	// the beliefs; without it nothing changes. Like SolidBody it is a Go-level
	// option and not a tuning key. Default off; see near_edge_tracking.go.
	NearEdgeTracking bool
	// NearEdgeMedoidGate is S2.3's ablation arm, A1: under NearEdgeTracking a
	// body-centre track is gated on the cluster medoid against its predicted
	// centre with the tracked R, as a medoid-referenced track is, rather than
	// on A2's face residual. The medoid sits half a body toward the sensor
	// from that centre, so the gate is biased by that much across; it is the
	// do-nothing option A2 is measured against. The update is unchanged.
	// Without NearEdgeTracking it does nothing. Default off.
	NearEdgeMedoidGate bool
	// NearEdgeCommonGate makes the plausibility check of a body-centre
	// track's A2 pairing compare like with like (invariant 4 of the near-edge
	// plan): the displacement it bounds is the least the body must have moved
	// for the cluster to be its observation, the medoid's distance outside
	// the predicted body's rectangle (the believed half-extents along the
	// body axes, zero inside), and not the distance from the predicted body
	// centre to the medoid, which sits anywhere from the centre to the near
	// surface. A face's implied centre is left to A2's d²: it carries the
	// half-extent's error one-for-one, and that error is geometry, not motion.
	// Without it a long body's medoid, more than MaxReasonableSpeedMps × dt
	// (3 m at 10 Hz and 30 m/s) from its own centre, is refused as a jump, and
	// the cluster seeds a second track on the same body (l5id0022). The gate's
	// d², the cost, a medoid-referenced track and A1 are unchanged. Without
	// NearEdgeTracking, or with NearEdgeMedoidGate, it does nothing. Go-level
	// only; default off; see near_edge_tracking.go.
	NearEdgeCommonGate bool

	// Stationary is the stationary clock's drift rule (StationaryFor). The
	// zero value is the shipped rule: within StationaryDriftMetres of the
	// run's first estimate. Only the pipeline's dwell policy reads the clock,
	// and it sets this from its own setting before the first frame, so it is
	// a Go-level option and not a tuning key. See stationary.go.
	Stationary StationaryRule

	// Kinematics/physics limits
	MaxReasonableSpeedMps float32 // Maximum reasonable speed (m/s; ~108 km/h at 30.0)
	MaxPositionJumpMetres float32 // Maximum position jump between observations (metres)
	MaxPredictDt          float32 // Maximum dt (seconds) per predict step
	MaxCovarianceDiag     float32 // Maximum covariance diagonal element

	// OBB heading params
	MinPointsForPCA             int     // Minimum cluster points for PCA heading
	OBBHeadingSmoothingAlpha    float32 // EMA smoothing factor for OBB heading [0,1]
	OBBAspectRatioLockThreshold float32 // Aspect ratio similarity below which heading is locked
	OBBHeadingLockMaxRejections int     // Consecutive Guard 3 rejections before the lock releases (0 = never)
	OBBAxisCoherenceEnabled     bool    // Experimental axis selection and coherent observed envelope
	// BoxModel computes the published box (box_model.go): zero is off, and
	// viewers draw the OBB fields at the tracked position as before.
	BoxModel BoxModelConfig
	// OBBHeadingFlipRule applies AB3DMOT's orientation correction before
	// Guard 3: a PCA heading more than 90 degrees from the track's smoothed
	// heading is flipped by 180 degrees, on the grounds that a body cannot
	// reverse its orientation within one frame (gap analysis P3). It is
	// stated without reference to velocity, so it also disambiguates a
	// stationary object, where the velocity and displacement resolvers have
	// nothing to work with. Default false; measured before it ships.
	OBBHeadingFlipRule bool

	// MinAssociableExtentMetres is the smallest cluster extent that may be
	// associated with a metre-scale track. 0 disables the fragment guard.
	MinAssociableExtentMetres float32

	// AssociationExtentCostWeight scales the bounded extent-compatibility term
	// in the association cost. 0 keeps the hard fragment guard instead.
	AssociationExtentCostWeight float32

	// DeletedTrackRenderFade is how long a deleted track is still published to
	// clients, fading out. Separate from DeletedTrackGracePeriod, which governs
	// internal re-association.
	DeletedTrackRenderFade time.Duration

	// History limits
	MaxTrackHistoryLength int // Maximum position trail length
	MaxSpeedHistoryLength int // Maximum speed history samples

	// Merge/split detection
	MergeSizeRatio float32 // Cluster area ratio above which → merge candidate
	SplitSizeRatio float32 // Cluster area ratio below which → split candidate

	// Classification
	MinObservationsForClassification int // Minimum observations before classification
}

// DefaultTrackerConfig returns tracker configuration loaded from the
// canonical tuning defaults file (config/tuning.defaults.json).
// Panics if the file cannot be found — intended for tests and binaries
// that have already validated config availability.
func DefaultTrackerConfig() TrackerConfig {
	cfg := config.MustLoadDefaultConfig()
	return TrackerConfigFromTuning(cfg.L5.CvKfV1)
}

// OriginTrackingTransformIdentity names the solid body's sensor origin when
// the tracker runs in the sensor frame: the pipeline tracks there
// (l4perception.TransformToWorld with no pose), so the transform is the
// identity and the origin is exactly (0, 0), derived rather than assumed. A
// caller that tracks in a posed site frame declares its own origin instead.
const OriginTrackingTransformIdentity = "tracking_transform:identity"

// SolidBodyOptionsFromTuning is the tuning config's solid-body block as the
// tracker's options, with the sensor-frame origin: nil, or disabled, is the
// zero options, the estimator off.
func SolidBodyOptionsFromTuning(sb *config.L5SolidBody) SolidBodyOptions {
	if sb == nil || !sb.Enabled {
		return SolidBodyOptions{}
	}
	return SolidBodyOptions{
		Enabled: true, SensorX: 0, SensorY: 0, OriginSource: OriginTrackingTransformIdentity,
		FaceHysteresis: sb.FaceHysteresis, FaceEntryConsider: sb.FaceEntryConsider,
		CourseAlignedFaces: sb.CourseAlignedFaces, ReferenceTranslation: sb.ReferenceTranslation,
		RankOneMedoidScale: float32(sb.RankOneMedoidScale), CourseHeading: sb.CourseHeading,
		ExtentPriorFloor: sb.ExtentPriorFloor, FacePlaneSpans: sb.FacePlaneSpans,
		ExtentGrowthAdmission: sb.ExtentGrowthAdmission, VehicleExtentFloor: sb.VehicleExtentFloor,
		EndFaceCentring: sb.EndFaceCentring, EndFaceCentringOpenPrior: sb.EndFaceCentringOpenPrior,
		Containment: sb.Containment, RectangleFit: sb.RectangleFit, RectangleHeading: sb.RectangleHeading,
		RectangleCourseFusion: sb.RectangleCourseFusion, RectangleSigmaScale: float32(sb.RectangleSigmaScale),
	}
}

// BoxModelConfigFromTuning is the tuning config's box model block as the
// tracker's configuration, with the sensor at the tracking frame's origin:
// nil, or disabled, is the model off. Every other field is the block's.
func BoxModelConfigFromTuning(b *config.L5BoxModel) BoxModelConfig {
	if b == nil || !b.Enabled {
		return BoxModelConfig{}
	}
	cfg := DefaultBoxModelConfig()
	cfg.Enabled = true
	cfg.AxisSource = BoxAxisSource(b.AxisSource)
	cfg.CourseMinSpeedMps = b.CourseMinSpeedMps
	cfg.MaxCurvature = b.MaxCurvaturePerMetre
	cfg.MinYawRate = b.MinYawRateDegPerSec * math.Pi / 180
	cfg.UnlabelledYawRate = b.UnlabelledYawRateDegPerSec * math.Pi / 180
	cfg.YawAccelSigma = b.YawAccelSigma
	cfg.AxisSigmaScale = b.AxisSigmaScale
	cfg.CentrePull = b.CentrePull
	cfg.VehicleLengthFloor = b.VehicleLengthFloorMetres
	cfg.CourseLeadSec = b.CourseLeadSec
	cfg.CourseRateTauSec = b.CourseRateTauSec
	cfg.DisplacementLabelMetres = b.DisplacementLabelMetres
	cfg.ExtentWindowSpans = b.ExtentWindowSpans
	cfg.TallHeightMetres = b.TallHeightMetres
	cfg.TallLengthFloorMetres = b.TallLengthFloorMetres
	cfg.ExclusiveMarginMetres = b.ExclusiveMarginMetres
	return cfg
}

// BoxModelTuningFromTracker is the tracker's box model as the tuning file's
// block, the inverse of BoxModelConfigFromTuning for the runtime read-back;
// nil when the model is off.
func BoxModelTuningFromTracker(cfg TrackerConfig) *config.L5BoxModel {
	b := cfg.BoxModel
	if !b.Enabled {
		return nil
	}
	return &config.L5BoxModel{
		Enabled: true, AxisSource: string(b.AxisSource), CourseMinSpeedMps: b.CourseMinSpeedMps,
		MaxCurvaturePerMetre:       b.MaxCurvature,
		MinYawRateDegPerSec:        roundDegrees(b.MinYawRate),
		UnlabelledYawRateDegPerSec: roundDegrees(b.UnlabelledYawRate),
		YawAccelSigma:              b.YawAccelSigma, AxisSigmaScale: b.AxisSigmaScale, CentrePull: b.CentrePull,
		VehicleLengthFloorMetres: b.VehicleLengthFloor,
		CourseLeadSec:            b.CourseLeadSec, CourseRateTauSec: b.CourseRateTauSec,
		DisplacementLabelMetres: b.DisplacementLabelMetres,
		ExtentWindowSpans:       b.ExtentWindowSpans,
		TallHeightMetres:        b.TallHeightMetres, TallLengthFloorMetres: b.TallLengthFloorMetres,
		ExclusiveMarginMetres: b.ExclusiveMarginMetres,
	}
}

// roundDegrees converts radians back to the degrees a block was written in,
// to the precision a tuning file carries.
func roundDegrees(rad float64) float64 { return math.Round(rad*180/math.Pi*1e6) / 1e6 }

// SolidBodyTuningFromTracker is the tracker's solid-body configuration as
// the tuning file's block, the inverse of SolidBodyOptionsFromTuning for the
// runtime config read-back; nil when the estimator is off. fullMembers is the
// pipeline's members switch, which the tracker does not hold.
func SolidBodyTuningFromTracker(cfg TrackerConfig, fullMembers bool) *config.L5SolidBody {
	o := cfg.SolidBody
	if !o.Enabled {
		return nil
	}
	return &config.L5SolidBody{
		Enabled: true, FullMembers: fullMembers,
		NearEdgeTracking: cfg.NearEdgeTracking, NearEdgeMedoidGate: cfg.NearEdgeMedoidGate,
		FaceHysteresis: o.FaceHysteresis, FaceEntryConsider: o.FaceEntryConsider,
		CourseAlignedFaces: o.CourseAlignedFaces, ReferenceTranslation: o.ReferenceTranslation,
		RankOneMedoidScale: float64(o.RankOneMedoidScale), CourseHeading: o.CourseHeading,
		ExtentPriorFloor: o.ExtentPriorFloor, FacePlaneSpans: o.FacePlaneSpans,
		ExtentGrowthAdmission: o.ExtentGrowthAdmission, VehicleExtentFloor: o.VehicleExtentFloor,
		EndFaceCentring: o.EndFaceCentring, EndFaceCentringOpenPrior: o.EndFaceCentringOpenPrior,
		Containment: o.Containment, RectangleFit: o.RectangleFit, RectangleHeading: o.RectangleHeading,
		RectangleCourseFusion: o.RectangleCourseFusion, RectangleSigmaScale: float64(o.RectangleSigmaScale),
	}
}

// TrackerConfigFromTuning builds a TrackerConfig from the active L5 engine
// block. Callers are expected to pass the validated selected engine struct for
// the current pipeline on this branch. The solid-body block, when present,
// sets the estimator's options and the near-edge switches; absent, the
// tracker is exactly the one the block's absence has always meant.
func TrackerConfigFromTuning(l5cfg *config.L5CvKfV1) TrackerConfig {
	if l5cfg == nil {
		return TrackerConfig{}
	}
	nearEdge, medoidGate := false, false
	var identity config.L5Identity
	if l5cfg.Identity != nil {
		identity = *l5cfg.Identity
	}
	var association config.L5Association
	if l5cfg.Association != nil {
		association = *l5cfg.Association
	}
	var sharedDetectionShadow config.L5SharedDetectionShadow
	if l5cfg.SharedDetectionShadow != nil {
		sharedDetectionShadow = *l5cfg.SharedDetectionShadow
	}
	if sb := l5cfg.SolidBody; sb != nil && sb.Enabled {
		nearEdge, medoidGate = sb.NearEdgeTracking, sb.NearEdgeMedoidGate
	}
	return TrackerConfig{
		SharedDetectionShadow:            sharedDetectionShadow,
		LikelihoodAssociationCost:        association.LikelihoodCost,
		RobustLikelihoodAssociationCost:  association.StudentT != nil && association.StudentT.Enabled,
		ContainmentClaim:                 association.ContainmentClaim,
		ContainmentClaimCardinalityGuard: association.CardinalityGuard != nil && association.CardinalityGuard.Enabled,
		TentativePriority:                identity.TentativePriority,
		OverlapEndFrames:                 identity.OverlapEndFrames,
		OverlapEndOnBody:                 identity.OverlapEndOnBody,
		OverlapEndKeepOlder:              identity.OverlapEndKeepOlder,
		BumperMotion:                     l5cfg.BumperMotion != nil && l5cfg.BumperMotion.Enabled,
		SolidBody:                        SolidBodyOptionsFromTuning(l5cfg.SolidBody),
		BoxModel:                         BoxModelConfigFromTuning(l5cfg.BoxModel),
		NearEdgeTracking:                 nearEdge,
		NearEdgeMedoidGate:               medoidGate,
		MaxTracks:                        l5cfg.MaxTracks,
		MaxMisses:                        l5cfg.MaxMisses,
		MaxMissesConfirmed:               l5cfg.MaxMissesConfirmed,
		HitsToConfirm:                    l5cfg.HitsToConfirm,
		GatingDistanceSquared:            float32(l5cfg.GatingDistanceSquared),
		ProcessNoisePos:                  float32(l5cfg.ProcessNoisePos),
		ProcessNoiseVel:                  float32(l5cfg.ProcessNoiseVel),
		MeasurementNoise:                 float32(l5cfg.MeasurementNoise),
		OcclusionCovInflation:            float32(l5cfg.OcclusionCovInflation),
		DeletedTrackGracePeriod:          mustParseDuration(l5cfg.DeletedTrackGracePeriod),
		MaxReasonableSpeedMps:            float32(l5cfg.MaxReasonableSpeedMps),
		MaxPositionJumpMetres:            float32(l5cfg.MaxPositionJumpMetres),
		MaxPredictDt:                     float32(l5cfg.MaxPredictDt),
		MaxCovarianceDiag:                float32(l5cfg.MaxCovarianceDiag),
		MinPointsForPCA:                  l5cfg.MinPointsForPCA,
		OBBHeadingSmoothingAlpha:         float32(l5cfg.OBBHeadingSmoothingAlpha),
		OBBAspectRatioLockThreshold:      float32(l5cfg.OBBAspectRatioLockThreshold),
		OBBHeadingLockMaxRejections:      l5cfg.OBBHeadingLockMaxRejections,
		OBBAxisCoherenceEnabled:          l5cfg.OBBAxisCoherenceEnabled,
		MinAssociableExtentMetres:        float32(l5cfg.MinAssociableExtentMetres),
		AssociationExtentCostWeight:      float32(l5cfg.AssociationExtentCostWeight),
		DeletedTrackRenderFade:           mustParseDuration(l5cfg.DeletedTrackRenderFade),
		MaxTrackHistoryLength:            l5cfg.MaxTrackHistoryLength,
		MaxSpeedHistoryLength:            l5cfg.MaxSpeedHistoryLength,
		MergeSizeRatio:                   float32(l5cfg.MergeSizeRatio),
		SplitSizeRatio:                   float32(l5cfg.SplitSizeRatio),
		MinObservationsForClassification: l5cfg.MinObservationsForClassification,
	}
}

func mustParseDuration(raw string) time.Duration {
	d, err := time.ParseDuration(raw)
	if err != nil {
		panic(fmt.Sprintf("mustParseDuration: invalid duration %q: %v", raw, err))
	}
	return d
}
