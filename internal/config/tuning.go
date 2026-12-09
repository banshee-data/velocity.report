package config

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

// DefaultConfigPath is the path to the canonical tuning defaults file.
const DefaultConfigPath = "config/tuning.defaults.json"

// CurrentConfigVersion is the only config schema version accepted by the binary.
const CurrentConfigVersion = 2

// TuningConfig is the Phase 1 + 2 layer-scoped tuning schema.
type TuningConfig struct {
	Version  int            `json:"version"`
	L1       L1Config       `json:"l1"`
	L3       L3Config       `json:"l3"`
	L4       L4Config       `json:"l4"`
	L5       L5Config       `json:"l5"`
	Pipeline PipelineConfig `json:"pipeline"`
}

// L1Config holds sensor identity and data-source settings.
type L1Config struct {
	Sensor     string `json:"sensor"`
	DataSource string `json:"data_source"`
}

// PipelineConfig holds cross-cutting runtime settings already exposed pre-restructure.
type PipelineConfig struct {
	BufferTimeout   string  `json:"buffer_timeout"`
	MinFramePoints  int     `json:"min_frame_points"`
	FlushInterval   string  `json:"flush_interval"`
	BackgroundFlush bool    `json:"background_flush"`
	FrameBudgetMs   float64 `json:"frame_budget_ms"`
}

// L3Config selects the active L3 engine.
type L3Config struct {
	Engine           string              `json:"engine"`
	EmaBaselineV1    *L3EmaBaselineV1    `json:"ema_baseline_v1,omitempty"`
	EmaTrackAssistV2 *L3EmaTrackAssistV2 `json:"ema_track_assist_v2,omitempty"`
}

// L3Common contains fields shared by all L3 engines.
type L3Common struct {
	BackgroundUpdateFraction          float64 `json:"background_update_fraction"`
	ClosenessMultiplier               float64 `json:"closeness_multiplier"`
	SafetyMarginMetres                float64 `json:"safety_margin_metres"`
	NoiseRelative                     float64 `json:"noise_relative"`
	NeighbourConfirmationCount        int     `json:"neighbour_confirmation_count"`
	SeedFromFirst                     bool    `json:"seed_from_first"`
	WarmupDurationNanos               int64   `json:"warmup_duration_nanos"`
	WarmupMinFrames                   int     `json:"warmup_min_frames"`
	PostSettleUpdateFraction          float64 `json:"post_settle_update_fraction"`
	EnableDiagnostics                 bool    `json:"enable_diagnostics"`
	FreezeDuration                    string  `json:"freeze_duration"`
	FreezeThresholdMultiplier         float64 `json:"freeze_threshold_multiplier"`
	SettlingPeriod                    string  `json:"settling_period"`
	SnapshotInterval                  string  `json:"snapshot_interval"`
	ChangeThresholdSnapshot           int     `json:"change_threshold_snapshot"`
	ReacquisitionBoostMultiplier      float64 `json:"reacquisition_boost_multiplier"`
	MinConfidenceFloor                int     `json:"min_confidence_floor"`
	LockedBaselineThreshold           int     `json:"locked_baseline_threshold"`
	LockedBaselineMultiplier          float64 `json:"locked_baseline_multiplier"`
	SensorMovementForegroundThreshold float64 `json:"sensor_movement_foreground_threshold"`
	SensorMovementDriftRatioThreshold float64 `json:"sensor_movement_drift_ratio_threshold"`
	BackgroundDriftThresholdMetres    float64 `json:"background_drift_threshold_metres"`
	BackgroundDriftRatioThreshold     float64 `json:"background_drift_ratio_threshold"`
	SettlingMinCoverage               float64 `json:"settling_min_coverage"`
	SettlingMaxSpreadDelta            float64 `json:"settling_max_spread_delta"`
	SettlingMinRegionStability        float64 `json:"settling_min_region_stability"`
	SettlingMinConfidence             float64 `json:"settling_min_confidence"`
	// TrackGuard keeps the objects L5 tracks out of the background model and
	// publishes their edges with their class (l3grid.TrackGuardParams). It is
	// a pointer omitted when nil, so a config written before it existed
	// keeps its fingerprint and runs with the guard off; the shipped
	// defaults carry it on.
	TrackGuard *L3TrackGuard `json:"track_guard,omitempty"`
	// ForegroundRefine adds evidence a window depth cannot give to the
	// per-return decision (l3grid.ForegroundRefineParams). It is a pointer
	// omitted when nil, so a config without it keeps its fingerprint and runs
	// with refinement off, as the shipped defaults do.
	ForegroundRefine *L3ForegroundRefine `json:"foreground_refine,omitempty"`
}

// L3ForegroundRefine is foreground refinement's options, one tuning value per
// l3grid.ForegroundRefineParams field. Every key is required when the block is
// present.
type L3ForegroundRefine struct {
	// FarRelearnReturns is how many consecutive returns beyond a cell's
	// surface, agreeing on one range, relearn the cell.
	FarRelearnReturns int `json:"far_relearn_returns"`
	// FarAgreeMetres and FarAgreePerMetre set how close two of them must be.
	FarAgreeMetres   float64 `json:"far_agree_metres"`
	FarAgreePerMetre float64 `json:"far_agree_per_metre"`
	// FarRelearnSeen is the observation count a relearned cell restarts from.
	FarRelearnSeen int `json:"far_relearn_seen"`
	// WeakMarginMetres, WeakSpreads and WeakMarginPerMetre set how far in front
	// of its cell's surface a background return lies to be weak.
	WeakMarginMetres   float64 `json:"weak_margin_metres"`
	WeakSpreads        float64 `json:"weak_spreads"`
	WeakMarginPerMetre float64 `json:"weak_margin_per_metre"`
	// WeakSpreadCapMetres bounds what a weak return adds to its cell's spread.
	WeakSpreadCapMetres float64 `json:"weak_spread_cap_metres"`
	// GrowRings and GrowBins are the neighbourhood foreground grows through.
	GrowRings int `json:"grow_rings"`
	GrowBins  int `json:"grow_bins"`
	// GrowTauMetres and GrowTauPerMetre are the range similarity it requires.
	GrowTauMetres   float64 `json:"grow_tau_metres"`
	GrowTauPerMetre float64 `json:"grow_tau_per_metre"`
	// EnvelopeAttack and EnvelopeRelease are the shares of the distance the near
	// envelope moves towards a background return in front of it and behind it.
	EnvelopeAttack  float64 `json:"envelope_attack"`
	EnvelopeRelease float64 `json:"envelope_release"`
	// NovelMarginMetres and NovelMarginPerMetre set how far in front of the
	// envelope a weak return lies to be new to its cell.
	NovelMarginMetres   float64 `json:"novel_margin_metres"`
	NovelMarginPerMetre float64 `json:"novel_margin_per_metre"`
	// NovelMinSeen is the observations a cell needs before its envelope counts.
	NovelMinSeen int `json:"novel_min_seen"`
	// NovelMinReturns is how many novel returns bring a weak patch in.
	NovelMinReturns int `json:"novel_min_returns"`
	// SupportFilter runs the range-image support filter on the result, at its
	// shipped parameters (l3grid.DefaultSupportFilterParams).
	SupportFilter bool `json:"support_filter"`
}

// L3TrackGuard is the track guard's options, one tuning value per
// l3grid.TrackGuardParams field. Every key is required when the block is
// present.
type L3TrackGuard struct {
	// HoldTracks leaves a background cell unchanged by a return inside a
	// confirmed track's box: the cell neither learns the object nor loses
	// confidence to it.
	HoldTracks bool `json:"hold_tracks"`
	// HoldMarginMetres grows the held boxes in the plane and above.
	HoldMarginMetres float64 `json:"hold_margin_metres"`
	// HoldCooldown is how long a cell stays unchanged after it last held a
	// return, as a Go duration; "0s" holds only the returns in a box.
	HoldCooldown string `json:"hold_cooldown"`
	// HoldMinSpeedMps holds only the tracks moving at least this fast. A
	// track that stays still is held by nothing, so a static object tracked
	// as one (a hedge, a sign) is learned as background as it was without
	// the guard, and cannot keep itself foreground by its own hold.
	HoldMinSpeedMps float64 `json:"hold_min_speed_mps"`
	// EdgeFollowCluster publishes a tracked object's background returns as
	// foreground: those inside a held box, a confirmed track's box, or the
	// box of a cluster associated with one.
	EdgeFollowCluster bool `json:"edge_follow_cluster"`
	// EdgeMarginMetres grows the boxes of EdgeFollowCluster.
	EdgeMarginMetres float64 `json:"edge_margin_metres"`
}

// L3EmaBaselineV1 is the current production L3 engine.
type L3EmaBaselineV1 struct {
	L3Common
}

// L3EmaTrackAssistV2 is the track-assisted L3 variant.
type L3EmaTrackAssistV2 struct {
	L3Common
	PromotionNearGateLow  float64 `json:"promotion_near_gate_low"`
	PromotionNearGateHigh float64 `json:"promotion_near_gate_high"`
	PromotionThreshold    float64 `json:"promotion_threshold"`
}

// L4Config selects the active L4 engine.
type L4Config struct {
	Engine                string                   `json:"engine"`
	DbscanXyV1            *L4DbscanXyV1            `json:"dbscan_xy_v1,omitempty"`
	TwoStageMahalanobisV2 *L4TwoStageMahalanobisV2 `json:"two_stage_mahalanobis_v2,omitempty"`
	HdbscanAdaptiveV1     *L4HdbscanAdaptiveV1     `json:"hdbscan_adaptive_v1,omitempty"`
}

// L4Common contains fields shared by all L4 engines.
type L4Common struct {
	// SurfaceGround opts into P11 clipping relative to the settled background.
	// Absent, the height band and the legacy fingerprint are unchanged.
	SurfaceGround *L4SurfaceGround `json:"surface_ground,omitempty"`
	// FragmentJoin is an opt-in motion-supported joining candidate. Omitted
	// configurations retain their existing fingerprint and clustering.
	FragmentJoin               *L4FragmentJoin `json:"fragment_join,omitempty"`
	ForegroundDBSCANEps        float64         `json:"foreground_dbscan_eps"`
	ForegroundMinClusterPoints int             `json:"foreground_min_cluster_points"`
	ForegroundMaxInputPoints   int             `json:"foreground_max_input_points"`
	// ClusterPosition selects the position a cluster reports. It is a pointer
	// omitted when nil, so a config without it keeps its fingerprint and
	// reports the medoid.
	ClusterPosition       *L4ClusterPosition `json:"cluster_position,omitempty"`
	MaxSamplePoints       int                `json:"max_sample_points"` // 0 disables retained cluster evidence
	HeightBandFloor       float64            `json:"height_band_floor"`
	HeightBandCeiling     float64            `json:"height_band_ceiling"`
	RemoveGround          bool               `json:"remove_ground"`
	MaxClusterDiameter    float64            `json:"max_cluster_diameter"`
	MinClusterDiameter    float64            `json:"min_cluster_diameter"`
	MaxClusterAspectRatio float64            `json:"max_cluster_aspect_ratio"`
}

// L4SurfaceGround describes the surface-relative clip. CellMetres zero uses
// one global plane; positive sizes use regional planes.
type L4SurfaceGround struct {
	Enabled       bool    `json:"enabled"`
	FloorMetres   float64 `json:"floor_metres"`
	CeilingMetres float64 `json:"ceiling_metres"`
	CellMetres    float64 `json:"cell_metres"`
}

// L4FragmentJoin bounds the evidence a prior body may lend to joining two
// current clusters. It never supplies a missing return or an observation.
type L4FragmentJoin struct {
	Enabled                 bool    `json:"enabled"`
	MaxGapMetres            float64 `json:"max_gap_metres"`
	MarginMetres            float64 `json:"margin_metres"`
	MaxAgeSecs              float64 `json:"max_age_secs"`
	MinSpeedMps             float64 `json:"min_speed_mps"`
	MaxPositionStddevMetres float64 `json:"max_position_stddev_metres"`
}

// L4ClusterPosition is the position a cluster reports to the tracker.
type L4ClusterPosition struct {
	// Centre is "medoid" or "mean", the mean of the cluster's returns in the
	// plane.
	Centre string `json:"centre"`
}

// L4DbscanXyV1 is the current production L4 engine.
type L4DbscanXyV1 struct {
	L4Common
}

// L4TwoStageMahalanobisV2 is the future velocity-coherent L4 variant.
type L4TwoStageMahalanobisV2 struct {
	L4Common
	VelocityCoherenceGate float64 `json:"velocity_coherence_gate"`
	MinVelocityConfidence float64 `json:"min_velocity_confidence"`
}

// L4HdbscanAdaptiveV1 is the future adaptive HDBSCAN L4 variant.
type L4HdbscanAdaptiveV1 struct {
	L4Common
	MinClusterSize int `json:"min_cluster_size"`
	MinSamples     int `json:"min_samples"`
}

// L5Config selects the active L5 engine.
type L5Config struct {
	Engine           string              `json:"engine"`
	CvKfV1           *L5CvKfV1           `json:"cv_kf_v1,omitempty"`
	ImmCvCaV2        *L5ImmCvCaV2        `json:"imm_cv_ca_v2,omitempty"`
	ImmCvCaRtsEvalV2 *L5ImmCvCaRtsEvalV2 `json:"imm_cv_ca_rts_eval_v2,omitempty"`
}

// L5Common contains fields shared by all L5 engines.
type L5Common struct {
	// BumperMotion enables a separate published estimate from matched cluster returns.
	BumperMotion *L5BumperMotion `json:"bumper_motion,omitempty"`
	// Identity holds default-off overlap/reacquisition experiments. An absent
	// block preserves the production configuration and its fingerprint.
	Identity *L5Identity `json:"identity,omitempty"`
	// Association holds default-off S3 cost and containment-claim options.
	// Omitted, it preserves the shipped assignment and config fingerprint.
	Association                 *L5Association `json:"association,omitempty"`
	GatingDistanceSquared       float64        `json:"gating_distance_squared"`
	ProcessNoisePos             float64        `json:"process_noise_pos"`
	ProcessNoiseVel             float64        `json:"process_noise_vel"`
	MeasurementNoise            float64        `json:"measurement_noise"`
	OcclusionCovInflation       float64        `json:"occlusion_cov_inflation"`
	HitsToConfirm               int            `json:"hits_to_confirm"`
	MaxMisses                   int            `json:"max_misses"`
	MaxMissesConfirmed          int            `json:"max_misses_confirmed"`
	MaxTracks                   int            `json:"max_tracks"`
	MaxReasonableSpeedMps       float64        `json:"max_reasonable_speed_mps"`
	MaxPositionJumpMetres       float64        `json:"max_position_jump_metres"`
	MaxPredictDt                float64        `json:"max_predict_dt"`
	MaxCovarianceDiag           float64        `json:"max_covariance_diag"`
	MinPointsForPCA             int            `json:"min_points_for_pca"`
	OBBHeadingSmoothingAlpha    float64        `json:"obb_heading_smoothing_alpha"`
	OBBAspectRatioLockThreshold float64        `json:"obb_aspect_ratio_lock_threshold"`
	// OBBHeadingLockMaxRejections releases the heading lock after this many
	// consecutive Guard 3 rejections. Guard 3 compares each measurement against
	// the smoothed heading, so once that has drifted outside the rejection band
	// the lock is self-sustaining. Zero disables the release, restoring the
	// original ratchet.
	OBBHeadingLockMaxRejections int `json:"obb_heading_lock_max_rejections"`
	// OBBAxisCoherenceEnabled selects the experimental axial observation path.
	// False retains the production guards for controlled A/B comparisons.
	OBBAxisCoherenceEnabled bool `json:"obb_axis_coherence_enabled"`
	// MinAssociableExtentMetres is the smallest cluster extent that may be
	// associated with a metre-scale track. Zero disables the fragment guard.
	MinAssociableExtentMetres float64 `json:"min_associable_extent_metres"`
	// AssociationExtentCostWeight scales a bounded extent-compatibility term
	// in the association cost, and converts the fragment guard from a
	// forbidden pairing into a finite penalty. Zero keeps the hard guard, so
	// association changes can be measured separately from heading changes.
	AssociationExtentCostWeight float64 `json:"association_extent_cost_weight"`
	// DeletedTrackRenderFade is how long a deleted track is still published
	// to clients, fading out. It is deliberately separate from
	// DeletedTrackGracePeriod, which governs internal re-association and is
	// far too long to hold a frozen box on screen.
	DeletedTrackRenderFade           string  `json:"deleted_track_render_fade"`
	MaxTrackHistoryLength            int     `json:"max_track_history_length"`
	MaxSpeedHistoryLength            int     `json:"max_speed_history_length"`
	MergeSizeRatio                   float64 `json:"merge_size_ratio"`
	SplitSizeRatio                   float64 `json:"split_size_ratio"`
	DeletedTrackGracePeriod          string  `json:"deleted_track_grace_period"`
	MinObservationsForClassification int     `json:"min_observations_for_classification"`
	// SolidBody switches the solid-body estimator on and selects its
	// options (the near-edge tracked-state plan's configuration surface).
	// It is a pointer and omitted when nil so that every config written
	// before it existed, the shipped defaults among them, keeps its
	// fingerprint: the block is absent by default and the estimator off.
	// The replay experiments of the same names set the same fields.
	SolidBody *L5SolidBody `json:"solid_body,omitempty"`
	// BoxModel switches on the published box model (l5tracks.BoxModelConfig):
	// the box viewers draw, with a heading whose turn rate is bounded by
	// speed and extents and centre that hold the cluster's points. Like
	// SolidBody it is a pointer omitted when nil, so every config written
	// before it existed keeps its fingerprint and the legacy box.
	BoxModel *L5BoxModel `json:"box_model,omitempty"`
	// SharedDetectionShadow records possible shared detections during replay.
	SharedDetectionShadow *L5SharedDetectionShadow `json:"shared_detection_shadow,omitempty"`
}

// L5SharedDetectionShadow selects the diagnostic and its evidence thresholds.
// An absent block leaves the diagnostic off.
type L5SharedDetectionShadow struct {
	MaxPriorAgeSeconds    float64 `json:"max_prior_age_seconds"`
	FootprintMarginMetres float64 `json:"footprint_margin_metres"`
	MinSpanGrowthMetres   float64 `json:"min_span_growth_metres"`
	MinExclusiveReturns   int     `json:"min_exclusive_returns"`
	MinExclusiveFraction  float64 `json:"min_exclusive_fraction"`
}

// L5BumperMotion configures the startup-bound bumper estimate.
type L5BumperMotion struct {
	Enabled bool `json:"enabled"`
}

// L5Identity makes the identity experiments reproducible from a tuning file.
// These options do not qualify themselves for production by being configured.
type L5Identity struct {
	TentativePriority   bool `json:"tentative_priority"`
	OverlapEndFrames    int  `json:"overlap_end_frames"`
	OverlapEndOnBody    bool `json:"overlap_end_on_body"`
	OverlapEndKeepOlder bool `json:"overlap_end_keep_older"`
}

// L5CardinalityGuard opts into restoring claim refusals that reduce matching size.
type L5CardinalityGuard struct {
	Enabled bool `json:"enabled"`
}

// L5StudentT selects the existing four-degree-of-freedom association score.
type L5StudentT struct {
	Enabled bool `json:"enabled"`
}

// L5Association makes the S3 comparison reproducible from a tuning file.
// ContainmentClaim also requires the contained solid body's full membership.
type L5Association struct {
	CardinalityGuard *L5CardinalityGuard `json:"cardinality_guard,omitempty"`
	LikelihoodCost   bool                `json:"likelihood_cost"`
	StudentT         *L5StudentT         `json:"student_t,omitempty"`
	ContainmentClaim bool                `json:"containment_claim"`
}

// L5BoxModel is the published box model's options, one tuning value per
// l5tracks.BoxModelConfig field. Every key is required when the block is
// present.
type L5BoxModel struct {
	Enabled bool `json:"enabled"`
	// AxisSource is "rectangle_fit" or "min_area", which read the cluster
	// members and so keep them for the frame, or "pca", the cluster box's
	// axis.
	AxisSource string `json:"axis_source"`
	// CourseMinSpeedMps is the speed from which the direction of travel
	// observes the heading and labels its length and front.
	CourseMinSpeedMps float64 `json:"course_min_speed_mps"`
	// MaxCurvaturePerMetre and MinYawRateDegPerSec bound the drawn box's turn
	// rate once labelled, κ·v + ω₀; UnlabelledYawRateDegPerSec replaces ω₀
	// before the course has labelled it.
	MaxCurvaturePerMetre       float64 `json:"max_curvature_per_metre"`
	MinYawRateDegPerSec        float64 `json:"min_yaw_rate_deg_per_sec"`
	UnlabelledYawRateDegPerSec float64 `json:"unlabelled_yaw_rate_deg_per_sec"`
	// YawAccelSigma is the heading filter's white yaw acceleration, rad/s².
	YawAccelSigma float64 `json:"yaw_accel_sigma"`
	// AxisSigmaScale multiplies the axis observation's standard deviation.
	AxisSigmaScale float64 `json:"axis_sigma_scale"`
	// CentrePull is the share of the way to the sensor-anchored centre the
	// box moves each frame, inside the interval that holds the points.
	CentrePull float64 `json:"centre_pull"`
	// VehicleLengthFloorMetres draws a labelled box of a vehicle's believed
	// width at least this long, the unseen part away from the sensor; zero
	// draws only what was seen.
	VehicleLengthFloorMetres float64 `json:"vehicle_length_floor_metres"`
	// CourseLeadSec leads the course by its own rate times this many
	// seconds, against the Kalman velocity's lag in a turn; zero is off.
	CourseLeadSec float64 `json:"course_lead_sec"`
	// CourseRateTauSec weighs a turning course less: its variance gains
	// (tau·rate)²; zero is off.
	CourseRateTauSec float64 `json:"course_rate_tau_sec"`
	// DisplacementLabelMetres labels a box from the track's straight
	// displacement over up to two seconds once it is this long; zero is off.
	DisplacementLabelMetres float64 `json:"displacement_label_metres"`
	// ExtentWindowSpans is how many of the latest admitted spans the length
	// and width are the corroborated maximum of; zero keeps the whole life's.
	ExtentWindowSpans int `json:"extent_window_spans"`
	// TallLengthFloorMetres replaces the vehicle floor for a labelled body
	// whose corroborated vertical extent is TallHeightMetres or more; zero
	// TallHeightMetres is off.
	TallHeightMetres      float64 `json:"tall_height_metres"`
	TallLengthFloorMetres float64 `json:"tall_length_floor_metres"`
	// ExclusiveMarginMetres stops the box's unseen part this far short of
	// another cluster's return in its path; zero is off.
	ExclusiveMarginMetres float64 `json:"exclusive_margin_metres"`
}

// NeedsMembers reports whether the box model reads the cluster members.
func (b *L5BoxModel) NeedsMembers() bool {
	return b != nil && b.Enabled && (b.AxisSource == "rectangle_fit" || b.AxisSource == "min_area")
}

// L5SolidBody is the solid-body estimator's options, one tuning value per
// l5tracks.SolidBodyOptions field and per near-edge tracker switch. Every
// key is required when the block is present; the shipped experiment
// parameter sets under config/experiments/ carry them all.
type L5SolidBody struct {
	// Enabled runs the solid-body estimator beside the tracked filter
	// (replay experiment solid_body). The others qualify it and are
	// refused without it.
	Enabled bool `json:"enabled"`
	// FullMembers hands the tracker every cluster member each frame
	// (solid_body_full_members). Enabled requires it: the live pipeline
	// retains no point sample, so without the members the body finds no
	// faces at all.
	FullMembers bool `json:"full_members"`
	// NearEdgeTracking runs the body's state machine on the tracked filter
	// with the A2 association (near_edge_track); it changes the tracks.
	NearEdgeTracking bool `json:"near_edge_tracking"`
	// NearEdgeMedoidGate is A2's ablation A1 (near_edge_track_a1) and needs
	// NearEdgeTracking.
	NearEdgeMedoidGate       bool    `json:"near_edge_medoid_gate"`
	FaceHysteresis           bool    `json:"face_hysteresis"`
	FaceEntryConsider        bool    `json:"face_entry_consider"`
	CourseAlignedFaces       bool    `json:"course_aligned_faces"`
	ReferenceTranslation     bool    `json:"reference_translation"`
	RankOneMedoidScale       float64 `json:"rank_one_medoid_scale"`
	CourseHeading            bool    `json:"course_heading"`
	ExtentPriorFloor         bool    `json:"extent_prior_floor"`
	FacePlaneSpans           bool    `json:"face_plane_spans"`
	ExtentGrowthAdmission    bool    `json:"extent_growth_admission"`
	VehicleExtentFloor       bool    `json:"vehicle_extent_floor"`
	EndFaceCentring          bool    `json:"end_face_centring"`
	EndFaceCentringOpenPrior bool    `json:"end_face_centring_open_prior"`
	Containment              bool    `json:"containment"`
	RectangleFit             bool    `json:"rectangle_fit"`
	RectangleHeading         bool    `json:"rectangle_heading"`
	RectangleCourseFusion    bool    `json:"rectangle_course_fusion"`
	// RectangleSigmaScale multiplies the rectangle fit's standard deviation
	// where the axis filter weighs it; zero means one.
	RectangleSigmaScale float64 `json:"rectangle_sigma_scale"`
}

// Qualified reports whether any option other than Enabled and FullMembers
// is set: the ones that have no meaning without the estimator.
func (s *L5SolidBody) Qualified() bool {
	if s == nil {
		return false
	}
	return s.NearEdgeTracking || s.NearEdgeMedoidGate || s.FaceHysteresis || s.FaceEntryConsider ||
		s.CourseAlignedFaces || s.ReferenceTranslation || s.RankOneMedoidScale != 0 || s.CourseHeading ||
		s.ExtentPriorFloor || s.FacePlaneSpans || s.ExtentGrowthAdmission || s.VehicleExtentFloor ||
		s.EndFaceCentring || s.EndFaceCentringOpenPrior || s.Containment || s.RectangleFit ||
		s.RectangleHeading || s.RectangleCourseFusion || s.RectangleSigmaScale != 0
}

// L5CvKfV1 is the current production L5 engine.
type L5CvKfV1 struct {
	L5Common
}

// L5ImmCvCaV2 is the future IMM CV/CA tracking variant.
type L5ImmCvCaV2 struct {
	L5Common
	TransitionCVToCA         float64 `json:"transition_cv_to_ca"`
	TransitionCAToCV         float64 `json:"transition_ca_to_cv"`
	CAProcessNoiseAcc        float64 `json:"ca_process_noise_acc"`
	LowSpeedHeadingFreezeMps float64 `json:"low_speed_heading_freeze_mps"`
}

// L5ImmCvCaRtsEvalV2 is the future IMM + RTS evaluation variant.
type L5ImmCvCaRtsEvalV2 struct {
	L5ImmCvCaV2
	RTSSmoothingWindow int `json:"rts_smoothing_window"`
}

// EngineSpec describes one selectable engine variant.
type EngineSpec struct {
	Layer     string
	NewConfig func() interface{}
}

var engineRegistry = map[string]EngineSpec{
	// L3
	"ema_baseline_v1":     {Layer: "l3", NewConfig: func() interface{} { return &L3EmaBaselineV1{} }},
	"ema_track_assist_v2": {Layer: "l3", NewConfig: func() interface{} { return &L3EmaTrackAssistV2{} }},
	// L4
	"dbscan_xy_v1":             {Layer: "l4", NewConfig: func() interface{} { return &L4DbscanXyV1{} }},
	"two_stage_mahalanobis_v2": {Layer: "l4", NewConfig: func() interface{} { return &L4TwoStageMahalanobisV2{} }},
	"hdbscan_adaptive_v1":      {Layer: "l4", NewConfig: func() interface{} { return &L4HdbscanAdaptiveV1{} }},
	// L5
	"cv_kf_v1":              {Layer: "l5", NewConfig: func() interface{} { return &L5CvKfV1{} }},
	"imm_cv_ca_v2":          {Layer: "l5", NewConfig: func() interface{} { return &L5ImmCvCaV2{} }},
	"imm_cv_ca_rts_eval_v2": {Layer: "l5", NewConfig: func() interface{} { return &L5ImmCvCaRtsEvalV2{} }},
}

// LoadTuningConfig loads a versioned tuning config from a JSON file.
func LoadTuningConfig(path string) (*TuningConfig, error) {
	cleanPath := filepath.Clean(path)
	if ext := filepath.Ext(cleanPath); ext != ".json" {
		return nil, fmt.Errorf("config file must have .json extension, got %q", ext)
	}

	fileInfo, err := os.Stat(cleanPath)
	if err != nil {
		return nil, fmt.Errorf("failed to stat config file: %w", err)
	}
	const maxFileSize = 1 * 1024 * 1024
	if fileInfo.Size() > maxFileSize {
		return nil, fmt.Errorf("config file too large: %d bytes (max %d)", fileInfo.Size(), maxFileSize)
	}

	data, err := os.ReadFile(cleanPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read config file: %w", err)
	}

	return ParseTuningConfig(data)
}

// ParseTuningConfig decodes and validates a tuning config from raw JSON bytes
// (e.g. the binary-embedded defaults).
func ParseTuningConfig(data []byte) (*TuningConfig, error) {
	var cfg TuningConfig
	if err := strictDecodeObject(data, &cfg, "config"); err != nil {
		return nil, fmt.Errorf("failed to parse config JSON: %w", err)
	}
	if err := cfg.Validate(); err != nil {
		return nil, fmt.Errorf("invalid configuration: %w", err)
	}

	return &cfg, nil
}

// LoadTuningConfigOrEmbedded loads the tuning config from path when that file
// exists, otherwise falls back to the supplied embedded defaults. This lets the
// shipped image carry no on-disk tuning.defaults.json while still honouring an
// explicit operator override placed at path.
func LoadTuningConfigOrEmbedded(path string, embedded []byte) (*TuningConfig, error) {
	if _, err := os.Stat(path); err == nil {
		return LoadTuningConfig(path)
	} else if !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("failed to stat config file %s: %w", path, err)
	}

	if len(embedded) == 0 {
		return nil, fmt.Errorf("config file %s not found and no embedded defaults available", path)
	}
	return ParseTuningConfig(embedded)
}

// MustLoadDefaultConfig loads the canonical defaults file or panics.
// embeddedDefaults is set once, by SetEmbeddedDefaults, so MustLoadDefaultConfig
// works from a compiled binary's working directory as well as from a Go
// test's. It stays nil until something sets it: the relative-path candidates
// below are what every existing test still resolves through, and are tried
// first so nothing behavioural changes for them.
var embeddedDefaults []byte

// SetEmbeddedDefaults gives MustLoadDefaultConfig a fallback for when no
// candidate relative path resolves: the case for any compiled binary run
// from outside the repository tree, which every candidate below assumes.
// The single shared binary entrypoint calls this once, with the config
// bytes embedded at compile time, so every subcommand gets it regardless of
// which one is invoked or from where.
func SetEmbeddedDefaults(b []byte) {
	embeddedDefaults = b
}

func MustLoadDefaultConfig() *TuningConfig {
	candidates := []string{
		DefaultConfigPath,
		"../../" + DefaultConfigPath,
		"../../../" + DefaultConfigPath,
		"../../../../" + DefaultConfigPath,
		"../../../../../" + DefaultConfigPath,
	}
	for _, path := range candidates {
		if cfg, err := LoadTuningConfig(path); err == nil {
			return cfg
		}
	}
	if len(embeddedDefaults) > 0 {
		cfg, err := ParseTuningConfig(embeddedDefaults)
		if err == nil {
			return cfg
		}
		panic("cannot find " + DefaultConfigPath + " by any relative path, and the embedded default set by " +
			"config.SetEmbeddedDefaults failed to parse: " + err.Error())
	}
	panic("cannot find " + DefaultConfigPath + " by any relative path, and no embedded default is set - " +
		"a binary running outside the repository tree must call config.SetEmbeddedDefaults at startup")
}
