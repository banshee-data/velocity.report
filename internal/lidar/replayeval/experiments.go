package replayeval

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/l3grid"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/pipeline"
)

// Experiments are the default-off, Go-level options a replay can switch on.
//
// They are deliberately not tuning keys: TuningConfig.Fingerprint hashes the
// whole resolved config, so a new key would move the fingerprint and make the
// committed perf baselines refuse to compare before anyone had measured
// whether the option helps. The offline harness is where that measurement
// happens, so this is the one place the options are reachable by name.
//
// A replay with experiments is a different estimator from one without, so the
// sorted list is folded into the parameter hash and written to the run
// metadata. An empty list leaves both exactly as they were.
const (
	// ExperimentAdaptiveUncertainty: l5tracks.TrackerConfig.AdaptiveMeasurementNoise,
	// state-estimation plan Phase 3: anisotropic R along and across the line
	// of sight. Uncalibrated unless Config.UncertaintyCalibrationFile supplies
	// a fitted table; see G-UNC-1.
	ExperimentAdaptiveUncertainty = "adaptive_uncertainty"
	// ExperimentLikelihoodCost: l5tracks.TrackerConfig.LikelihoodAssociationCost (gap analysis S3).
	ExperimentLikelihoodCost = "likelihood_cost"
	// ExperimentRobustLikelihoodCost:
	// l5tracks.TrackerConfig.RobustLikelihoodAssociationCost at the default
	// ν (4): the Student-t negative log-likelihood the multiple-model filter
	// weighs its modes with, as the assignment cost (gap analysis S3 and K9).
	// It is a second likelihood cost, so it is refused with likelihood_cost,
	// from the name or the tuning file, rather than resolved. Unlike
	// likelihood_cost it reads the gate's own S, so it combines with
	// near_edge_track.
	ExperimentRobustLikelihoodCost = "robust_likelihood_cost"
	// ExperimentCascade: l5tracks.TrackerConfig.CascadedAssociation (S2).
	ExperimentCascade = "cascade"
	// ExperimentDensityCap: pipeline DensityPreservingCap (D6).
	ExperimentDensityCap = "density_cap"
	// ExperimentRangeAdaptiveEps: pipeline RangeAdaptiveEps, a DBSCAN
	// neighbourhood that grows with range in proportion to the beam spacing,
	// never below the tuned eps (l4perception.RangeAdaptiveEps; experiment
	// l4clus0001, decision D-28). It changes the clusters, not the tracker
	// configuration.
	ExperimentRangeAdaptiveEps = "range_adaptive_eps"
	// ExperimentFlipRule: l5tracks.TrackerConfig.OBBHeadingFlipRule (P3).
	ExperimentFlipRule = "flip_rule"
	// ExperimentNoRegionOverrides: l3grid.BackgroundParams.DisableRegionOverrides (B8).
	ExperimentNoRegionOverrides = "no_region_overrides"
	// ExperimentRegionOverridesVolatileOnly and ExperimentRegionOverridesQuietOnly:
	// l3grid.BackgroundParams.RegionOverrideScope, the region overrides kept
	// for the volatile tercile only (the beam-wise review's revised next arm)
	// or for the stable and variable terciles only (its inverse). They are
	// two settings of one option and contradict no_region_overrides, so a
	// replay may name only one of the three.
	ExperimentRegionOverridesVolatileOnly = "region_overrides_volatile_only"
	ExperimentRegionOverridesQuietOnly    = "region_overrides_quiet_only"
	// ExperimentRegionOverridesCellTercile:
	// l3grid.BackgroundParams.RegionOverridesByCellTercile, each settled cell
	// at the overrides of its own variance tercile rather than its merged
	// region's (l3bg0010; the region map report's first lever). It combines
	// with either scope, which then tests the cell's own tercile, and is
	// refused with no_region_overrides, under which it would change nothing.
	ExperimentRegionOverridesCellTercile = "region_overrides_cell_tercile"
	// ExperimentVolatileWindowCap1m and ExperimentVolatileWindowCap2m:
	// l3grid.BackgroundParams.VolatileWindowCapMetres at 1 m and 2 m, a
	// volatile override's acceptance windows bounded at the larger of the
	// cell's global window and the cap (l3bg0010; the second lever). They
	// are two settings of one option, so a replay may name only one, and are
	// refused with no_region_overrides and region_overrides_quiet_only, under
	// which no cell runs a volatile override for the cap to bound.
	ExperimentVolatileWindowCap1m = "volatile_window_cap_1m"
	ExperimentVolatileWindowCap2m = "volatile_window_cap_2m"
	// ExperimentSupportFilter: l3grid.BackgroundParams.SupportFilter at
	// l3grid.DefaultSupportFilterParams, the range-image support filter of
	// the beam-wise review (E4): a cell's foreground survives only with
	// enough similar-range foreground neighbours in the ring-by-azimuth
	// index. Output only; the background model is untouched.
	ExperimentSupportFilter = "support_filter"
	// ExperimentSettlingHonest: l3grid.BackgroundParams.SettlingHonestFirstCheck,
	// the first convergence check after a reset failing on its unmeasured
	// spread delta instead of passing on it (l3bg0021).
	ExperimentSettlingHonest = "settling_honest"
	// ExperimentSettlingRelative0075:
	// l3grid.BackgroundParams.SettlingRelativeSpreadRatio at 0.075, the ratio
	// l3bg0030 fixed from l3bg0022's trajectories: the spread delta is judged
	// against 7.5 % of the mean spread rather than the absolute threshold.
	ExperimentSettlingRelative0075 = "settling_relative_0075"
	// ExperimentDwellPolicy: pipeline.TrackingPipelineConfig.Dwell, the
	// beam-wise review's dwell policy (Section 5.1): a confirmed track that
	// has stood still for pipeline.DwellAbsorbAfter has its object's returns
	// absorbed into the L3 background and is ended with
	// l5tracks.ExpiryAbsorbed. It needs a tracker, so it is not a background
	// experiment and lidar-bench refuses it. The manifest's dwell_policy
	// section says what it absorbed.
	ExperimentDwellPolicy = "dwell_policy"
	// ExperimentDwellPolicyT40 and ExperimentDwellPolicyT60: the same policy
	// with its absorb-after time at 40 s and 60 s
	// (pipeline.DwellPolicy.AbsorbAfter; experiment l3bg0015); the stationary
	// speed, drift rule and box margin are dwell_policy's. With dwell_policy
	// and the two drift rules below they are settings of one option, so a
	// replay may name only one. The manifest's dwell_policy section echoes
	// the T that ran.
	ExperimentDwellPolicyT40 = "dwell_policy_t40"
	ExperimentDwellPolicyT60 = "dwell_policy_t60"
	// ExperimentDwellPolicyT40Drift2m and ExperimentDwellPolicyT40Median:
	// dwell_policy_t40 with the stationary clock's drift rule changed
	// (pipeline.DwellPolicy.Stationary, l5tracks.StationaryRule; experiment
	// l3bg0017). Drift2m allows 2 m from the run's first estimate rather than
	// 1 m; Median keeps 1 m but measures it from the running median of the
	// run's estimates (l5tracks.StationaryAnchorMedian). The speed and box
	// margin are dwell_policy's. They are two more settings of the dwell
	// policy's one option, and the manifest's dwell_policy section echoes the
	// tolerance and anchor that ran.
	ExperimentDwellPolicyT40Drift2m = "dwell_policy_t40_drift2m"
	ExperimentDwellPolicyT40Median  = "dwell_policy_t40_median"
	// ExperimentMeasurementTime: l5tracks.TrackerConfig.MeasurementTimePrediction,
	// state-estimation plan question Q3: update each track at its cluster's
	// own acquisition time rather than the frame start.
	ExperimentMeasurementTime = "measurement_time"
	// ExperimentCaptureGapPredict: l5tracks.TrackerConfig.CaptureGapPrediction,
	// predict across a whole capture-time gap instead of clamping it to
	// max_predict_dt.
	ExperimentCaptureGapPredict = "capture_gap_predict"
	// Initialisation and covariance hygiene (data/maths/tracking-maths.md
	// §2.3), each a TrackerConfig option the tuning file does not carry:
	//   - ExperimentTwoPointVelocityInit: TwoPointVelocityInit, a track's
	//     second measurement initialises its velocity and covariance from the
	//     pair instead of updating a zero-velocity prior, unless it lies in a
	//     confirmed track's shadow or its reference point can slide too far
	//     (l5est0006; from that change the name runs the guarded option, and
	//     a replay header's build sha says which ran);
	//   - ExperimentConsistentCovarianceCap: ConsistentCovarianceCap, the
	//     covariance cap applied as P <- D P D so P stays positive
	//     semi-definite;
	//   - ExperimentConsistentSpeedClamp: ConsistentSpeedClamp, the speed
	//     limit applied as a Gaussian truncation of the along-track speed
	//     through the state's regression, so P stays consistent with it.
	ExperimentTwoPointVelocityInit    = "two_point_velocity_init"
	ExperimentConsistentCovarianceCap = "consistent_covariance_cap"
	ExperimentConsistentSpeedClamp    = "consistent_speed_clamp"
	// ExperimentVelocityPriorInit75 is TrackerConfig.VelocityPriorInit: a new
	// track's velocity stays zero with a variance of (7.5 m/s)² per axis
	// instead of 1 m²/s² (experiment l5est0009).
	ExperimentVelocityPriorInit75 = "velocity_prior_init_7p5"
	// ExperimentVelocityPriorInit75Gated is VelocityPriorInit with
	// TrackerConfig.VelocityPriorGated: the same wide birth velocity variance
	// in the Kalman update, but a tentative track is gated and costed with
	// the covariance it would hold under the shipped 1 m²/s² prior
	// (experiment l5est0010).
	ExperimentVelocityPriorInit75Gated = "velocity_prior_init_7p5_gated"
	// ExperimentVelocityPriorInit75GatedShadow is the gated form with
	// TrackerConfig.VelocityPriorShadowRefusal: a track born in a confirmed
	// track's shadow takes the shipped birth velocity variance (experiment
	// l5est0011).
	ExperimentVelocityPriorInit75GatedShadow = "velocity_prior_init_7p5_gated_shadow"

	// Occlusion continuity (state-estimation plan, Sprint 0.5.2.2): the
	// switches in l5tracks.OcclusionContinuityConfig, each alone so a change
	// can be attributed, and all four together. Every one runs with
	// l5tracks.DefaultOcclusionContinuity's starting values.
	//
	// ExperimentCoastSupport: ExplainAbsence alone. Diagnostic: the tracks
	// are the default replay's exactly, and only the manifest's continuity
	// support counts split coasted into occluded_inferred, missed_unknown and
	// out_of_fov. It is the arm to read the shipped tracker's absences with.
	ExperimentCoastSupport = "coast_support"
	// ExperimentCoastTimeInflation: CaptureTimeInflation, uncertainty per
	// coast second rather than per missed frame.
	ExperimentCoastTimeInflation = "coast_time_inflation"
	// ExperimentClassCoastBounds: ClassCoastBounds, per-class capture-time
	// coast bounds in place of the miss count (implies absence explanation).
	ExperimentClassCoastBounds = "class_coast_bounds"
	// ExperimentReacquisitionGuard: ReacquisitionGuard.
	ExperimentReacquisitionGuard = "reacquisition_guard"
	// Reacquisition and identity (Sprint 0.5.2.2), each a TrackerConfig
	// option the tuning file does not carry:
	//   - ExperimentContestedRejoin: OcclusionContinuityConfig.ContestedRejoin
	//     with the ReacquisitionGuard it needs, so a track that missed the
	//     last frame cannot take a cluster a live track explains about as well;
	//   - ExperimentTentativePriority: TrackerConfig.TentativePriority;
	//   - ExperimentClassIdentity: TrackerConfig.ClassIdentity.
	ExperimentContestedRejoin   = "contested_rejoin"
	ExperimentTentativePriority = "tentative_priority"
	ExperimentClassIdentity     = "class_identity"
	// ExperimentContainmentClaim is TrackerConfig.ContainmentClaim: a
	// confirmed track may not take a cluster its contained box cannot hold
	// when another bidder's can (W5, experiment l5id0011). It reads the box
	// solid_body_containment reports, judged on the cluster's full members
	// so every replay sees the same returns, so it needs solid_body,
	// solid_body_containment and solid_body_full_members and is refused
	// without them.
	ExperimentContainmentClaim = "containment_claim"
	// ExperimentOverlapEnd1 and ExperimentOverlapEnd3 are
	// TrackerConfig.OverlapEndFrames at one and three: a coasting track whose
	// drawn box lies on a live confirmed track's ends on its first, or third,
	// such frame of a coast. Two settings of one option, so a replay may
	// name only one.
	ExperimentOverlapEnd1 = "overlap_end_1"
	ExperimentOverlapEnd3 = "overlap_end_3"
	// ExperimentOverlapEndBody (TrackerConfig.OverlapEndOnBody) and
	// ExperimentOverlapEndOlder (OverlapEndKeepOlder) qualify one of the two
	// and are refused without it: the on-body test, and ending the younger.
	ExperimentOverlapEndBody  = "overlap_end_body"
	ExperimentOverlapEndOlder = "overlap_end_older"
	// ExperimentBirthGateBody is TrackerConfig.BirthGateOnBody: a tentative
	// track inside a live confirmed track's observed returns does not
	// confirm, and ends after MaxMisses such frames (experiment l5id0014). It
	// reads the overlap end's on-body test and is refused without
	// overlap_end_body.
	ExperimentBirthGateBody = "birth_gate_body"
	// ExperimentRobustBirthGate is TrackerConfig.FragmentBirthGate: an
	// unassociated cluster the fragment guard refuses a confirmed track, and
	// which lies inside that track's drawn box grown by its position
	// uncertainty, seeds no track (experiment l5id0021). It is built for the
	// population robust_likelihood_cost leaves (the duplicates that used to
	// take these fragments are gone), so it qualifies a likelihood cost:
	// robust_likelihood_cost or likelihood_cost (experiment l5id0023), and
	// is refused without one.
	ExperimentRobustBirthGate = "robust_birth_gate"
	// ExperimentArtefactBirthGate is TrackerConfig.ArtefactBirthGate: a
	// tentative track under 1.5 m long and wide, under 0.5 m from where it
	// was first seen, averaging under 24 returns and under 1 s old is held
	// tentative, so the shipped tentative miss rule ends it if it flickers
	// (experiment l6cls0005).
	ExperimentArtefactBirthGate = "artefact_birth_gate"
	// ExperimentArtefactAbsorb is TrackerConfig.ArtefactAbsorb: an
	// unassociated cluster that small and sparse, within 1.25 m of a live
	// confirmed track's drawn box, is treated as part of that body and
	// seeds no track; it is not associated with the track (experiment
	// l6cls0005).
	ExperimentArtefactAbsorb = "artefact_absorb"
	// ExperimentOcclusionContinuity: all four. It does not imply
	// capture_gap_predict; name both for prediction in capture time too.
	ExperimentOcclusionContinuity = "occlusion_continuity"

	// ExperimentFixedLagRTS attaches the fixed-assignment RTS smoother at the
	// comparison horizons (three frames; 0.5, 1 and 2 s; the whole track) and
	// writes refinement_report.json; see refinement.go. It observes the
	// tracker and changes none of its decisions, but it is hashed like every
	// experiment, so the online rows of such a run carry their own hash.
	ExperimentFixedLagRTS = "fixed_lag_rts"

	// ExperimentSolidBody: l5tracks.TrackerConfig.SolidBody, the near-edge
	// solid-body estimate as a shadow of the tracked filter, written to
	// lidar_track_solid_bodies beside each point estimate. It never changes
	// the tracks, so its recording and tracking baseline are the default
	// replay's. It is useful only with ObservationDBPath, which is where its
	// rows go and what retains the cluster points the near-edge model reads;
	// without one it runs, says so, and writes nothing.
	ExperimentSolidBody = "solid_body"

	// ExperimentSolidBodyFaceHysteresis and ExperimentSolidBodyFaceConsider
	// are the near-edge tracked-state plan's face-transition remedies T1 and
	// T2 on the solid body (SolidBodyOptions.FaceHysteresis and
	// FaceEntryConsider). Each qualifies solid_body and is refused without it,
	// so a remedy can never run as an arm that has no solid body to change.
	ExperimentSolidBodyFaceHysteresis = "solid_body_face_hysteresis"
	ExperimentSolidBodyFaceConsider   = "solid_body_face_consider"
	// ExperimentSolidBodyCourseFaces is remedy T3
	// (SolidBodyOptions.CourseAlignedFaces): faces and spans along the solid
	// body's own course while it moves, not the lagging tracked heading.
	ExperimentSolidBodyCourseFaces = "solid_body_course_faces"
	// ExperimentSolidBodyFullMembers hands the tracker every cluster member
	// for the frame (pipeline KeepClusterMembers), so the solid body measures
	// faces from the members rather than the retained evidence sample. It
	// qualifies solid_body like the remedies, and changes no tracked decision.
	ExperimentSolidBodyFullMembers = "solid_body_full_members"
	// ExperimentSolidBodyReferenceTranslation qualifies solid_body with
	// SolidBodyOptions.ReferenceTranslation: the first fix translates the
	// medoid-referenced position to the body centre before the faces update
	// it (the near-edge plan's invariant 3). near_edge_track always does.
	ExperimentSolidBodyReferenceTranslation = "solid_body_reference_translation"
	// ExperimentSolidBodyRankOneMedoid is remedy T5 on the solid body's state
	// machine (SolidBodyOptions.RankOneMedoidScale at one): a fix by a front
	// or rear face alone, with no side face found, also takes the medoid
	// across the body, with A2's loose noise, R plus the believed half-width
	// squared. It applies to the shadow and, with near_edge_track, to the
	// tracked filter.
	// ExperimentSolidBodyRankOneMedoidTight is the same at a quarter of the
	// half-extent term, trusting the medoid to within half the half-extent.
	// They are two settings of one option, so a replay may name only one.
	ExperimentSolidBodyRankOneMedoid      = "solid_body_rank_one_medoid"
	ExperimentSolidBodyRankOneMedoidTight = "solid_body_rank_one_medoid_tight"
	// The solid body's extent and heading from one face
	// (lidar-solid-body-physical-alignment-plan.md), each qualifying
	// solid_body like the remedies:
	//   - ExperimentSolidBodyCourseHeading: the orientation is the course
	//     while the body moves (SolidBodyOptions.CourseHeading);
	//   - ExperimentSolidBodyExtentPriorFloor: a dimension shorter than the
	//     class prior keeps the prior (ExtentPriorFloor);
	//   - ExperimentSolidBodyFacePlaneSpans: a face gives the span along its
	//     own plane, not its depth (FacePlaneSpans);
	//   - ExperimentSolidBodyExtentGrowth: a merge candidate no wider than the
	//     body still gives extents (ExtentGrowthAdmission).
	ExperimentSolidBodyCourseHeading    = "solid_body_course_heading"
	ExperimentSolidBodyExtentPriorFloor = "solid_body_extent_prior_floor"
	ExperimentSolidBodyFacePlaneSpans   = "solid_body_face_plane_spans"
	ExperimentSolidBodyExtentGrowth     = "solid_body_extent_growth"
	// ExperimentSolidBodyVehicleExtentFloor: a rigid vehicle's accumulated
	// length and width are at least the smallest road car's
	// (SolidBodyOptions.VehicleExtentFloor).
	ExperimentSolidBodyVehicleExtentFloor = "solid_body_vehicle_extent_floor"
	// ExperimentSolidBodyEndFaceCentring: at a fix by an end face alone, the
	// position across the body is also updated from the face's own midpoint
	// (SolidBodyOptions.EndFaceCentring).
	ExperimentSolidBodyEndFaceCentring = "solid_body_end_face_centring"
	// ExperimentSolidBodyEndFaceCentringOpenPrior is end-face centring that
	// refuses a narrow face only against a measured width, not a class
	// prior (SolidBodyOptions.EndFaceCentringOpenPrior). It is a second
	// setting of the same option, so naming both is refused.
	ExperimentSolidBodyEndFaceCentringOpenPrior = "solid_body_end_face_centring_open_prior"
	// ExperimentSolidBodyContainment holds the reported box on the frame's
	// points: the reported extents floored at the window-minimum observed
	// spans, and the position held to the interval the points allow by a
	// density truncation (SolidBodyOptions.Containment).
	ExperimentSolidBodyContainment = "solid_body_containment"
	// ExperimentSolidBodyRectangleFit records each frame's rectangle
	// orientation fit on the solid-body row as a diagnostic
	// (SolidBodyOptions.RectangleFit); nothing reads it.
	ExperimentSolidBodyRectangleFit = "solid_body_rectangle_fit"
	// ExperimentSolidBodyRectangleHeading makes the rectangle fit the solid
	// body's heading observation, the geometry convergence plan's W1b: a
	// filtered axis modulo 90 degrees, labelled by the course at speed and
	// by continuity below it, with the faces found along it
	// (SolidBodyOptions.RectangleHeading). It records the fit on the row as
	// solid_body_rectangle_fit does.
	ExperimentSolidBodyRectangleHeading = "solid_body_rectangle_heading"
	// ExperimentSolidBodyRectangleSigmaWide, with the rectangle heading,
	// weighs each fit at twice its standard deviation in the axis filter
	// (SolidBodyOptions.RectangleSigmaScale = 2).
	ExperimentSolidBodyRectangleSigmaWide = "solid_body_rectangle_sigma_wide"
	// ExperimentSolidBodyRectangleSigmaMid is the same option at one and a
	// half times the fit's standard deviation (RectangleSigmaScale = 1.5).
	ExperimentSolidBodyRectangleSigmaMid = "solid_body_rectangle_sigma_mid"
	// ExperimentSolidBodyRectangleCourseFusion, with the rectangle heading,
	// takes the course as a second observation of the axis at speed and
	// holds the label through turns (SolidBodyOptions.RectangleCourseFusion).
	ExperimentSolidBodyRectangleCourseFusion = "solid_body_rectangle_course_fusion"
	// The face-state options of the November 2026 maths review (state plan
	// Section 9.2.4), each qualifying solid_body like the remedies:
	//   - ExperimentSolidBodyExtentState: the half-extents in the solid
	//     body's filter, a face measuring its plane as n·c + h
	//     (SolidBodyOptions.ExtentState). With near_edge_track the filter is
	//     the tracked one, which then carries the extent block too; its gate
	//     stays the 2x2 position innovation and does not see the extents;
	//   - ExperimentSolidBodyCensoredExtent: the extent belief as the class
	//     prior truncated below at the largest lower bound, not a sigma
	//     shrinking with frame count (CensoredExtent);
	//   - ExperimentSolidBodySpanBoundsBelief: the frame's window-minimum
	//     span, less its noise, as a lower bound on the belief the faces use
	//     (SpanBoundsBelief);
	//   - ExperimentSolidBodyHeadingFaceNoise: the orientation variance times
	//     the face's squared tangential lever arm added to its noise
	//     (HeadingFaceNoise);
	//   - ExperimentSolidBodyAnisotropicReferenceBias: the medoid's bias as
	//     (L/2)^2 along the body and (W/2)^2 across it
	//     (AnisotropicReferenceBias).
	// ExperimentSolidBodyFaceState switches all five on, the one arm the
	// review says to score; naming it with any of them is the same arm.
	ExperimentSolidBodyExtentState              = "solid_body_extent_state"
	ExperimentSolidBodyCensoredExtent           = "solid_body_censored_extent"
	ExperimentSolidBodySpanBoundsBelief         = "solid_body_span_bounds_belief"
	ExperimentSolidBodyHeadingFaceNoise         = "solid_body_heading_face_noise"
	ExperimentSolidBodyAnisotropicReferenceBias = "solid_body_anisotropic_reference_bias"
	ExperimentSolidBodyFaceState                = "solid_body_face_state"
	// ExperimentSolidBodyExtentAccrual:
	// l5tracks.SolidBodyOptions.ExtentBoundAccrual, the extent state's span
	// bounds taken over a window of axes as wide as the axis is uncertain
	// (about the course when it is the better believed) and accrued over the
	// track's life as the largest bound three admitted frames reached, a
	// merge candidate one body wide giving its length to that record. It needs solid_body with the extent state and
	// the span bounds (solid_body_face_state, or solid_body_extent_state with
	// solid_body_censored_extent or solid_body_span_bounds_belief), and is
	// refused without them, where it would run as the arm it qualifies.
	ExperimentSolidBodyExtentAccrual = "solid_body_extent_accrual"
	// ExperimentSolidBodyExtentProfile:
	// l5tracks.SolidBodyOptions.ExtentProfile, a body-frame occupancy
	// profile per solid body (two one-dimensional log-odds grids, along and
	// across its axis) reported on the reading's Profile block and written
	// by lidar-box-eval -rows (geom0019). It is a shadow of the solid body,
	// so it needs solid_body, and changes no track and no box.
	ExperimentSolidBodyExtentProfile = "solid_body_extent_profile"
	// ExperimentSolidBodyExtentProfileAnchored:
	// l5tracks.SolidBodyOptions.ExtentProfileAnchored, geom0019's profile
	// with its grid held to the body (shifted by the move of the solid body's
	// centre the extent state or a change of reference makes) and its axis
	// the published box's heading filter, admitted within 5 degrees
	// (geom0020). It needs solid_body and the tuning file's box model, is
	// refused with solid_body_extent_profile, which it replaces, and changes
	// no track and no box.
	ExperimentSolidBodyExtentProfileAnchored = "solid_body_extent_profile_anchored"
	// ExperimentSolidBodySharedOrientation:
	// l5tracks.SolidBodyOptions.SharedOrientation, the shadow solid body's
	// orientation belief (psi and its variance) the published box's heading
	// filter posterior, so one heading is observed by the rectangle-fit axis
	// and the course, and HeadingFaceNoise reads that filter's variance. It
	// needs solid_body and the tuning file's box model, and is refused with
	// the other sources of the same orientation or face axis
	// (solid_body_rectangle_heading, solid_body_course_heading,
	// solid_body_course_faces) and with near_edge_track, whose tracked body
	// ignores it.
	ExperimentSolidBodySharedOrientation = "solid_body_shared_orientation"
	// ExperimentNearEdgeTrack is l5tracks.TrackerConfig.NearEdgeTracking,
	// S2.2 of the near-edge plan: the solid body's state machine runs on the
	// tracked filter, with A2 face-residual association, so unlike the
	// shadow it changes the tracks. It names the solid body it runs, so it
	// needs solid_body, and solid_body_full_members, because the tracked
	// decisions then depend on the face geometry and the determinism repeat
	// runs without the observation database that holds the retained sample.
	ExperimentNearEdgeTrack = "near_edge_track"
	// ExperimentNearEdgeTrackA1 is S2.3's ablation arm
	// (l5tracks.TrackerConfig.NearEdgeMedoidGate): near_edge_track with its
	// body-centre tracks gated on the medoid against the predicted centre, as
	// a medoid-referenced track is, instead of A2's face residual. It
	// qualifies near_edge_track and is refused without it.
	ExperimentNearEdgeTrackA1 = "near_edge_track_a1"
	// ExperimentNearEdgeTrackCommonGate (l5tracks.TrackerConfig.
	// NearEdgeCommonGate, l5id0022): near_edge_track with the plausibility
	// check of a body-centre track's A2 pairing taken on the same point as
	// the gate, the least the body must have moved, instead of the medoid's
	// distance from the body centre. It qualifies near_edge_track and is
	// refused without it and with near_edge_track_a1, whose gate is the
	// medoid's by definition.
	ExperimentNearEdgeTrackCommonGate = "near_edge_track_common_gate"
	// ExperimentSurfaceGround: Config.UseSurfaceGround by name, P11's lower
	// clip on height above the surface fitted from the settled background
	// rather than on absolute sensor Z, so a spec's arm can name it as it
	// names any other option (ground0002 to ground0005). The tools' own
	// surface-ground flags set the same field; the name also folds the
	// option into the parameter hash, which the flags do not.
	ExperimentSurfaceGround       = "surface_ground"
	ExperimentSurfaceGroundGlobal = "surface_ground_global"
	ExperimentSurfaceGround5m     = "surface_ground_5m"
	// ExperimentBoxGround: l5tracks.BoxModelConfig.GroundAnchor, the
	// published box's base at the fitted surface's height under its centre
	// and its height a held belief in the body's top above it
	// (ground0004), with pipeline.TrackingPipelineConfig.
	// GroundSurfaceForTracker fitting that surface whether or not the clip
	// reads it. It needs the tuning file's box model and is refused without.
	ExperimentBoxGround = "box_ground"
	// ExperimentBoxExtentSolidBody: l5tracks.BoxModelConfig.
	// BoxExtentFromSolidBody, the published box's length and width from the
	// solid body's joint extent state (2hL, 2hW) rather than its own
	// windowBelief of spans, with the frame's span still the floor. It reads
	// the extent state, so it needs the tuning file's box model, solid_body
	// and solid_body_extent_state (or solid_body_face_state, which includes
	// it) and is refused without them.
	ExperimentBoxExtentSolidBody = "box_extent_solid_body"
	// ExperimentBoxExtentSharedAxis: l5tracks.BoxModelConfig.
	// BodyExtentSharedAxis, box_extent_solid_body's axis test read against
	// the shared heading under solid_body_shared_orientation. That heading is
	// the box's own, so the test refuses nothing on a shared frame and every
	// settled extent reaches the box, as the two options together did before
	// shared-orientation-duplicates-2026-11; without this name the test reads
	// the body's own axis. It needs box_extent_solid_body and
	// solid_body_shared_orientation and is refused without either.
	ExperimentBoxExtentSharedAxis = "box_extent_shared_axis"
	// ExperimentBoxExtentMeasuredLength: l5tracks.BoxModelConfig.
	// BoxExtentMeasuredOnly, box_extent_solid_body taking from the extent
	// state only what it has measured: the length once both end faces or a
	// span bound have moved hL, the width only once both side faces have,
	// which a single sensor almost never sees, so in practice the length
	// alone (geom0017). It qualifies box_extent_solid_body and is refused
	// without it, so that name alone stays #984's arm.
	ExperimentBoxExtentMeasuredLength = "box_extent_measured_length"
	// ExperimentBorderClasses: pipeline BorderClasses, foreground returns carrying the veil
	// trait (a mixed return between a nearer and a farther neighbour in the same channel)
	// withheld from L4 (l3bg0028). A treatment to test, not a claim that a veil bit is a mixed
	// return; the published mask and L3's own state are untouched.
	ExperimentBorderClasses = "border_classes"
	// ExperimentRadiusGraphXY and ExperimentRadiusGraphXYOverlap: l4perception.DBSCANParams.RadiusGraph,
	// connected components of the XY radius graph in place of density clustering; the second adds
	// the 0.3 m height condition (l4clus0005). The overlap form implies the plain one.
	ExperimentRadiusGraphXY        = "radius_graph_xy"
	ExperimentRadiusGraphXYOverlap = "radius_graph_xy_overlap"
	// ExperimentHeldToL4: pipeline HeldToL4, L4's input is L3's foreground plus the returns the
	// track guard holds this frame (l3bg0027; l3grid.BackgroundManager.MaskWithHeld).
	// The background model and the published mask are untouched.
	ExperimentHeldToL4 = "held_to_l4"
	// ExperimentScottPoseFixture applies the reviewed Scott event intervals in replay only.
	ExperimentScottPoseFixture = "scott_pose_fixture"
	// ExperimentFragmentJoinTrackMembership: pipeline FragmentJoinTrackMembership, each motion
	// footprint of the fragment join widened by two standard deviations of its projected position
	// along and across the body (l4clus0010's fix (c)). It qualifies the join, so the tuning file
	// must enable l4.dbscan_xy_v1.fragment_join; without it the replay is refused.
	ExperimentFragmentJoinTrackMembership = "fragment_join_track_membership"
)

var knownExperiments = map[string]bool{
	ExperimentAdaptiveUncertainty:  true,
	ExperimentLikelihoodCost:       true,
	ExperimentRobustLikelihoodCost: true,
	ExperimentCascade:              true,
	ExperimentDensityCap:           true,
	ExperimentBorderClasses:        true,
	ExperimentHeldToL4:             true,
	ExperimentRadiusGraphXY:        true,

	ExperimentScottPoseFixture:            true,
	ExperimentFragmentJoinTrackMembership: true,

	ExperimentRadiusGraphXYOverlap: true,
	ExperimentRangeAdaptiveEps:     true,
	ExperimentFlipRule:             true,
	ExperimentNoRegionOverrides:    true,
	ExperimentSupportFilter:        true,
	ExperimentSettlingHonest:       true,
	ExperimentSettlingRelative0075: true,
	ExperimentDwellPolicy:          true,
	ExperimentDwellPolicyT40:       true,
	ExperimentDwellPolicyT60:       true,
	ExperimentMeasurementTime:      true,
	ExperimentCaptureGapPredict:    true,
	ExperimentCoastSupport:         true,
	ExperimentCoastTimeInflation:   true,
	ExperimentClassCoastBounds:     true,
	ExperimentReacquisitionGuard:   true,
	ExperimentOcclusionContinuity:  true,
	ExperimentContestedRejoin:      true,
	ExperimentTentativePriority:    true,
	ExperimentClassIdentity:        true,
	ExperimentContainmentClaim:     true,
	ExperimentOverlapEnd1:          true,
	ExperimentOverlapEnd3:          true,
	ExperimentOverlapEndBody:       true,
	ExperimentOverlapEndOlder:      true,
	ExperimentBirthGateBody:        true,
	ExperimentRobustBirthGate:      true,
	ExperimentArtefactBirthGate:    true,
	ExperimentArtefactAbsorb:       true,
	ExperimentFixedLagRTS:          true,
	ExperimentSolidBody:            true,

	ExperimentTwoPointVelocityInit:           true,
	ExperimentConsistentCovarianceCap:        true,
	ExperimentConsistentSpeedClamp:           true,
	ExperimentVelocityPriorInit75:            true,
	ExperimentVelocityPriorInit75Gated:       true,
	ExperimentVelocityPriorInit75GatedShadow: true,

	ExperimentRegionOverridesVolatileOnly: true,
	ExperimentRegionOverridesQuietOnly:    true,
	ExperimentRegionOverridesCellTercile:  true,
	ExperimentVolatileWindowCap1m:         true,
	ExperimentVolatileWindowCap2m:         true,

	ExperimentDwellPolicyT40Drift2m: true,
	ExperimentDwellPolicyT40Median:  true,

	ExperimentSolidBodyFaceHysteresis: true,
	ExperimentSolidBodyFaceConsider:   true,
	ExperimentSolidBodyCourseFaces:    true,
	ExperimentSolidBodyFullMembers:    true,

	ExperimentSolidBodyReferenceTranslation:     true,
	ExperimentSolidBodyRankOneMedoid:            true,
	ExperimentSolidBodyRankOneMedoidTight:       true,
	ExperimentSolidBodyCourseHeading:            true,
	ExperimentSolidBodyExtentPriorFloor:         true,
	ExperimentSolidBodyFacePlaneSpans:           true,
	ExperimentSolidBodyExtentGrowth:             true,
	ExperimentSolidBodyVehicleExtentFloor:       true,
	ExperimentSolidBodyEndFaceCentring:          true,
	ExperimentSolidBodyEndFaceCentringOpenPrior: true,
	ExperimentSolidBodyContainment:              true,
	ExperimentSolidBodyRectangleFit:             true,
	ExperimentSolidBodyRectangleHeading:         true,
	ExperimentSolidBodyRectangleSigmaWide:       true,
	ExperimentSolidBodyRectangleSigmaMid:        true,
	ExperimentSolidBodyRectangleCourseFusion:    true,
	ExperimentSolidBodyExtentState:              true,
	ExperimentSolidBodyCensoredExtent:           true,
	ExperimentSolidBodySpanBoundsBelief:         true,
	ExperimentSolidBodyHeadingFaceNoise:         true,
	ExperimentSolidBodyAnisotropicReferenceBias: true,
	ExperimentSolidBodyFaceState:                true,
	ExperimentSolidBodyExtentAccrual:            true,
	ExperimentSolidBodyExtentProfile:            true,
	ExperimentSolidBodyExtentProfileAnchored:    true,
	ExperimentSolidBodySharedOrientation:        true,
	ExperimentNearEdgeTrack:                     true,
	ExperimentNearEdgeTrackA1:                   true,
	ExperimentNearEdgeTrackCommonGate:           true,
	ExperimentSurfaceGround:                     true,
	ExperimentSurfaceGroundGlobal:               true,
	ExperimentSurfaceGround5m:                   true,
	ExperimentBoxGround:                         true,
	ExperimentBoxExtentSolidBody:                true,
	ExperimentBoxExtentSharedAxis:               true,
	ExperimentBoxExtentMeasuredLength:           true,
}

// KnownExperiments returns every accepted experiment name, sorted.
func KnownExperiments() []string {
	names := make([]string, 0, len(knownExperiments))
	for name := range knownExperiments {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}

// NormaliseExperiments validates names against the closed set and returns
// them sorted and de-duplicated, so the same selection always produces the
// same parameter hash whatever order it was written in. Blank entries are
// dropped; an unknown name is an error, never ignored, because a misspelt
// option would otherwise run as the baseline and be reported as the option.
func NormaliseExperiments(names []string) ([]string, error) {
	seen := map[string]bool{}
	out := []string{}
	for _, raw := range names {
		name := strings.TrimSpace(raw)
		if name == "" {
			continue
		}
		if !knownExperiments[name] {
			return nil, fmt.Errorf("unknown experiment %q (known: %s)", name, strings.Join(KnownExperiments(), ", "))
		}
		if !seen[name] {
			seen[name] = true
			out = append(out, name)
		}
	}
	sort.Strings(out)
	return out, nil
}

// ParseExperiments splits a comma-separated flag value and normalises it.
func ParseExperiments(flagValue string) ([]string, error) {
	if strings.TrimSpace(flagValue) == "" {
		return []string{}, nil
	}
	return NormaliseExperiments(strings.Split(flagValue, ","))
}

// backgroundExperiments are the experiments that act on the L3 background
// model alone; ApplyBackgroundExperiments is the only place they are applied.
var backgroundExperiments = map[string]bool{
	ExperimentNoRegionOverrides:           true,
	ExperimentRegionOverridesVolatileOnly: true,
	ExperimentRegionOverridesQuietOnly:    true,
	ExperimentRegionOverridesCellTercile:  true,
	ExperimentVolatileWindowCap1m:         true,
	ExperimentVolatileWindowCap2m:         true,
	ExperimentSupportFilter:               true,
	ExperimentSettlingHonest:              true,
	ExperimentSettlingRelative0075:        true,
}

// IsBackgroundExperiment reports whether an experiment acts on the L3
// background model alone, and so can run in a tool that has no tracker
// options to give it, such as lidar-bench.
func IsBackgroundExperiment(name string) bool {
	return backgroundExperiments[name]
}

// BackgroundExperiments returns the background experiments' names, sorted,
// for a tool that accepts only those to list them.
func BackgroundExperiments() []string {
	names := make([]string, 0, len(backgroundExperiments))
	for name := range backgroundExperiments {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}

// ValidateBackgroundExperiments refuses a selection that names more than one
// setting of the region overrides (no_region_overrides and the two scopes) or
// of the volatile window cap, or an option that the region overrides it is
// named with would leave with nothing to change, so a runner can refuse it
// before it reads a capture rather than after. Each refused selection would
// otherwise run as some other arm and be reported under these names.
func ValidateBackgroundExperiments(experiments []string) error {
	scopes := 0
	for _, name := range []string{ExperimentNoRegionOverrides, ExperimentRegionOverridesVolatileOnly, ExperimentRegionOverridesQuietOnly} {
		if hasExperiment(experiments, name) {
			scopes++
		}
	}
	if scopes > 1 {
		return fmt.Errorf("replay experiments %s, %s and %s are settings of one option; name one",
			ExperimentNoRegionOverrides, ExperimentRegionOverridesVolatileOnly, ExperimentRegionOverridesQuietOnly)
	}
	if hasExperiment(experiments, ExperimentNoRegionOverrides) && hasExperiment(experiments, ExperimentRegionOverridesCellTercile) {
		return fmt.Errorf("replay experiment %s chooses which overrides a cell runs at, and %s runs none, so it would change nothing; name one",
			ExperimentRegionOverridesCellTercile, ExperimentNoRegionOverrides)
	}
	if _, err := volatileWindowCapFor(experiments); err != nil {
		return err
	}
	for _, windowCap := range []string{ExperimentVolatileWindowCap1m, ExperimentVolatileWindowCap2m} {
		if !hasExperiment(experiments, windowCap) {
			continue
		}
		for _, scope := range []string{ExperimentNoRegionOverrides, ExperimentRegionOverridesQuietOnly} {
			if hasExperiment(experiments, scope) {
				return fmt.Errorf("replay experiment %s serves no cell a volatile override, so %s would bound nothing; name one",
					scope, windowCap)
			}
		}
	}
	return nil
}

// volatileWindowCapFor reads the volatile window cap in metres from its two
// settings, refusing both together; zero, off, when neither is named.
func volatileWindowCapFor(experiments []string) (float64, error) {
	oneMetre := hasExperiment(experiments, ExperimentVolatileWindowCap1m)
	twoMetres := hasExperiment(experiments, ExperimentVolatileWindowCap2m)
	switch {
	case oneMetre && twoMetres:
		return 0, fmt.Errorf("replay experiments %s and %s are two settings of one option; name one",
			ExperimentVolatileWindowCap1m, ExperimentVolatileWindowCap2m)
	case oneMetre:
		return 1, nil
	case twoMetres:
		return 2, nil
	}
	return 0, nil
}

// dwellPolicySettings are the dwell policy's named settings: its T and the
// stationary clock's drift rule. They are one option, so a replay names at
// most one.
var dwellPolicySettings = []struct {
	name       string
	after      time.Duration
	stationary l5tracks.StationaryRule
}{
	{ExperimentDwellPolicy, pipeline.DwellAbsorbAfter, l5tracks.StationaryRule{}},
	{ExperimentDwellPolicyT40, 40 * time.Second, l5tracks.StationaryRule{}},
	{ExperimentDwellPolicyT60, 60 * time.Second, l5tracks.StationaryRule{}},
	{ExperimentDwellPolicyT40Drift2m, 40 * time.Second, l5tracks.StationaryRule{DriftMetres: 2}},
	{ExperimentDwellPolicyT40Median, 40 * time.Second, l5tracks.StationaryRule{Anchor: l5tracks.StationaryAnchorMedian}},
}

// dwellPolicyFor builds the dwell policy the named experiments ask for: nil,
// the default, for none of its settings; the 20 s policy for dwell_policy;
// 40 s or 60 s for its two longer clocks; and the 40 s clock with a 2 m drift
// tolerance or a running-median anchor for the two drift rules. Naming two
// is refused rather than resolved, because either choice would run an arm
// that is not the one reported.
func dwellPolicyFor(experiments []string) (*pipeline.DwellPolicy, error) {
	var policy *pipeline.DwellPolicy
	for _, s := range dwellPolicySettings {
		if !hasExperiment(experiments, s.name) {
			continue
		}
		if policy != nil {
			names := make([]string, len(dwellPolicySettings))
			for i, setting := range dwellPolicySettings {
				names[i] = setting.name
			}
			return nil, fmt.Errorf("replay experiments %s are settings of one option; name one",
				strings.Join(names, ", "))
		}
		if err := s.stationary.Validate(); err != nil {
			return nil, fmt.Errorf("replay experiment %s: %w", s.name, err)
		}
		policy = &pipeline.DwellPolicy{AbsorbAfter: s.after, Stationary: s.stationary}
	}
	return policy, nil
}

// ApplyBackgroundExperiments switches the named L3 experiments on in a
// background manager before its first frame. Names that are not background
// experiments are ignored here; the caller decides whether they are allowed.
func ApplyBackgroundExperiments(bgMgr *l3grid.BackgroundManager, experiments []string) error {
	if err := ValidateBackgroundExperiments(experiments); err != nil {
		return err
	}
	if hasExperiment(experiments, ExperimentNoRegionOverrides) {
		if err := bgMgr.SetDisableRegionOverrides(true); err != nil {
			return fmt.Errorf("apply %s: %w", ExperimentNoRegionOverrides, err)
		}
	}
	for name, scope := range map[string]l3grid.RegionOverrideScope{
		ExperimentRegionOverridesVolatileOnly: l3grid.RegionOverrideScopeVolatile,
		ExperimentRegionOverridesQuietOnly:    l3grid.RegionOverrideScopeQuiet,
	} {
		if hasExperiment(experiments, name) {
			if err := bgMgr.SetRegionOverrideScope(scope); err != nil {
				return fmt.Errorf("apply %s: %w", name, err)
			}
		}
	}
	if hasExperiment(experiments, ExperimentRegionOverridesCellTercile) {
		if err := bgMgr.SetRegionOverridesByCellTercile(true); err != nil {
			return fmt.Errorf("apply %s: %w", ExperimentRegionOverridesCellTercile, err)
		}
	}
	windowCap, err := volatileWindowCapFor(experiments)
	if err != nil {
		return err
	}
	for _, name := range []string{ExperimentVolatileWindowCap1m, ExperimentVolatileWindowCap2m} {
		// At most one is named, validated above.
		if hasExperiment(experiments, name) {
			if err := bgMgr.SetVolatileWindowCapMetres(windowCap); err != nil {
				return fmt.Errorf("apply %s: %w", name, err)
			}
		}
	}
	if hasExperiment(experiments, ExperimentSupportFilter) {
		params := l3grid.DefaultSupportFilterParams()
		if err := bgMgr.SetSupportFilter(&params); err != nil {
			return fmt.Errorf("apply %s: %w", ExperimentSupportFilter, err)
		}
	}
	if hasExperiment(experiments, ExperimentSettlingHonest) {
		if err := bgMgr.SetSettlingHonestFirstCheck(true); err != nil {
			return fmt.Errorf("apply %s: %w", ExperimentSettlingHonest, err)
		}
	}
	if hasExperiment(experiments, ExperimentSettlingRelative0075) {
		if err := bgMgr.SetSettlingRelativeSpreadRatio(0.075); err != nil {
			return fmt.Errorf("apply %s: %w", ExperimentSettlingRelative0075, err)
		}
	}
	return nil
}

// fragmentJoinTrackMembershipRefusal refuses fragment_join_track_membership
// with a tuning file whose fragment join is absent or off: the option widens
// the join's footprints, so without the join it would run as the control and
// be reported as the option.
func fragmentJoinTrackMembershipRefusal(experiments []string, join *config.L4FragmentJoin) error {
	if !hasExperiment(experiments, ExperimentFragmentJoinTrackMembership) || (join != nil && join.Enabled) {
		return nil
	}
	return fmt.Errorf("replay experiment %s widens the fragment join's footprints, and l4.dbscan_xy_v1.fragment_join is not enabled; use a parameter set that enables it, such as config/experiments/motion-fragment-join.json",
		ExperimentFragmentJoinTrackMembership)
}

func hasExperiment(experiments []string, name string) bool {
	for _, e := range experiments {
		if e == name {
			return true
		}
	}
	return false
}

// experimentsHashSuffix is appended to the marshalled tuning config before it
// is hashed. Empty for no experiments, so existing parameter hashes stand.
func experimentsHashSuffix(experiments []string) []byte {
	if len(experiments) == 0 {
		return nil
	}
	return []byte("\nexperiments:" + strings.Join(experiments, ","))
}
