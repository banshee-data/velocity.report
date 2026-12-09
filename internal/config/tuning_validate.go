package config

import (
	"fmt"
	"math"
	"strings"
	"time"
)

// Validate checks the loaded config for structural and value correctness.
func (c *TuningConfig) Validate() error {
	if c.Version != CurrentConfigVersion {
		return fmt.Errorf("version must equal %d, got %d", CurrentConfigVersion, c.Version)
	}
	if err := c.L1.Validate(); err != nil {
		return fmt.Errorf("l1: %w", err)
	}
	if err := c.L3.Validate(); err != nil {
		return fmt.Errorf("l3: %w", err)
	}
	if err := c.L4.Validate(); err != nil {
		return fmt.Errorf("l4: %w", err)
	}
	if err := c.L5.Validate(); err != nil {
		return fmt.Errorf("l5: %w", err)
	}
	if err := c.Pipeline.Validate(); err != nil {
		return fmt.Errorf("pipeline: %w", err)
	}
	if err := c.validateLayerDepth(); err != nil {
		return err
	}
	return nil
}

// validateLayerDepth enforces that disabled layers form a suffix: once a layer
// is switched off, every layer above it must be too.
//
// This is what keeps the depth a closed set without enumerating the legal
// combinations anywhere. Tracking cannot consume clusters that were never
// produced, so `l4.engine: "none"` with a live L5 is not a configuration with
// surprising behaviour — it is one with no coherent meaning, and it is
// rejected at load rather than discovered at runtime.
func (c *TuningConfig) validateLayerDepth() error {
	if c.L4.Engine == EngineNone && c.L5.Engine != EngineNone {
		return fmt.Errorf(
			"l5.engine is %q but l4.engine is %q: a layer cannot run when the layer below it is disabled",
			c.L5.Engine, EngineNone)
	}
	return nil
}

// ValidateComplete is kept as a compatibility entry point for callers and tooling.
func (c *TuningConfig) ValidateComplete() error {
	return c.Validate()
}

// Validate validates L1 values.
func (c *L1Config) Validate() error {
	if strings.TrimSpace(c.Sensor) == "" {
		return fmt.Errorf("sensor must be non-empty")
	}
	switch c.DataSource {
	case "live", "pcap", "pcap_analysis":
	default:
		return fmt.Errorf("data_source must be one of live, pcap, pcap_analysis, got %q", c.DataSource)
	}
	return nil
}

// Validate validates pipeline values.
func (c *PipelineConfig) Validate() error {
	if c.FrameBudgetMs < 0 {
		return fmt.Errorf("frame_budget_ms must be non-negative, got %v", c.FrameBudgetMs)
	}
	if _, err := time.ParseDuration(c.BufferTimeout); err != nil {
		return fmt.Errorf("invalid buffer_timeout %q: %w", c.BufferTimeout, err)
	}
	if c.MinFramePoints < 0 {
		return fmt.Errorf("min_frame_points must be non-negative, got %d", c.MinFramePoints)
	}
	if _, err := time.ParseDuration(c.FlushInterval); err != nil {
		return fmt.Errorf("invalid flush_interval %q: %w", c.FlushInterval, err)
	}
	return nil
}

// Validate validates the selected L3 engine and its block.
func (c *L3Config) Validate() error {
	switch c.Engine {
	case "ema_baseline_v1":
		if c.EmaBaselineV1 == nil {
			return fmt.Errorf("selected engine block %q missing", c.Engine)
		}
		return c.EmaBaselineV1.Validate()
	case "ema_track_assist_v2":
		if c.EmaTrackAssistV2 == nil {
			return fmt.Errorf("selected engine block %q missing", c.Engine)
		}
		return c.EmaTrackAssistV2.Validate()
	default:
		return fmt.Errorf("unknown engine %q", c.Engine)
	}
}

// Validate validates the selected L4 engine and its block.
func (c *L4Config) Validate() error {
	if c.Engine == EngineNone {
		return nil
	}
	switch c.Engine {
	case "dbscan_xy_v1":
		if c.DbscanXyV1 == nil {
			return fmt.Errorf("selected engine block %q missing", c.Engine)
		}
		return c.DbscanXyV1.Validate()
	case "two_stage_mahalanobis_v2":
		if c.TwoStageMahalanobisV2 == nil {
			return fmt.Errorf("selected engine block %q missing", c.Engine)
		}
		return c.TwoStageMahalanobisV2.Validate()
	case "hdbscan_adaptive_v1":
		if c.HdbscanAdaptiveV1 == nil {
			return fmt.Errorf("selected engine block %q missing", c.Engine)
		}
		return c.HdbscanAdaptiveV1.Validate()
	default:
		return fmt.Errorf("unknown engine %q", c.Engine)
	}
}

// Validate validates the selected L5 engine and its block.
func (c *L5Config) Validate() error {
	if c.Engine == EngineNone {
		return nil
	}
	switch c.Engine {
	case "cv_kf_v1":
		if c.CvKfV1 == nil {
			return fmt.Errorf("selected engine block %q missing", c.Engine)
		}
		return c.CvKfV1.Validate()
	case "imm_cv_ca_v2":
		if c.ImmCvCaV2 == nil {
			return fmt.Errorf("selected engine block %q missing", c.Engine)
		}
		return c.ImmCvCaV2.Validate()
	case "imm_cv_ca_rts_eval_v2":
		if c.ImmCvCaRtsEvalV2 == nil {
			return fmt.Errorf("selected engine block %q missing", c.Engine)
		}
		return c.ImmCvCaRtsEvalV2.Validate()
	default:
		return fmt.Errorf("unknown engine %q", c.Engine)
	}
}

// Validate validates common L3 fields.
func (c *L3Common) Validate() error {
	if c.BackgroundUpdateFraction <= 0 || c.BackgroundUpdateFraction > 1 {
		return fmt.Errorf("background_update_fraction must be in (0, 1], got %f", c.BackgroundUpdateFraction)
	}
	if c.ClosenessMultiplier <= 0 {
		return fmt.Errorf("closeness_multiplier must be positive, got %f", c.ClosenessMultiplier)
	}
	if c.SafetyMarginMetres < 0 {
		return fmt.Errorf("safety_margin_metres must be non-negative, got %f", c.SafetyMarginMetres)
	}
	if c.NoiseRelative < 0 || c.NoiseRelative > 1 {
		return fmt.Errorf("noise_relative must be between 0 and 1, got %f", c.NoiseRelative)
	}
	if c.NeighbourConfirmationCount < 0 || c.NeighbourConfirmationCount > 8 {
		return fmt.Errorf("neighbour_confirmation_count must be in [0, 8], got %d", c.NeighbourConfirmationCount)
	}
	if c.WarmupDurationNanos < 0 {
		return fmt.Errorf("warmup_duration_nanos must be non-negative, got %d", c.WarmupDurationNanos)
	}
	if c.WarmupMinFrames < 0 {
		return fmt.Errorf("warmup_min_frames must be non-negative, got %d", c.WarmupMinFrames)
	}
	if c.PostSettleUpdateFraction < 0 || c.PostSettleUpdateFraction > 1 {
		return fmt.Errorf("post_settle_update_fraction must be in [0, 1], got %f", c.PostSettleUpdateFraction)
	}
	if _, err := time.ParseDuration(c.FreezeDuration); err != nil {
		return fmt.Errorf("invalid freeze_duration %q: %w", c.FreezeDuration, err)
	}
	if c.FreezeThresholdMultiplier <= 0 {
		return fmt.Errorf("freeze_threshold_multiplier must be positive, got %f", c.FreezeThresholdMultiplier)
	}
	if _, err := time.ParseDuration(c.SettlingPeriod); err != nil {
		return fmt.Errorf("invalid settling_period %q: %w", c.SettlingPeriod, err)
	}
	if _, err := time.ParseDuration(c.SnapshotInterval); err != nil {
		return fmt.Errorf("invalid snapshot_interval %q: %w", c.SnapshotInterval, err)
	}
	if c.ChangeThresholdSnapshot < 0 {
		return fmt.Errorf("change_threshold_snapshot must be non-negative, got %d", c.ChangeThresholdSnapshot)
	}
	if c.ReacquisitionBoostMultiplier < 0 {
		return fmt.Errorf("reacquisition_boost_multiplier must be non-negative, got %f", c.ReacquisitionBoostMultiplier)
	}
	if c.MinConfidenceFloor < 0 {
		return fmt.Errorf("min_confidence_floor must be non-negative, got %d", c.MinConfidenceFloor)
	}
	if c.LockedBaselineThreshold < 0 {
		return fmt.Errorf("locked_baseline_threshold must be non-negative, got %d", c.LockedBaselineThreshold)
	}
	if c.LockedBaselineMultiplier < 0 {
		return fmt.Errorf("locked_baseline_multiplier must be non-negative, got %f", c.LockedBaselineMultiplier)
	}
	if c.SensorMovementForegroundThreshold < 0 || c.SensorMovementForegroundThreshold > 1 {
		return fmt.Errorf("sensor_movement_foreground_threshold must be in [0, 1], got %f", c.SensorMovementForegroundThreshold)
	}
	if c.SensorMovementDriftRatioThreshold <= 0 || c.SensorMovementDriftRatioThreshold > 1 {
		return fmt.Errorf("sensor_movement_drift_ratio_threshold must be in (0, 1], got %f", c.SensorMovementDriftRatioThreshold)
	}
	if c.BackgroundDriftThresholdMetres < 0 {
		return fmt.Errorf("background_drift_threshold_metres must be non-negative, got %f", c.BackgroundDriftThresholdMetres)
	}
	if c.BackgroundDriftRatioThreshold < 0 || c.BackgroundDriftRatioThreshold > 1 {
		return fmt.Errorf("background_drift_ratio_threshold must be in [0, 1], got %f", c.BackgroundDriftRatioThreshold)
	}
	if c.SettlingMinCoverage < 0 || c.SettlingMinCoverage > 1 {
		return fmt.Errorf("settling_min_coverage must be in [0, 1], got %f", c.SettlingMinCoverage)
	}
	if c.SettlingMaxSpreadDelta < 0 {
		return fmt.Errorf("settling_max_spread_delta must be non-negative, got %f", c.SettlingMaxSpreadDelta)
	}
	if c.SettlingMinRegionStability < 0 || c.SettlingMinRegionStability > 1 {
		return fmt.Errorf("settling_min_region_stability must be in [0, 1], got %f", c.SettlingMinRegionStability)
	}
	if c.SettlingMinConfidence < 0 {
		return fmt.Errorf("settling_min_confidence must be non-negative, got %f", c.SettlingMinConfidence)
	}
	if err := c.TrackGuard.Validate(); err != nil {
		return fmt.Errorf("track_guard: %w", err)
	}
	if err := c.ForegroundRefine.Validate(); err != nil {
		return fmt.Errorf("foreground_refine: %w", err)
	}
	return nil
}

// Validate checks the foreground refinement block: counts of at least one (a
// zero neighbourhood is allowed), and shares and distances finite and in range.
// A nil block is refinement off and valid.
func (r *L3ForegroundRefine) Validate() error {
	if r == nil {
		return nil
	}
	for _, f := range []struct {
		name  string
		value int
		low   int
	}{
		{"far_relearn_returns", r.FarRelearnReturns, 1},
		{"far_relearn_seen", r.FarRelearnSeen, 1},
		{"grow_rings", r.GrowRings, 0},
		{"grow_bins", r.GrowBins, 0},
		{"novel_min_seen", r.NovelMinSeen, 0},
		{"novel_min_returns", r.NovelMinReturns, 1},
	} {
		if f.value < f.low {
			return fmt.Errorf("%s must be at least %d, got %d", f.name, f.low, f.value)
		}
	}
	if r.FarRelearnReturns > 255 {
		return fmt.Errorf("far_relearn_returns must be at most 255, got %d", r.FarRelearnReturns)
	}
	for _, f := range []struct {
		name  string
		value float64
		high  float64
	}{
		{"far_agree_metres", r.FarAgreeMetres, 10},
		{"far_agree_per_metre", r.FarAgreePerMetre, 1},
		{"weak_margin_metres", r.WeakMarginMetres, 10},
		{"weak_spreads", r.WeakSpreads, 100},
		{"weak_margin_per_metre", r.WeakMarginPerMetre, 1},
		{"weak_spread_cap_metres", r.WeakSpreadCapMetres, 100},
		{"grow_tau_metres", r.GrowTauMetres, 10},
		{"grow_tau_per_metre", r.GrowTauPerMetre, 1},
		{"envelope_attack", r.EnvelopeAttack, 1},
		{"envelope_release", r.EnvelopeRelease, 1},
		{"novel_margin_metres", r.NovelMarginMetres, 10},
		{"novel_margin_per_metre", r.NovelMarginPerMetre, 1},
	} {
		if math.IsNaN(f.value) || f.value < 0 || f.value > f.high {
			return fmt.Errorf("%s must be in [0, %g], got %g", f.name, f.high, f.value)
		}
	}
	return nil
}

// maxTrackGuardMarginMetres bounds the track guard's margins: a margin of a
// few metres holds the road around every vehicle, not the vehicle.
const maxTrackGuardMarginMetres = 5.0

// maxTrackGuardCooldown bounds the cool-down: a cell held for longer than
// this would stop following a scene that really changed.
const maxTrackGuardCooldown = time.Minute

// maxTrackGuardMinSpeedMps bounds the hold's speed floor: above it no
// vehicle on a street would be held.
const maxTrackGuardMinSpeedMps = 30.0

// Validate checks the track guard block: finite margins in
// [0, maxTrackGuardMarginMetres], a speed floor in
// [0, maxTrackGuardMinSpeedMps] and a cool-down that parses and lies in
// [0, maxTrackGuardCooldown]. A nil block is the guard off and valid.
func (g *L3TrackGuard) Validate() error {
	if g == nil {
		return nil
	}
	for _, f := range []struct {
		name  string
		value float64
	}{
		{"hold_margin_metres", g.HoldMarginMetres},
		{"edge_margin_metres", g.EdgeMarginMetres},
	} {
		if math.IsNaN(f.value) || f.value < 0 || f.value > maxTrackGuardMarginMetres {
			return fmt.Errorf("%s must be in [0, %g], got %g", f.name, maxTrackGuardMarginMetres, f.value)
		}
	}
	if math.IsNaN(g.HoldMinSpeedMps) || g.HoldMinSpeedMps < 0 || g.HoldMinSpeedMps > maxTrackGuardMinSpeedMps {
		return fmt.Errorf("hold_min_speed_mps must be in [0, %g], got %g", maxTrackGuardMinSpeedMps, g.HoldMinSpeedMps)
	}
	d, err := time.ParseDuration(g.HoldCooldown)
	if err != nil {
		return fmt.Errorf("invalid hold_cooldown %q: %w", g.HoldCooldown, err)
	}
	if d < 0 || d > maxTrackGuardCooldown {
		return fmt.Errorf("hold_cooldown must be in [0s, %v], got %v", maxTrackGuardCooldown, d)
	}
	return nil
}

// Validate validates the production L3 engine.
func (c *L3EmaBaselineV1) Validate() error {
	return c.L3Common.Validate()
}

// Validate validates the track-assist L3 engine.
func (c *L3EmaTrackAssistV2) Validate() error {
	if err := c.L3Common.Validate(); err != nil {
		return err
	}
	if c.PromotionNearGateLow < 0 {
		return fmt.Errorf("promotion_near_gate_low must be non-negative, got %f", c.PromotionNearGateLow)
	}
	if c.PromotionNearGateHigh < 0 {
		return fmt.Errorf("promotion_near_gate_high must be non-negative, got %f", c.PromotionNearGateHigh)
	}
	if c.PromotionThreshold < 0 {
		return fmt.Errorf("promotion_threshold must be non-negative, got %f", c.PromotionThreshold)
	}
	return nil
}

// Validate validates common L4 fields.
func (c *L4Common) Validate() error {
	if err := c.SurfaceGround.Validate(); err != nil {
		return fmt.Errorf("surface_ground: %w", err)
	}
	if j := c.FragmentJoin; j != nil {
		if !(j.MaxGapMetres > 0 && j.MaxGapMetres <= 2) || !(j.MarginMetres >= 0 && j.MarginMetres <= .15) ||
			!(j.MaxAgeSecs > 0 && j.MaxAgeSecs <= .2) || !(j.MinSpeedMps >= 2) ||
			!(j.MaxPositionStddevMetres > 0 && j.MaxPositionStddevMetres <= .75) {
			return fmt.Errorf("fragment_join requires gap (0,2] m, margin [0,0.15] m, age (0,0.2] s, minimum speed >=2 m/s and position stddev (0,0.75] m")
		}
	}
	if c.ForegroundDBSCANEps <= 0 {
		return fmt.Errorf("foreground_dbscan_eps must be positive, got %f", c.ForegroundDBSCANEps)
	}
	if c.ForegroundMinClusterPoints < 1 {
		return fmt.Errorf("foreground_min_cluster_points must be >= 1, got %d", c.ForegroundMinClusterPoints)
	}
	if c.ForegroundMaxInputPoints < 1 {
		return fmt.Errorf("foreground_max_input_points must be >= 1, got %d", c.ForegroundMaxInputPoints)
	}
	if c.MaxSamplePoints < 0 || c.MaxSamplePoints > 1024 {
		return fmt.Errorf("max_sample_points must be between 0 and 1024, got %d", c.MaxSamplePoints)
	}
	if p := c.ClusterPosition; p != nil && p.Centre != "medoid" && p.Centre != "mean" {
		return fmt.Errorf("cluster_position.centre must be medoid or mean, got %q", p.Centre)
	}
	if c.HeightBandFloor > c.HeightBandCeiling {
		return fmt.Errorf("height_band_floor must be <= height_band_ceiling, got %f > %f", c.HeightBandFloor, c.HeightBandCeiling)
	}
	if c.MaxClusterDiameter <= 0 {
		return fmt.Errorf("max_cluster_diameter must be positive, got %f", c.MaxClusterDiameter)
	}
	if c.MinClusterDiameter <= 0 {
		return fmt.Errorf("min_cluster_diameter must be positive, got %f", c.MinClusterDiameter)
	}
	if c.MaxClusterAspectRatio <= 0 {
		return fmt.Errorf("max_cluster_aspect_ratio must be positive, got %f", c.MaxClusterAspectRatio)
	}
	return nil
}

// Validate validates the production L4 engine.
func (c *L4DbscanXyV1) Validate() error {
	return c.L4Common.Validate()
}

// Validate validates the two-stage Mahalanobis L4 engine.
func (c *L4TwoStageMahalanobisV2) Validate() error {
	if err := c.L4Common.Validate(); err != nil {
		return err
	}
	if c.VelocityCoherenceGate <= 0 {
		return fmt.Errorf("velocity_coherence_gate must be positive, got %f", c.VelocityCoherenceGate)
	}
	if c.MinVelocityConfidence < 0 || c.MinVelocityConfidence > 1 {
		return fmt.Errorf("min_velocity_confidence must be in [0, 1], got %f", c.MinVelocityConfidence)
	}
	return nil
}

// Validate validates the HDBSCAN L4 engine.
func (c *L4HdbscanAdaptiveV1) Validate() error {
	if err := c.L4Common.Validate(); err != nil {
		return err
	}
	if c.MinClusterSize < 1 {
		return fmt.Errorf("min_cluster_size must be >= 1, got %d", c.MinClusterSize)
	}
	if c.MinSamples < 1 {
		return fmt.Errorf("min_samples must be >= 1, got %d", c.MinSamples)
	}
	return nil
}

// Validate validates common L5 fields.
func (c *L5Common) Validate() error {
	if shadow := c.SharedDetectionShadow; shadow != nil {
		fullSolidBody := c.SolidBody != nil && c.SolidBody.Enabled && c.SolidBody.FullMembers
		if !c.BoxModel.NeedsMembers() && !fullSolidBody {
			return fmt.Errorf("shared_detection_shadow requires existing full cluster membership from box_model or solid_body")
		}
		if !(shadow.MaxPriorAgeSeconds > 0) || math.IsInf(shadow.MaxPriorAgeSeconds, 0) ||
			!(shadow.FootprintMarginMetres >= 0) || math.IsInf(shadow.FootprintMarginMetres, 0) ||
			!(shadow.MinSpanGrowthMetres > 0) || math.IsInf(shadow.MinSpanGrowthMetres, 0) ||
			shadow.MinExclusiveReturns < 1 || !(shadow.MinExclusiveFraction > 0 && shadow.MinExclusiveFraction <= 0.5) {
			return fmt.Errorf("shared_detection_shadow requires finite positive prior age and span growth, a finite non-negative margin, at least one exclusive return and an exclusive fraction in (0, 0.5]")
		}
	}
	if c.BumperMotion != nil && c.BumperMotion.Enabled && !c.BoxModel.NeedsMembers() {
		return fmt.Errorf("bumper_motion needs a box_model that keeps cluster members")
	}
	if c.Association != nil && c.Association.CardinalityGuard != nil && c.Association.CardinalityGuard.Enabled && !c.Association.ContainmentClaim {
		return fmt.Errorf("association.cardinality_guard requires containment_claim")
	}
	if c.Association != nil && c.Association.LikelihoodCost && c.Association.StudentT != nil && c.Association.StudentT.Enabled {
		return fmt.Errorf("association.likelihood_cost and student_t.enabled are mutually exclusive")
	}
	if c.Association != nil && c.Association.LikelihoodCost && c.SolidBody != nil && c.SolidBody.Enabled && c.SolidBody.NearEdgeTracking {
		return fmt.Errorf("association.likelihood_cost does not combine with solid_body.near_edge_tracking: the A2 gate does not carry its noise model")
	}
	if c.Association != nil && c.Association.ContainmentClaim {
		sb := c.SolidBody
		if sb == nil || !sb.Enabled || !sb.FullMembers || !sb.Containment {
			return fmt.Errorf("association.containment_claim requires solid_body.enabled, full_members and containment")
		}
	}
	if err := c.SolidBody.Validate(); err != nil {
		return fmt.Errorf("solid_body: %w", err)
	}
	if err := c.BoxModel.Validate(); err != nil {
		return fmt.Errorf("box_model: %w", err)
	}
	if c.GatingDistanceSquared <= 0 {
		return fmt.Errorf("gating_distance_squared must be positive, got %f", c.GatingDistanceSquared)
	}
	if c.ProcessNoisePos <= 0 {
		return fmt.Errorf("process_noise_pos must be positive, got %f", c.ProcessNoisePos)
	}
	if c.ProcessNoiseVel <= 0 {
		return fmt.Errorf("process_noise_vel must be positive, got %f", c.ProcessNoiseVel)
	}
	if c.MeasurementNoise <= 0 {
		return fmt.Errorf("measurement_noise must be positive, got %f", c.MeasurementNoise)
	}
	if c.OcclusionCovInflation < 0 {
		return fmt.Errorf("occlusion_cov_inflation must be non-negative, got %f", c.OcclusionCovInflation)
	}
	if c.HitsToConfirm < 1 {
		return fmt.Errorf("hits_to_confirm must be >= 1, got %d", c.HitsToConfirm)
	}
	if c.MaxMisses < 1 {
		return fmt.Errorf("max_misses must be >= 1, got %d", c.MaxMisses)
	}
	if c.MaxMissesConfirmed < 1 {
		return fmt.Errorf("max_misses_confirmed must be >= 1, got %d", c.MaxMissesConfirmed)
	}
	if c.MaxTracks < 1 || c.MaxTracks > 1000 {
		return fmt.Errorf("max_tracks must be in [1, 1000], got %d", c.MaxTracks)
	}
	if c.MaxReasonableSpeedMps <= 0 {
		return fmt.Errorf("max_reasonable_speed_mps must be positive, got %f", c.MaxReasonableSpeedMps)
	}
	if c.MaxPositionJumpMetres <= 0 {
		return fmt.Errorf("max_position_jump_metres must be positive, got %f", c.MaxPositionJumpMetres)
	}
	if c.MaxPredictDt <= 0 {
		return fmt.Errorf("max_predict_dt must be positive, got %f", c.MaxPredictDt)
	}
	if c.MaxCovarianceDiag <= 0 {
		return fmt.Errorf("max_covariance_diag must be positive, got %f", c.MaxCovarianceDiag)
	}
	if c.MinPointsForPCA < 1 {
		return fmt.Errorf("min_points_for_pca must be >= 1, got %d", c.MinPointsForPCA)
	}
	if c.OBBHeadingSmoothingAlpha < 0 || c.OBBHeadingSmoothingAlpha > 1 {
		return fmt.Errorf("obb_heading_smoothing_alpha must be in [0, 1], got %f", c.OBBHeadingSmoothingAlpha)
	}
	if c.AssociationExtentCostWeight < 0 {
		return fmt.Errorf("association_extent_cost_weight must be non-negative, got %f", c.AssociationExtentCostWeight)
	}
	if id := c.Identity; id != nil {
		if id.OverlapEndFrames < 0 {
			return fmt.Errorf("identity.overlap_end_frames must be non-negative")
		}
		if id.OverlapEndFrames == 0 && (id.OverlapEndOnBody || id.OverlapEndKeepOlder) {
			return fmt.Errorf("identity overlap qualifiers require overlap_end_frames > 0")
		}
	}
	if c.MinAssociableExtentMetres < 0 {
		return fmt.Errorf("min_associable_extent_metres must be non-negative, got %f", c.MinAssociableExtentMetres)
	}
	if _, err := time.ParseDuration(c.DeletedTrackRenderFade); err != nil {
		return fmt.Errorf("deleted_track_render_fade must be a valid duration, got %q: %w", c.DeletedTrackRenderFade, err)
	}
	if c.OBBHeadingLockMaxRejections < 0 {
		return fmt.Errorf("obb_heading_lock_max_rejections must be non-negative, got %d", c.OBBHeadingLockMaxRejections)
	}
	if c.OBBAspectRatioLockThreshold < 0 {
		return fmt.Errorf("obb_aspect_ratio_lock_threshold must be non-negative, got %f", c.OBBAspectRatioLockThreshold)
	}
	if c.MaxTrackHistoryLength < 1 {
		return fmt.Errorf("max_track_history_length must be >= 1, got %d", c.MaxTrackHistoryLength)
	}
	if c.MaxSpeedHistoryLength < 1 {
		return fmt.Errorf("max_speed_history_length must be >= 1, got %d", c.MaxSpeedHistoryLength)
	}
	if c.MergeSizeRatio <= 0 {
		return fmt.Errorf("merge_size_ratio must be positive, got %f", c.MergeSizeRatio)
	}
	if c.SplitSizeRatio <= 0 {
		return fmt.Errorf("split_size_ratio must be positive, got %f", c.SplitSizeRatio)
	}
	if _, err := time.ParseDuration(c.DeletedTrackGracePeriod); err != nil {
		return fmt.Errorf("invalid deleted_track_grace_period %q: %w", c.DeletedTrackGracePeriod, err)
	}
	if c.MinObservationsForClassification < 1 {
		return fmt.Errorf("min_observations_for_classification must be >= 1, got %d", c.MinObservationsForClassification)
	}
	return nil
}

// Validate validates the production L5 engine.
func (c *L5CvKfV1) Validate() error {
	return c.L5Common.Validate()
}

// Validate validates the IMM L5 engine.
func (c *L5ImmCvCaV2) Validate() error {
	if err := c.L5Common.Validate(); err != nil {
		return err
	}
	if c.TransitionCVToCA < 0 || c.TransitionCVToCA > 1 {
		return fmt.Errorf("transition_cv_to_ca must be in [0, 1], got %f", c.TransitionCVToCA)
	}
	if c.TransitionCAToCV < 0 || c.TransitionCAToCV > 1 {
		return fmt.Errorf("transition_ca_to_cv must be in [0, 1], got %f", c.TransitionCAToCV)
	}
	if c.CAProcessNoiseAcc <= 0 {
		return fmt.Errorf("ca_process_noise_acc must be positive, got %f", c.CAProcessNoiseAcc)
	}
	if c.LowSpeedHeadingFreezeMps < 0 {
		return fmt.Errorf("low_speed_heading_freeze_mps must be non-negative, got %f", c.LowSpeedHeadingFreezeMps)
	}
	return nil
}

// Validate validates the IMM + RTS L5 engine.
func (c *L5ImmCvCaRtsEvalV2) Validate() error {
	if err := c.L5ImmCvCaV2.Validate(); err != nil {
		return err
	}
	if c.RTSSmoothingWindow < 1 {
		return fmt.Errorf("rts_smoothing_window must be >= 1, got %d", c.RTSSmoothingWindow)
	}
	return nil
}

// Validate checks the solid-body block's own rules: the qualifiers need the
// estimator, the estimator needs the cluster members, A1 needs A2, the
// open-prior centring needs centring, and the two scales are non-negative.
// A nil block is the estimator off and valid.
func (s *L5SolidBody) Validate() error {
	if s == nil {
		return nil
	}
	if s.RankOneMedoidScale < 0 {
		return fmt.Errorf("rank_one_medoid_scale must be non-negative, got %f", s.RankOneMedoidScale)
	}
	if s.RectangleSigmaScale < 0 {
		return fmt.Errorf("rectangle_sigma_scale must be non-negative, got %f", s.RectangleSigmaScale)
	}
	if !s.Enabled {
		if s.FullMembers || s.Qualified() {
			return fmt.Errorf("options are set but enabled is false: the solid body has nothing to apply them to")
		}
		return nil
	}
	if !s.FullMembers {
		return fmt.Errorf("enabled requires full_members: without the cluster members the body finds no faces")
	}
	if s.NearEdgeMedoidGate && !s.NearEdgeTracking {
		return fmt.Errorf("near_edge_medoid_gate is an ablation of near_edge_tracking and needs it")
	}
	if s.EndFaceCentringOpenPrior && !s.EndFaceCentring {
		return fmt.Errorf("end_face_centring_open_prior is a setting of end_face_centring and needs it")
	}
	return nil
}

// Validate checks the box model block: a known axis source, and bounds and
// scales that are finite and non-negative, with a positive yaw acceleration
// and a centre pull within [0, 1]. A nil block is the model off and valid.
func (b *L5BoxModel) Validate() error {
	if b == nil {
		return nil
	}
	switch b.AxisSource {
	case "rectangle_fit", "min_area", "pca":
	default:
		return fmt.Errorf("axis_source must be rectangle_fit, min_area or pca, got %q", b.AxisSource)
	}
	for _, f := range []struct {
		name  string
		value float64
	}{
		{"course_min_speed_mps", b.CourseMinSpeedMps},
		{"max_curvature_per_metre", b.MaxCurvaturePerMetre},
		{"min_yaw_rate_deg_per_sec", b.MinYawRateDegPerSec},
		{"unlabelled_yaw_rate_deg_per_sec", b.UnlabelledYawRateDegPerSec},
		{"axis_sigma_scale", b.AxisSigmaScale},
		{"centre_pull", b.CentrePull},
		{"vehicle_length_floor_metres", b.VehicleLengthFloorMetres},
		{"course_lead_sec", b.CourseLeadSec},
		{"course_rate_tau_sec", b.CourseRateTauSec},
		{"displacement_label_metres", b.DisplacementLabelMetres},
		{"tall_height_metres", b.TallHeightMetres},
		{"tall_length_floor_metres", b.TallLengthFloorMetres},
		{"exclusive_margin_metres", b.ExclusiveMarginMetres},
	} {
		if math.IsNaN(f.value) || math.IsInf(f.value, 0) || f.value < 0 {
			return fmt.Errorf("%s must be finite and non-negative, got %v", f.name, f.value)
		}
	}
	if b.ExtentWindowSpans < 0 {
		return fmt.Errorf("extent_window_spans must be non-negative, got %d", b.ExtentWindowSpans)
	}
	if !(b.YawAccelSigma > 0) || math.IsInf(b.YawAccelSigma, 0) {
		return fmt.Errorf("yaw_accel_sigma must be positive, got %v", b.YawAccelSigma)
	}
	if b.CentrePull > 1 {
		return fmt.Errorf("centre_pull must be within [0, 1], got %v", b.CentrePull)
	}
	return nil
}

// Validate checks finite, ordered height bounds and a non-negative cell size.
func (s *L4SurfaceGround) Validate() error {
	if s == nil {
		return nil
	}
	if math.IsNaN(s.FloorMetres) || math.IsInf(s.FloorMetres, 0) || s.FloorMetres < 0 || math.IsNaN(s.CeilingMetres) || math.IsInf(s.CeilingMetres, 0) || s.CeilingMetres <= s.FloorMetres {
		return fmt.Errorf("requires finite 0 <= floor_metres < ceiling_metres")
	}
	if math.IsNaN(s.CellMetres) || math.IsInf(s.CellMetres, 0) || s.CellMetres < 0 {
		return fmt.Errorf("cell_metres must be finite and non-negative (zero selects a global plane)")
	}
	return nil
}
