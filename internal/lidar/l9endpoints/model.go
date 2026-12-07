// Package visualiser provides gRPC streaming of LiDAR perception data.
// This file defines the canonical internal model that drives all outputs.
package l9endpoints

import (
	"sync/atomic"
	"time"
)

// FrameBundle is the canonical internal model for a single frame of LiDAR data.
// Both the LidarView adapter and gRPC publisher consume this model.
type FrameBundle struct {
	// Metadata
	FrameID         uint64
	TimestampNanos  int64
	SensorID        string
	CoordinateFrame CoordinateFrameInfo

	// Point cloud (optional)
	PointCloud *PointCloudFrame

	// Perception outputs
	Clusters *ClusterSet
	Tracks   *TrackSet

	// Debug overlays (optional)
	Debug *DebugOverlaySet

	// Playback info (for replay)
	PlaybackInfo *PlaybackInfo

	// Split streaming support (M3.5)
	FrameType     FrameType
	Background    *BackgroundSnapshot
	BackgroundSeq uint64

	// fullCloud marks a frame the adapter built in full-frames mode: its
	// cloud holds background as well as foreground on purpose, so the
	// publisher must not strip it, and records the split-streaming form
	// instead (foreground only, or recordEmpty's empty frame) unless
	// recordFull says the replay records full frames. Never set on a
	// replayed VRLOG frame, and never serialised.
	fullCloud bool
	// recordEmpty marks a full-frames bundle that split streaming would have
	// published as FrameTypeEmpty with no points.
	recordEmpty bool
	// recordFull marks a full-frames bundle from a replay started with full
	// frames: it is recorded as published, background and all.
	recordFull bool
}

// CoordinateFrameInfo describes the coordinate frame of the data.
type CoordinateFrameInfo struct {
	FrameID        string  // e.g., "site/hesai-01"
	ReferenceFrame string  // e.g., "ENU" or "sensor"
	OriginLat      float64 // optional, for georeferencing
	OriginLon      float64
	OriginAlt      float64
	RotationDeg    float32 // rotation of X-axis from East
}

// PointCloudFrame contains point cloud data for a frame.
// For efficient memory management in broadcast scenarios, PointCloudFrame
// uses reference counting. Call Retain() before sharing and Release()
// when done. Slices are returned to sync.Pool when refCount reaches zero.
type PointCloudFrame struct {
	FrameID        uint64
	TimestampNanos int64
	SensorID       string

	// Point data (parallel arrays)
	X              []float32
	Y              []float32
	Z              []float32
	Intensity      []uint8
	Classification []uint8 // 0=background, 1=foreground, 2=ground

	// Decimation info
	DecimationMode  DecimationMode
	DecimationRatio float32
	PointCount      int

	// Return identity, optional: what makes a point citable by a label
	// independently of this run. Empty when any return of the frame lacked
	// a packet key (synthetic and legacy sources), and absent from VRLOGs
	// recorded before it existed. Check HasReturnIdentity before use.
	//
	// PacketKeys lists every packet that contributed a return to the frame,
	// emitted or not, in first-seen order (see parse.PacketKey). ReturnRefs,
	// parallel to X/Y/Z, holds each point's return number within that table:
	// packet_index × ReturnBlocks × ReturnChannels + block × ReturnChannels +
	// (channel − 1). [ReturnStart, ReturnEnd) bounds every return of the
	// frame, emitted or not. Decimation keeps ReturnRefs aligned with the
	// points it keeps; the table and the range describe the whole frame and
	// do not change.
	PacketKeys     []uint64
	ReturnRefs     []uint32
	ReturnStart    uint32
	ReturnEnd      uint32
	ReturnModel    string
	ReturnBlocks   int
	ReturnChannels int

	// Reference counting for safe pool reuse in broadcast scenarios (M7).
	// When a frame is broadcast to multiple clients, each consumer calls
	// Retain() before use and Release() after conversion. Slices are
	// returned to the pool only when refCount reaches zero.
	refCount atomic.Int32
}

// Retain increments the reference count.
// Call this before sharing the frame with another consumer.
func (pc *PointCloudFrame) Retain() {
	if pc == nil {
		return
	}
	pc.refCount.Add(1)
}

// HasReturnIdentity reports whether the frame names its points' returns: a
// layout, a packet table, a non-empty frame range inside it, and one return
// number per point. A frame without it can be displayed but not cited.
func (pc *PointCloudFrame) HasReturnIdentity() bool {
	if pc == nil || len(pc.PacketKeys) == 0 || pc.ReturnModel == "" ||
		pc.ReturnBlocks < 1 || pc.ReturnChannels < 1 || len(pc.ReturnRefs) != len(pc.X) {
		return false
	}
	limit := uint64(len(pc.PacketKeys)) * uint64(pc.ReturnBlocks) * uint64(pc.ReturnChannels)
	return pc.ReturnStart < pc.ReturnEnd && uint64(pc.ReturnEnd) <= limit
}

// clearReturnIdentity drops the identity. ReturnRefs is left to the garbage
// collector rather than pooled: only Release knows no one else holds it.
func (pc *PointCloudFrame) clearReturnIdentity() {
	pc.PacketKeys, pc.ReturnRefs = nil, nil
	pc.ReturnStart, pc.ReturnEnd = 0, 0
	pc.ReturnModel, pc.ReturnBlocks, pc.ReturnChannels = "", 0, 0
}

// RefCount returns the current reference count (for testing/debugging).
func (pc *PointCloudFrame) RefCount() int32 {
	if pc == nil {
		return 0
	}
	return pc.refCount.Load()
}

// DecimationMode specifies how points were decimated.
type DecimationMode int

const (
	DecimationNone           DecimationMode = 0
	DecimationUniform        DecimationMode = 1
	DecimationVoxel          DecimationMode = 2
	DecimationForegroundOnly DecimationMode = 3
)

// FrameType specifies the type of frame being streamed.
type FrameType int

const (
	FrameTypeFull       FrameType = 0 // Legacy: all points
	FrameTypeForeground FrameType = 1 // Foreground + clusters + tracks only
	FrameTypeBackground FrameType = 2 // Background snapshot
	FrameTypeDelta      FrameType = 3 // Future: incremental update
	FrameTypeEmpty      FrameType = 4 // Placeholder: no foreground objects detected
)

// BackgroundSnapshot contains a settled background point cloud.
type BackgroundSnapshot struct {
	SequenceNumber uint64    // Increments on grid reset
	TimestampNanos int64     // When snapshot was taken
	X              []float32 // Background point X coordinates
	Y              []float32 // Background point Y coordinates
	Z              []float32 // Background point Z coordinates
	Confidence     []uint32  // TimesSeenCount per point
	GridMetadata   GridMetadata
}

// GridMetadata describes the background grid structure.
type GridMetadata struct {
	Rings            int       // Number of laser rings
	AzimuthBins      int       // Number of azimuth bins
	RingElevations   []float32 // Elevation angle per ring (degrees)
	SettlingComplete bool      // True when warmup is done
}

// ClusterSet contains all clusters detected in a frame.
type ClusterSet struct {
	FrameID        uint64
	TimestampNanos int64
	Clusters       []Cluster
	Method         ClusteringMethod
}

// ClusteringMethod specifies the clustering algorithm used.
type ClusteringMethod int

const (
	ClusteringDBSCAN              ClusteringMethod = 0
	ClusteringConnectedComponents ClusteringMethod = 1
)

// Cluster represents a detected foreground object.
type Cluster struct {
	ClusterID      int64
	SensorID       string
	TimestampNanos int64

	// Centroid in world frame
	CentroidX float32
	CentroidY float32
	CentroidZ float32

	// Axis-aligned bounding box
	AABBLength float32
	AABBWidth  float32
	AABBHeight float32

	// Oriented bounding box (if computed)
	OBB *OrientedBoundingBox

	// Features
	PointsCount   int
	HeightP95     float32
	IntensityMean float32

	// Sample points for debug rendering
	SamplePoints []float32 // xyz interleaved
}

// OrientedBoundingBox represents a 7-DOF (7 Degrees of Freedom) 3D bounding box.
// This format conforms to the AV industry standard specification.
// See: docs/lidar/future/av-lidar-integration-plan.md for BoundingBox7DOF spec.
//
// 7-DOF parameters:
//   - CenterX/Y/Z: Centre position (metres, world frame)
//   - Length: Box extent along heading direction (metres)
//   - Width: Box extent perpendicular to heading (metres)
//   - Height: Box extent along Z-axis (metres)
//   - HeadingRad: Yaw angle around Z-axis (radians, [-π, π])
type OrientedBoundingBox struct {
	CenterX    float32 // metres, world frame
	CenterY    float32 // metres, world frame
	CenterZ    float32 // metres, world frame
	Length     float32 // metres, along heading direction
	Width      float32 // metres, perpendicular to heading
	Height     float32 // metres, Z extent
	HeadingRad float32 // radians, rotation around Z-axis, [-π, π]
}

// TrackSet contains all tracks for a frame.
type TrackSet struct {
	FrameID        uint64
	TimestampNanos int64
	Tracks         []Track
	Trails         []TrackTrail
}

// BumperMotion holds the support and body kinematics of the optional bumper
// estimate. A present unsupported estimate leaves the legacy state available.
type BumperMotion struct {
	Supported, Stopped     bool
	SpeedMps, RangeRateMps float32
	BodyX, BodyY           float32
}

// Track represents a tracked object.
type Track struct {
	TrackID  string
	SensorID string

	// Lifecycle
	State            TrackState
	Hits             int
	Misses           int
	ObservationCount int

	// Timestamps
	FirstSeenNanos int64
	LastSeenNanos  int64

	// Current position (world frame)
	X float32
	Y float32
	Z float32

	// Current velocity (world frame)
	VX float32
	VY float32
	VZ float32

	// Derived kinematics
	SpeedMps     float32
	HeadingRad   float32
	BumperMotion *BumperMotion

	// Uncertainty (optional, row-major 4x4)
	Covariance4x4 []float32

	// Bounding box dimensions (per-frame cluster OBB from DBSCAN)
	BBoxLength     float32 // Per-frame cluster length (metres, along heading)
	BBoxWidth      float32 // Per-frame cluster width (metres, perpendicular to heading)
	BBoxHeight     float32 // Per-frame cluster height (metres, Z extent)
	BBoxHeadingRad float32
	// BBoxCenterX and BBoxCenterY are the box's centre when the tracker's box
	// model drew it (BBoxCenterValid): the box that holds the cluster's
	// points, centred off the tracked position. Otherwise the box is the
	// legacy per-frame OBB, drawn at (X, Y).
	BBoxCenterX     float32
	BBoxCenterY     float32
	BBoxCenterValid bool

	// Features
	HeightP95Max     float32
	IntensityMeanAvg float32
	AvgSpeedMps      float32
	MaxSpeedMps      float32

	// Classification
	ObjectClass     string
	ClassConfidence float32

	// Quality metrics
	TrackLengthMetres float32
	TrackDurationSecs float32
	OcclusionCount    int
	Confidence        float32
	OcclusionState    OcclusionState
	MotionModel       MotionModel

	// Rendering hints
	Alpha         float32 // Opacity [0,1]; 1.0 = fully visible, used for fade-out
	HeadingSource int     // Source of heading: 0=PCA, 1=velocity, 2=displacement, 3=locked
}

// TrackState represents the lifecycle state of a track.
type TrackState int

const (
	TrackStateUnknown   TrackState = 0
	TrackStateTentative TrackState = 1
	TrackStateConfirmed TrackState = 2
	TrackStateDeleted   TrackState = 3
)

// OcclusionState represents the occlusion state of a track.
type OcclusionState int

const (
	OcclusionNone    OcclusionState = 0
	OcclusionPartial OcclusionState = 1
	OcclusionFull    OcclusionState = 2
)

// MotionModel represents the motion model used for tracking.
type MotionModel int

const (
	MotionModelCV MotionModel = 0 // constant velocity
	MotionModelCA MotionModel = 1 // constant acceleration
)

// TrackTrail contains historical positions for trail rendering.
type TrackTrail struct {
	TrackID string
	Points  []TrackPoint
}

// TrackPoint is a single point in a track trail.
type TrackPoint struct {
	Z                   float32
	Support             string
	EstimateStage       string
	ReferenceAnchor     string
	RevisionID          string
	SourceID            string
	X                   float32
	Y                   float32
	TimestampNanos      int64
	FrameTimestampNanos int64
}

// DebugOverlaySet contains debug artifacts for visualisation.
type DebugOverlaySet struct {
	FrameID        uint64
	TimestampNanos int64

	AssociationCandidates []AssociationCandidate
	GatingEllipses        []GatingEllipse
	Residuals             []InnovationResidual
	Predictions           []StatePrediction
}

// AssociationCandidate represents a cluster-track association candidate.
type AssociationCandidate struct {
	ClusterID int64
	TrackID   string
	Distance  float32 // Mahalanobis distance
	Accepted  bool
}

// GatingEllipse represents a Mahalanobis gating threshold.
type GatingEllipse struct {
	TrackID     string
	CenterX     float32
	CenterY     float32
	SemiMajor   float32
	SemiMinor   float32
	RotationRad float32
}

// InnovationResidual represents a Kalman filter innovation.
type InnovationResidual struct {
	TrackID           string
	PredictedX        float32
	PredictedY        float32
	MeasuredX         float32
	MeasuredY         float32
	ResidualMagnitude float32
}

// StatePrediction represents a predicted track state.
type StatePrediction struct {
	TrackID string
	X       float32
	Y       float32
	VX      float32
	VY      float32
}

// PlaybackInfo contains playback metadata for replay mode.
type PlaybackInfo struct {
	RecordingPath         string
	RecordingHeaderSHA256 string
	LogStartNs            int64
	LogEndNs              int64
	PlaybackRate          float32
	Paused                bool
	CurrentFrameIndex     uint64 // 0-based index in log
	TotalFrames           uint64
	Seekable              bool   // true when seek/step is supported (e.g. .vrlog replay)
	ReplayEpoch           uint64 // monotonically increasing; bumped on each new replay load

	// SourceMode names what is driving the pipeline, as the canonical token
	// ("live", "pcap", "pcap_analysis", "vrlog"). Empty means unknown, which
	// maps to SOURCE_MODE_UNSPECIFIED on the wire rather than inventing a source.
	SourceMode string
	Recording  bool

	// Settling reports that the background grid has not settled yet, so the
	// scene renders empty through no fault of the sensor.
	Settling            bool
	SettlingElapsedSecs float32
	// SensorSilent reports live input with no packets arriving.
	SensorSilent bool
}

// NewFrameBundle creates a new FrameBundle with the given metadata.
func NewFrameBundle(frameID uint64, sensorID string, timestamp time.Time) *FrameBundle {
	return &FrameBundle{
		FrameID:        frameID,
		TimestampNanos: timestamp.UnixNano(),
		SensorID:       sensorID,
		CoordinateFrame: CoordinateFrameInfo{
			FrameID:        "site/" + sensorID,
			ReferenceFrame: "ENU",
		},
	}
}
