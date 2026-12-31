// Package scene produces static, browser-servable JSON views of a recorded
// VRLOG. The recorded VRLOG stays the source of truth for what a run analysed;
// a scene export is a derived, lossy-by-selection view of it, regenerable at
// any time from the source.
//
// The export is deliberately not a VRLOG variant. The replayer builds chunk
// paths with fmt.Sprintf("chunk_%04d.pb", …), so a renamed or recompressed
// chunk would not be found by it; rather than bend that, an export is its own
// artefact in its own directory and makes no claim to be readable by
// vrlog-analyse or the replayer.
package scene

import "github.com/banshee-data/velocity.report/internal/lidar/followingreview"

// FormatVersion is the scene export schema version. Bump when the on-disk
// layout changes in a way an existing player cannot read.
const FormatVersion = 1

// Kind identifies what a given export carries.
type Kind string

const (
	// KindTracks carries tracked objects only: no point cloud at all. Gait and
	// body shape live in point clouds; they are absent here by construction.
	KindTracks Kind = "tracks"
	// KindClip carries foreground points plus tracks for a short window.
	KindClip Kind = "clip"
	// KindBackground carries a single static point cloud for spatial context.
	KindBackground Kind = "background"
)

// Header is written to header.json at the root of an export directory.
type Header struct {
	Version int    `json:"version"`
	Export  Kind   `json:"export"`
	Site    string `json:"site,omitempty"`
	Title   string `json:"title,omitempty"`

	SensorID   string `json:"sensor_id"`
	FrameCount int    `json:"frame_count"`

	// StartNs is the absolute capture time of the first retained frame, as a
	// decimal string. Nanosecond timestamps exceed Number.MAX_SAFE_INTEGER
	// (9.0e15), so a JSON number would silently lose about 200 ns of precision
	// in a browser. Per-frame times are microsecond offsets from this instant.
	StartNs     string  `json:"start_ns"`
	DurationSec float64 `json:"duration_sec"`

	// FrameStride is the retention interval over source frames: 2 means every
	// second source frame was kept. It is NOT a frame rate. A Pandar40P frame
	// is one sensor rotation, and rotation rate varies within a capture, so
	// playback must be driven by the recorded timestamps rather than by any
	// interval inferred from this value.
	FrameStride int               `json:"frame_stride"`
	WholeTracks *WholeTrackWindow `json:"whole_tracks,omitempty"`

	// DroppedNonMonotonic counts source frames discarded because their
	// timestamp did not advance past the previous retained frame.
	DroppedNonMonotonic int `json:"dropped_non_monotonic,omitempty"`

	ChunkEncoding string `json:"chunk_encoding"`

	// ChunkSeconds is the target span of one chunk file. Actual spans vary,
	// because a chunk closes on the first frame past the target and a dense
	// scene can close one early on the frame ceiling. index.json carries the
	// real bounds; this is the intent, not a guarantee.
	ChunkSeconds float64 `json:"chunk_seconds"`

	CoordinateFrame CoordinateFrame `json:"coordinate_frame"`

	// Provenance. SourceVRLOGSHA256 hashes the source header.json + index.bin
	// so an export can always be traced back to the run that produced it.
	SourceVRLOGSHA256 string `json:"source_vrlog_sha256,omitempty"`
	TuningHash        string `json:"tuning_hash,omitempty"`
	BuildVersion      string `json:"build_version,omitempty"`
	BuildGitSHA       string `json:"build_git_sha,omitempty"`
	GeneratedAt       string `json:"generated_at"`

	// Units, CoordinateRoundingM and Evidence carry the context a reader
	// needs to interpret the file without this package or a web page: what
	// every quantity is measured in, the quantum positions and lengths are
	// rounded to, and how each layer is known.
	Units               Units    `json:"units"`
	CoordinateRoundingM float64  `json:"coordinate_rounding_m"`
	Evidence            Evidence `json:"evidence"`

	// TrailEstimator names the estimate each track's x, y, vx and vy are, as
	// the persisted estimates name theirs: the estimator, then the stage.
	// "cv_kf_v1/online" is the filter's own posterior, the trail of every
	// export before the field existed; "cv_kf_v1+rts_fixed_assignment_v1/final"
	// is the whole-track smoother's (trail.go). Everything else a track
	// carries is the tracker's own whichever it is.
	TrailEstimator string `json:"trail_estimator,omitempty"`
	// TrailSmoothing accounts for a smoothed trail: what the smoother
	// released, by stage, and how many track frames it reached.
	TrailSmoothing *TrailSmoothingSummary `json:"trail_smoothing,omitempty"`
	Following      *FollowingProvenance   `json:"following,omitempty"`
}

// FollowingProvenance binds optional estimated distances to their exact paired
// recording and analysis. These values are review evidence, not physical truth.
type FollowingProvenance struct {
	EvidenceSHA256 string                       `json:"evidence_sha256"`
	CalibrationID  string                       `json:"calibration_id"`
	AnalysisBuild  string                       `json:"analysis_build_git_sha"`
	MethodID       string                       `json:"method_id"`
	Status         string                       `json:"status"`
	Summary        *FollowingSummary            `json:"summary,omitempty"`
	ReviewScope    *followingreview.ReviewScope `json:"review_scope,omitempty"`
}

type FollowingSummary struct {
	Population     string         `json:"population"`
	Tracks         int            `json:"tracks"`
	WithoutTimeGap int            `json:"without_time_gap"`
	Histogram      []FollowingBin `json:"histogram"`
}

type FollowingBin struct {
	Label string `json:"label"`
	Count int    `json:"count"`
}

type FollowingJSON struct {
	Leader          string       `json:"leader_id,omitempty"`
	Bucket          string       `json:"bucket"`
	GapM            *float64     `json:"gap_m,omitempty"`
	TimeGapS        *float64     `json:"net_time_gap_s,omitempty"`
	DRAC            *float64     `json:"experimental_drac_mps2,omitempty"`
	DRACStatus      string       `json:"drac_status,omitempty"`
	FollowerSpeed   *float64     `json:"follower_speed_mps,omitempty"`
	LeaderSpeed     *float64     `json:"leader_speed_mps,omitempty"`
	MinimumTimeGapS *float64     `json:"track_minimum_time_gap_s,omitempty"`
	GapPath         [][2]float64 `json:"projected_gap_xy,omitempty"`
}

// CoordinateFrame is the spatial reference, minus any georeferencing origin.
// Origin latitude and longitude are deliberately not carried into a published
// export. ReferenceFrame is the axis convention the recorder declares: right-
// handed with Z up. Until a capture has an accepted registration, X and Y are
// the sensor's own axes (X right, Y forward), not a measured east and north.
type CoordinateFrame struct {
	FrameID        string `json:"frame_id"`
	ReferenceFrame string `json:"reference_frame"`
}

// Units names the unit of each kind of quantity a file carries.
type Units struct {
	Length string `json:"length"`
	Speed  string `json:"speed,omitempty"`
	Angle  string `json:"angle,omitempty"`
}

// Evidence says how each layer of a file is known, in the evidence vocabulary
// of the physical reference records (internal/lidar/annotation/physical.go):
// observed means the sensor returned it; inferred means it follows from
// returns by a stated step, such as a grid cell's average range or a
// tracker's estimate. A layer the file does not carry is left empty.
type Evidence struct {
	Points  string `json:"points,omitempty"`
	Tracks  string `json:"tracks,omitempty"`
	GroundZ string `json:"ground_z,omitempty"`
}

// Evidence statuses a scene export uses.
const (
	EvidenceObserved = "observed"
	EvidenceInferred = "inferred"
)

// Interval bounds an acquisition. Times are decimal nanosecond strings for the
// reason Header.StartNs gives.
type Interval struct {
	StartNs string `json:"start_ns"`
	EndNs   string `json:"end_ns"`
}

// CoordinateRoundingM is the quantum every exported position and length is
// rounded to (round2). It is a storage quantum, not a positional uncertainty.
const CoordinateRoundingM = 0.01

// exportUnits are the units of every scene export: metres, metres per second
// and radians, as the pipeline measures them.
var exportUnits = Units{Length: "m", Speed: "m/s", Angle: "rad"}

// ChunkIndex is written to index.json. Chunk start timestamps let a player
// binary-search to a chunk without fetching any frame data.
type ChunkIndex struct {
	Version int          `json:"version"`
	Chunks  []ChunkEntry `json:"chunks"`
}

// ChunkEntry describes one chunk file's time span and frame count. Times are
// microsecond offsets from the part start, matching Frame.TimeUs.
type ChunkEntry struct {
	ID      int   `json:"c"`
	Frames  int   `json:"n"`
	StartUs int64 `json:"t0"`
	EndUs   int64 `json:"t1"`
}

// Frame is one NDJSON line: a single retained frame.
//
// Field names are short on purpose. At three tracks per frame over thousands
// of frames, key names are a material share of the payload.
type Frame struct {
	Frame uint64 `json:"f"`
	// TimeUs is microseconds since the part's first retained frame. Relative
	// microseconds stay well inside Number.MAX_SAFE_INTEGER, are exact in a
	// browser, and are far finer than the ~100 ms rotation interval they
	// describe. Absolute capture time is Header.StartNs plus this offset.
	TimeUs int64        `json:"t"`
	Tracks []TrackJSON  `json:"tr,omitempty"`
	Points [][4]float64 `json:"p,omitempty"`
}

// TrackJSON is the viewer-facing projection of l9endpoints.Track. It carries
// what a renderer needs and nothing else; covariance, lifecycle counters and
// internal quality metrics are dropped. X, Y, VX and VY are the estimate
// Header.TrailEstimator names.
type TrackJSON struct {
	Following *FollowingJSON `json:"following,omitempty"`
	ID        string         `json:"id"`
	X         float64        `json:"x"`
	Y         float64        `json:"y"`
	// Z is the base of the box, not its centre: the box spans Z to Z+Height.
	Z     float64 `json:"z"`
	VX    float64 `json:"vx"`
	VY    float64 `json:"vy"`
	Speed float64 `json:"spd"`
	// SpeedSource is present when the bumper estimator attempted this track.
	SpeedSource string `json:"speed_source,omitempty"`
	// SpeedSampled distinguishes a sampled tracker fallback rounded to zero
	// from an uninitialised velocity when the running peak has been removed.
	SpeedSampled bool     `json:"speed_sampled,omitempty"`
	RangeRateMps *float64 `json:"range_rate_mps,omitempty"`
	// MaxSpeed is the track's peak so far, not this frame's. The pipeline
	// carries it as a running maximum, so a label built from it shows what the
	// object has done up to the moment on screen rather than an instant that
	// may already have passed.
	MaxSpeed float64 `json:"mspd,omitempty"`
	// Coasted marks a prediction after a missed observation. The box and
	// trail still render, and speed charts can end before the predicted tail.
	Coasted bool `json:"coasted,omitempty"`
	// Support is explicit on exports checked against the filter record.
	Support string  `json:"support,omitempty"`
	Heading float64 `json:"hdg"`
	Length  float64 `json:"l"`
	Width   float64 `json:"w"`
	Height  float64 `json:"h"`
	BoxYaw  float64 `json:"bh"`
	// BoxX and BoxY are the drawn box's centre when the tracker's box model
	// published one, which is not the tracked position; absent, the box is
	// drawn at (X, Y).
	BoxX  *float64 `json:"bx,omitempty"`
	BoxY  *float64 `json:"by,omitempty"`
	Class string   `json:"c,omitempty"`
	Conf  float64  `json:"cf,omitempty"`
}

// Manifest composes several exported parts into one logical timeline. It
// describes composition only: duration, frame count and time bounds are read
// from each part's own header, so the manifest cannot drift from its data.
type Manifest struct {
	Version int            `json:"version"`
	Site    ManifestSite   `json:"site"`
	Parts   []ManifestPart `json:"parts"`
}

// ManifestSite names the scene for display.
type ManifestSite struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

// ManifestPart points at one exported part directory.
type ManifestPart struct {
	URL          string  `json:"url"`
	StartSeconds float64 `json:"start_seconds"`
	Background   string  `json:"background,omitempty"`
}

// BackgroundExport is the static scene: one settled snapshot of the street with
// nothing moving in it. Written as a single file rather than chunks, because a
// viewer fetches it once and keeps it.
//
// Each point is one settled background cell: the cell's average range, placed
// at the cell's azimuth bin and ring elevation in CoordinateFrame and thinned to
// VoxelMetres. A point is inferred from the cell's repeated returns, not a
// single return, and Evidence says so. The points are measured spatial data
// about the street within AcquiredInterval, not a survey, plan or
// specification, and a feature the sensor did not see is not asserted absent
// (docs/geometry-priors-data-purpose.md). GeneratedAt is when the export was
// written; the snapshot's own timestamp is the replay's clock, not the
// capture's, and is not used. No positional uncertainty or coverage figure is
// recorded yet.
type BackgroundExport struct {
	Version int    `json:"version"`
	Site    string `json:"site,omitempty"`
	Title   string `json:"title,omitempty"`

	// VoxelMetres is the downsampling grid applied before export. Background is
	// for viewing rather than measuring from, so it is thinned harder than a
	// clip.
	VoxelMetres float64 `json:"voxel_metres"`
	PointCount  int     `json:"point_count"`

	SensorID        string          `json:"sensor_id,omitempty"`
	CoordinateFrame CoordinateFrame `json:"coordinate_frame"`
	Units           Units           `json:"units"`
	// CoordinateRoundingM is the quantum each coordinate is rounded to.
	CoordinateRoundingM float64 `json:"coordinate_rounding_m"`
	// AzimuthBinDeg and Rings describe the grid the cells were binned on. A
	// point sits at its cell's lower azimuth edge, so its bearing is quantised
	// to AzimuthBinDeg, and its elevation is its ring's nominal angle.
	AzimuthBinDeg float64  `json:"azimuth_bin_deg,omitempty"`
	Rings         int      `json:"rings,omitempty"`
	Evidence      Evidence `json:"evidence"`

	// AcquiredInterval is the source recording's capture interval: the cells'
	// returns were gathered within it, whether the grid settled during the
	// replay or in a settling pass over the capture first. Omitted when the
	// recording names no interval.
	AcquiredInterval *Interval `json:"acquired_interval,omitempty"`

	// Bounds let a viewer frame the scene before decoding every point.
	MinX float64 `json:"min_x"`
	MaxX float64 `json:"max_x"`
	MinY float64 `json:"min_y"`
	MaxY float64 `json:"max_y"`
	MinZ float64 `json:"min_z"`
	MaxZ float64 `json:"max_z"`

	// GroundZ is the estimated road surface, taken as a low percentile of Z so
	// a stray return under the sensor does not drag it down.
	GroundZ float64 `json:"ground_z"`

	SourceVRLOGSHA256 string `json:"source_vrlog_sha256,omitempty"`
	TuningHash        string `json:"tuning_hash,omitempty"`
	BuildVersion      string `json:"build_version,omitempty"`
	BuildGitSHA       string `json:"build_git_sha,omitempty"`
	GeneratedAt       string `json:"generated_at"`

	// Points are [x, y, z, times seen], positions rounded to 2 dp like every
	// other export. Times seen is the cell's running count of returns that
	// matched its background, drawn down towards a floor by foreground
	// returns; a viewer uses it where a clip uses intensity.
	Points [][4]float64 `json:"points"`
}

// TimelineSummary annotates a scene's timeline so a viewer can show where
// something is happening without decoding every chunk first.
type TimelineSummary struct {
	Version       int                  `json:"version"`
	BucketSeconds float64              `json:"bucket_seconds"`
	DurationSec   float64              `json:"duration_sec"`
	Buckets       []TimelineBucket     `json:"buckets"`
	VehicleSpeed  *VehicleSpeedSummary `json:"vehicle_speed,omitempty"`

	// Peaks across the whole scene, so a viewer can scale its axes without a
	// second pass.
	MaxTotal float64 `json:"max_total"`
	MaxSpeed float64 `json:"max_speed"`

	// ReplayVehiclePeaksMPS contains one peak per part-local track recorded
	// as a motor vehicle. Bumper-enabled tracks use native observed rotations
	// in the selected capture range, including rotations hidden by stride.
	ReplayVehiclePeaksMPS    map[string]float64 `json:"replay_vehicle_peaks_mps,omitempty"`
	ReplayVehiclePeakSources map[string]string  `json:"replay_vehicle_peak_sources,omitempty"`
	// Absolute capture timestamp of the native rotation at the peak.
	ReplayVehiclePeakFrameNS map[string]string `json:"replay_vehicle_peak_frame_ns,omitempty"`
}

// VehicleSpeedSummary applies the radar report's aggregate speed semantics to
// car tracks in one scene. Each track contributes its maximum observed speed
// once; percentiles are therefore population statistics, never per-track
// percentiles or percentiles of timeline buckets.
type VehicleSpeedSummary struct {
	Units        string               `json:"units"`
	BucketSize   float64              `json:"bucket_size"`
	MinimumSpeed float64              `json:"minimum_speed"`
	TrackCount   int                  `json:"track_count"`
	P50          *float64             `json:"p50"`
	P85          *float64             `json:"p85"`
	P98          *float64             `json:"p98"`
	Max          float64              `json:"max"`
	Histogram    []VehicleSpeedBucket `json:"histogram"`
	// Directions groups the same tracks by direction of travel: from the
	// site's lane snapshot where Options.Lanes holds one, else the two
	// opposed modes of car headings. A direction under five tracks is
	// folded into the figures above and not listed; they are unchanged.
	Directions []VehicleDirectionSummary `json:"directions"`
	// TrackPeaks lists every track counted above with the peak speed it
	// contributed and the histogram bucket that peak falls in, so a viewer can
	// pick out the tracks behind one bucket. Frames carry only the peak so
	// far, which would place a track in a lower bucket until it reached its
	// peak. StartMPH is taken from the unrounded peak, so counting the entries
	// per StartMPH reproduces Histogram exactly. Sorted by ID.
	TrackPeaks []VehicleTrackPeak `json:"track_peaks,omitempty"`
}

// VehicleTrackPeak is one counted car track's peak speed and its bucket.
type VehicleTrackPeak struct {
	ID       string  `json:"id"`
	MPH      float64 `json:"mph"`
	StartMPH int     `json:"start_mph"`
}

// VehicleSpeedBucket is one 5 mph interval, starting at StartMPH.
type VehicleSpeedBucket struct {
	StartMPH int `json:"start_mph"`
	Count    int `json:"count"`
}

// TimelineBucket aggregates one slice of wall-clock time.
//
// Counts are mean concurrent objects rather than totals, so a bucket's height
// means the same thing whatever the bucket length or frame stride. Modes are
// split because a street busy with people reads very differently from one busy
// with cars, and a single "objects" number hides that.
type TimelineBucket struct {
	StartSec        float64  `json:"t"`
	Vehicle         float64  `json:"veh"`
	Person          float64  `json:"ped"`
	Cycle           float64  `json:"cyc"`
	Other           float64  `json:"oth"`
	MaxSpeed        float64  `json:"spd"`
	Frames          int      `json:"n"`
	MinimumTimeGapS *float64 `json:"minimum_time_gap_s,omitempty"`
	MaxDRAC         *float64 `json:"maximum_experimental_drac_mps2,omitempty"`
}
