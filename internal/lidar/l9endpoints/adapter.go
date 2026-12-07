// Package visualiser provides gRPC streaming of LiDAR perception data.
// This file provides adapters to convert pipeline outputs to the canonical model.
package l9endpoints

import (
	"sync/atomic"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/debug"
	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
)

// FrameAdapter converts pipeline outputs to the canonical FrameBundle model.
type FrameAdapter struct {
	sensorID string
	frameID  uint64

	// SplitStreaming, when true, causes adaptPointCloud to emit only
	// foreground-classified points. Background points are delivered via
	// a separate BackgroundSnapshot message, so including them here
	// wastes CPU and bandwidth.
	//
	// Set once at startup, before the pipeline runs. What changes while it
	// runs is fullFrames, which overrides it.
	SplitStreaming bool

	// fullFrames suspends split streaming while it is set: every frame
	// carries its whole classified cloud (0 background, 1 foreground) as
	// FrameTypeFull, and the publisher does not strip it. Unless recordFull
	// is set too, the recorder still gets the split-streaming form (see
	// FrameBundle.fullCloud), so the runtime toggle never changes a VRLOG.
	// The lidar server sets it for a PCAP replay that asks for full frames
	// and clears it on every way out of that replay, so live input never
	// sees it. Atomic because an HTTP handler flips it under a running
	// pipeline.
	fullFrames atomic.Bool
	// recordFull is set for a replay started with full frames: its frames
	// are full and so is its VRLOG. Implies fullFrames.
	recordFull atomic.Bool

	// Performance tracking
	totalAdaptTimeNs atomic.Int64
	frameCount       atomic.Uint64
	lastLogTime      time.Time
}

// NewFrameAdapter creates a new FrameAdapter for the given sensor.
func NewFrameAdapter(sensorID string) *FrameAdapter {
	return &FrameAdapter{
		sensorID:    sensorID,
		lastLogTime: time.Now(),
	}
}

// SetFullFrames turns the full-frames replay mode on or off. Safe to call
// while frames are being adapted: each frame reads it once.
func (a *FrameAdapter) SetFullFrames(on bool) { a.fullFrames.Store(on) }

// FullFrames reports whether frames currently carry their whole cloud.
func (a *FrameAdapter) FullFrames() bool { return a.fullFrames.Load() || a.recordFull.Load() }

// SetRecordFullFrames makes the frames full and records them full, for a
// replay started with full frames; off returns to SetFullFrames alone.
func (a *FrameAdapter) SetRecordFullFrames(on bool) { a.recordFull.Store(on) }

// AdaptFrame converts a LiDARFrame and tracking outputs to a FrameBundle.
// debugFrame is optional debug data from the tracking algorithm.
func (a *FrameAdapter) AdaptFrame(
	frame *l2frames.LiDARFrame,
	foregroundMask []bool,
	clusters []l4perception.WorldCluster,
	tracker l5tracks.TrackerInterface,
	debugFrame interface{}, // *debug.DebugFrame or nil
) interface{} {
	startTime := time.Now()
	a.frameID++

	bundle := NewFrameBundle(a.frameID, a.sensorID, frame.StartTimestamp)

	// Read once, so the cloud and the frame type agree when the mode is
	// switched mid-frame.
	recordFull := a.recordFull.Load()
	full := a.fullFrames.Load() || recordFull
	split := a.SplitStreaming && !full

	// Adapt point cloud
	if frame != nil && len(frame.Points) > 0 {
		bundle.PointCloud = a.adaptPointCloud(frame, foregroundMask, split)
	}

	// M3.5: Mark frame type when split streaming is active.
	// This tells the publisher not to re-strip background points
	// (the adapter already emitted foreground-only).
	if split && len(foregroundMask) > 0 {
		bundle.FrameType = FrameTypeForeground
	}
	// Full frames: the whole cloud goes to clients as FrameTypeFull, and the
	// publisher records it whole for a full-frames replay, else as split
	// streaming would have.
	if full && bundle.PointCloud != nil {
		bundle.FrameType = FrameTypeFull
		bundle.fullCloud = true
		bundle.recordFull = recordFull
	}

	// Adapt tracks first so we can identify which clusters are already tracked
	if tracker != nil {
		bundle.Tracks = a.adaptTracks(tracker, frame.StartTimestamp)
	}

	// Adapt only unassociated clusters. When a cluster has been matched to
	// a track by the tracker's association step, its bounding box would
	// duplicate the track's box. We use the real association data from the
	// tracker rather than spatial proximity so that genuinely close objects
	// (e.g. pedestrians walking together) are preserved.
	if len(clusters) > 0 {
		var associations []string
		// Diagnostic bundles retain raw observations beside estimated tracks.
		// Association candidates link them without conflating their geometry.
		df, diagnostic := debugFrame.(*debug.DebugFrame)
		if tracker != nil && !(diagnostic && df != nil) {
			associations = tracker.GetLastAssociations()
		}
		bundle.Clusters = a.adaptUnassociatedClusters(clusters, associations, frame.StartTimestamp)
	}

	// M6: Adapt debug overlays if provided
	if debugFrame != nil {
		bundle.Debug = a.adaptDebugFrame(debugFrame, frame.StartTimestamp)
		if bundle.Debug != nil {
			bundle.Debug.FrameID = bundle.FrameID
		}
	}

	// Track performance
	adaptTime := time.Since(startTime)
	a.totalAdaptTimeNs.Add(adaptTime.Nanoseconds())
	count := a.frameCount.Add(1)

	// Log stats every 100 frames
	if count%100 == 0 {
		avgAdaptMs := float64(a.totalAdaptTimeNs.Load()) / float64(count) / 1e6
		pointCount := 0
		if bundle.PointCloud != nil {
			pointCount = bundle.PointCloud.PointCount
		}
		trackCount := 0
		if bundle.Tracks != nil {
			trackCount = len(bundle.Tracks.Tracks)
		}
		// Estimate memory size: ~16 bytes per point (4x float32) + overhead
		estimatedSizeMB := float64(pointCount*16) / (1024 * 1024)
		tracef("[Adapter] Stats: frames=%d avg_adapt_ms=%.3f last_frame: points=%d tracks=%d est_size_mb=%.2f",
			count, avgAdaptMs, pointCount, trackCount, estimatedSizeMB)
	}

	return bundle
}

// AdaptEmptyFrame creates a minimal FrameBundle with no perception data.
// Used for deterministic 1:1 PCAP-to-VRLOG recording: every sensor rotation
// produces a frame in the VRLOG, even when no foreground objects are detected.
// The frame preserves the timestamp and monotonic ID for seek alignment.
func (a *FrameAdapter) AdaptEmptyFrame(frame *l2frames.LiDARFrame) interface{} {
	a.frameID++
	bundle := NewFrameBundle(a.frameID, a.sensorID, frame.StartTimestamp)
	bundle.FrameType = FrameTypeEmpty
	return bundle
}

// AdaptEmptyFrameWithTracks retains the tracker's current predicted/support
// state and recently expired identities on a frame with no detections. The
// empty frame's point/recording policy is unchanged; track state is evidence
// about prediction, not an additional observation.
func (a *FrameAdapter) AdaptEmptyFrameWithTracks(frame *l2frames.LiDARFrame, mask []bool, tracker l5tracks.TrackerInterface) interface{} {
	bundle := a.AdaptEmptyFrameWithMask(frame, mask).(*FrameBundle)
	if tracker != nil {
		bundle.Tracks = a.adaptTracks(tracker, frame.StartTimestamp)
	}
	return bundle
}

// AdaptEmptyFrameWithMask is AdaptEmptyFrame for a frame whose foreground
// mask is known. Outside full-frames mode it is exactly AdaptEmptyFrame. In
// it, the frame keeps its whole classified cloud for clients, since a frame
// with nothing in the foreground is the best view of the background there is;
// the recorder is given the empty frame (see FrameBundle.recordEmpty) unless
// the replay records full frames, when it gets this one.
func (a *FrameAdapter) AdaptEmptyFrameWithMask(frame *l2frames.LiDARFrame, mask []bool) interface{} {
	recordFull := a.recordFull.Load()
	if !(a.fullFrames.Load() || recordFull) || len(mask) == 0 || frame == nil || len(frame.Points) == 0 {
		return a.AdaptEmptyFrame(frame)
	}
	a.frameID++
	bundle := NewFrameBundle(a.frameID, a.sensorID, frame.StartTimestamp)
	bundle.PointCloud = a.adaptPointCloud(frame, mask, false)
	bundle.FrameType = FrameTypeFull
	bundle.fullCloud = true
	bundle.recordEmpty = true
	bundle.recordFull = recordFull
	return bundle
}

// adaptPointCloud converts a LiDARFrame to a PointCloudFrame.
// Uses sync.Pool for slice allocation to reduce GC pressure.
func (a *FrameAdapter) adaptPointCloud(frame *l2frames.LiDARFrame, mask []bool, split bool) *PointCloudFrame {
	// When split streaming is active, emit only foreground points.
	// Background is delivered via BackgroundSnapshot every 30s, so
	// including it here wastes allocation, copy, and serialisation
	// time for ~97% of points that the publisher would strip anyway.
	if split && len(mask) > 0 {
		return a.adaptForegroundOnly(frame, mask)
	}

	n := len(frame.Points)
	pc := &PointCloudFrame{
		FrameID:        a.frameID,
		TimestampNanos: frame.StartTimestamp.UnixNano(),
		SensorID:       a.sensorID,
		X:              getFloat32Slice(n),
		Y:              getFloat32Slice(n),
		Z:              getFloat32Slice(n),
		Intensity:      getUint8Slice(n),
		Classification: getUint8Slice(n),
		DecimationMode: DecimationNone,
		PointCount:     n,
	}

	for i, p := range frame.Points {
		pc.X[i] = float32(p.X)
		pc.Y[i] = float32(p.Y)
		pc.Z[i] = float32(p.Z)
		pc.Intensity[i] = p.Intensity

		// Classification: 0=background, 1=foreground
		if i < len(mask) && mask[i] {
			pc.Classification[i] = 1
		} else {
			pc.Classification[i] = 0
		}
	}
	fillReturnIdentity(pc, frame.Points, nil)

	return pc
}

// adaptForegroundOnly builds a PointCloudFrame containing only foreground-
// classified points. This avoids allocating and copying ~67k background
// points that would be stripped by the publisher anyway.
func (a *FrameAdapter) adaptForegroundOnly(frame *l2frames.LiDARFrame, mask []bool) *PointCloudFrame {
	// Count foreground points for precise allocation
	fgCount := 0
	for _, fg := range mask {
		if fg {
			fgCount++
		}
	}

	pc := &PointCloudFrame{
		FrameID:        a.frameID,
		TimestampNanos: frame.StartTimestamp.UnixNano(),
		SensorID:       a.sensorID,
		X:              make([]float32, 0, fgCount),
		Y:              make([]float32, 0, fgCount),
		Z:              make([]float32, 0, fgCount),
		Intensity:      make([]uint8, 0, fgCount),
		Classification: make([]uint8, 0, fgCount),
		DecimationMode: DecimationForegroundOnly,
		PointCount:     0,
	}

	for i, p := range frame.Points {
		if i < len(mask) && mask[i] {
			pc.X = append(pc.X, float32(p.X))
			pc.Y = append(pc.Y, float32(p.Y))
			pc.Z = append(pc.Z, float32(p.Z))
			pc.Intensity = append(pc.Intensity, p.Intensity)
			pc.Classification = append(pc.Classification, 1)
		}
	}
	pc.PointCount = len(pc.X)
	fillReturnIdentity(pc, frame.Points, mask)

	return pc
}

// The return layout of the only parser that keys packets: a Pandar40P packet
// holds ten blocks of forty channels, blocks numbered from 0 and channels
// from 1. A second sensor model must carry its own layout with its points.
const (
	returnModelPandar40P    = "hesai-pandar40p"
	returnBlocksPandar40P   = parse.BLOCKS_PER_PACKET
	returnChannelsPandar40P = parse.CHANNELS_PER_BLOCK
)

// fillReturnIdentity numbers every return of the frame within the frame's own
// packet table and gives each emitted point its number. emitted is the
// foreground mask when only masked points were emitted, nil when all were;
// either way the table and the range cover every point of the frame, because
// a label set's window is the whole frame the labeller saw.
//
// Points from one packet arrive together, so the table is consulted only when
// the key changes. A frame with any point lacking a packet key, or naming a
// block or channel outside the layout, gets no identity at all: a partial one
// would cite returns that cannot be found. Export then refuses the recording,
// which is where the gap becomes visible.
func fillReturnIdentity(pc *PointCloudFrame, points []l2frames.Point, emitted []bool) {
	if len(points) == 0 {
		return
	}
	const (
		blocks   = uint32(returnBlocksPandar40P)
		channels = uint32(returnChannelsPandar40P)
		per      = blocks * channels
	)
	var refs []uint32
	if emitted == nil {
		refs = getUint32Slice(len(points))
	} else {
		refs = make([]uint32, 0, len(pc.X))
	}
	var (
		keys     []uint64
		index    = make(map[uint64]uint32, len(points)/int(per)+2)
		lastKey  uint64
		packet   uint32
		minR     uint32
		maxR     uint32
		complete = true
	)
	for i := range points {
		p := &points[i]
		if p.PacketKey == 0 || p.BlockID < 0 || uint32(p.BlockID) >= blocks ||
			p.Channel < 1 || uint32(p.Channel) > channels {
			complete = false
			break
		}
		if i == 0 || p.PacketKey != lastKey {
			j, seen := index[p.PacketKey]
			if !seen {
				j = uint32(len(keys))
				index[p.PacketKey] = j
				keys = append(keys, p.PacketKey)
			}
			lastKey, packet = p.PacketKey, j
		}
		r := packet*per + uint32(p.BlockID)*channels + uint32(p.Channel-1)
		if i == 0 || r < minR {
			minR = r
		}
		if r > maxR {
			maxR = r
		}
		if emitted == nil {
			refs[i] = r
		} else if i < len(emitted) && emitted[i] {
			refs = append(refs, r)
		}
	}
	if !complete || len(refs) != len(pc.X) {
		if emitted == nil {
			putUint32Slice(refs)
		}
		return
	}
	pc.PacketKeys = keys
	pc.ReturnRefs = refs
	pc.ReturnStart, pc.ReturnEnd = minR, maxR+1
	pc.ReturnModel = returnModelPandar40P
	pc.ReturnBlocks, pc.ReturnChannels = int(blocks), int(channels)
}

// Release decrements the reference count and returns slices to the pool when
// the count reaches zero. Call this after the frame has been consumed.
//
// In broadcast scenarios (where the same frame is sent to multiple clients),
// each consumer should call Retain() before use and Release() after use.
// The slices are only returned to the pool when the last consumer releases.
//
// For frames created with SplitStreaming=true (adaptForegroundOnly), pooled
// slices are not used, so Release() is a no-op for those frames. The full
// path's ReturnRefs is pooled like its coordinates.

// adaptUnassociatedClusters converts WorldClusters to the canonical Cluster
// format, skipping clusters that the tracker associated with an existing track.
// associations is the slice returned by tracker.GetLastAssociations() — it is
// indexed by cluster index and contains the matched trackID or "" for
// unassociated clusters. Only unassociated clusters are included so that
// the track's bounding box is the sole representation of a tracked object.
func (a *FrameAdapter) adaptUnassociatedClusters(worldClusters []l4perception.WorldCluster, associations []string, timestamp time.Time) *ClusterSet {
	cs := &ClusterSet{
		FrameID:        a.frameID,
		TimestampNanos: timestamp.UnixNano(),
		Clusters:       make([]Cluster, 0, len(worldClusters)),
		Method:         ClusteringDBSCAN,
	}

	for i, wc := range worldClusters {
		// Skip clusters that are already associated with a track.
		// Their bounding box is rendered via the track instead.
		if i < len(associations) && associations[i] != "" {
			continue
		}

		cluster := Cluster{
			ClusterID:      wc.ClusterID,
			SensorID:       wc.SensorID,
			TimestampNanos: wc.TSUnixNanos,
			CentroidX:      wc.CentroidX,
			CentroidY:      wc.CentroidY,
			CentroidZ:      wc.CentroidZ,
			AABBLength:     wc.BoundingBoxLength,
			AABBWidth:      wc.BoundingBoxWidth,
			AABBHeight:     wc.BoundingBoxHeight,
			PointsCount:    wc.PointsCount,
			HeightP95:      wc.HeightP95,
			IntensityMean:  wc.IntensityMean,
			SamplePoints:   flattenSamplePoints(wc.SamplePoints),
		}

		// Include OBB if computed
		if wc.OBB != nil {
			cluster.OBB = &OrientedBoundingBox{
				CenterX:    wc.OBB.CenterX,
				CenterY:    wc.OBB.CenterY,
				CenterZ:    wc.OBB.CenterZ,
				Length:     wc.OBB.Length,
				Width:      wc.OBB.Width,
				Height:     wc.OBB.Height,
				HeadingRad: wc.OBB.HeadingRad,
			}
		}

		cs.Clusters = append(cs.Clusters, cluster)
	}

	return cs
}

// adaptClusters converts WorldClusters to the canonical Cluster format.
func (a *FrameAdapter) adaptClusters(worldClusters []l4perception.WorldCluster, timestamp time.Time) *ClusterSet {
	cs := &ClusterSet{
		FrameID:        a.frameID,
		TimestampNanos: timestamp.UnixNano(),
		Clusters:       make([]Cluster, len(worldClusters)),
		Method:         ClusteringDBSCAN,
	}

	for i, wc := range worldClusters {
		cs.Clusters[i] = Cluster{
			ClusterID:      wc.ClusterID,
			SensorID:       wc.SensorID,
			TimestampNanos: wc.TSUnixNanos,
			CentroidX:      wc.CentroidX,
			CentroidY:      wc.CentroidY,
			CentroidZ:      wc.CentroidZ,
			AABBLength:     wc.BoundingBoxLength,
			AABBWidth:      wc.BoundingBoxWidth,
			AABBHeight:     wc.BoundingBoxHeight,
			PointsCount:    wc.PointsCount,
			HeightP95:      wc.HeightP95,
			IntensityMean:  wc.IntensityMean,
			SamplePoints:   flattenSamplePoints(wc.SamplePoints),
		}
	}

	return cs
}

func flattenSamplePoints(points [][3]float32) []float32 {
	if len(points) == 0 {
		return nil
	}
	flat := make([]float32, 0, len(points)*3)
	for _, p := range points {
		flat = append(flat, p[:]...)
	}
	return flat
}

// publishBox replaces the legacy per-frame OBB with the tracker's box model
// when it has drawn one: the heading, extents and centre that hold the
// cluster's points, and under the ground anchor its base and height. The
// tracked position and velocity are unchanged.
func publishBox(track *Track, t *l5tracks.TrackedObject) {
	if motion, active := t.BumperMotionEstimate(); active {
		track.BumperMotion = &BumperMotion{
			Supported: motion.Supported, Stopped: motion.Stopped,
			SpeedMps: motion.SpeedMps, RangeRateMps: motion.RangeRateMps,
			BodyX: motion.X, BodyY: motion.Y,
		}
	}
	if t.BoxLength <= 0 {
		return
	}
	track.BBoxLength, track.BBoxWidth = t.BoxLength, t.BoxWidth
	track.BBoxHeadingRad = t.BoxHeadingRad
	track.BBoxCenterX, track.BBoxCenterY, track.BBoxCenterValid = t.BoxX, t.BoxY, true
	if t.BoxHeight > 0 {
		// Under the ground anchor the box stands on the fitted surface: its
		// base and height replace this frame's lowest return and cluster
		// height, which stay on the tracked object (LatestZ, OBBHeight).
		track.Z, track.BBoxHeight = t.BoxZ, t.BoxHeight
	}
}

// adaptTracks converts TrackedObjects to the canonical Track format.
func (a *FrameAdapter) adaptTracks(tracker l5tracks.TrackerInterface, timestamp time.Time) *TrackSet {
	activeTracks := tracker.GetActiveTracks()

	ts := &TrackSet{
		FrameID:        a.frameID,
		TimestampNanos: timestamp.UnixNano(),
		Tracks:         make([]Track, 0, len(activeTracks)),
		Trails:         make([]TrackTrail, 0, len(activeTracks)),
	}

	for _, t := range activeTracks {
		track := Track{
			TrackID:           t.TrackID,
			SensorID:          t.SensorID,
			State:             adaptTrackState(t.TrackState),
			Hits:              t.Hits,
			Misses:            t.Misses,
			ObservationCount:  t.ObservationCount,
			FirstSeenNanos:    t.StartUnixNanos,
			LastSeenNanos:     t.EndUnixNanos,
			X:                 t.X,
			Y:                 t.Y,
			Z:                 t.LatestZ, // Ground-level Z from cluster OBB
			VX:                t.VX,
			VY:                t.VY,
			VZ:                0,
			SpeedMps:          t.Speed(),
			HeadingRad:        t.Heading(),
			BBoxLength:        t.OBBLength,
			BBoxWidth:         t.OBBWidth,
			BBoxHeight:        t.OBBHeight,
			BBoxHeadingRad:    t.OBBHeadingRad, // Smoothed OBB heading
			HeightP95Max:      t.HeightP95Max,
			IntensityMeanAvg:  t.IntensityMeanAvg,
			AvgSpeedMps:       t.AvgSpeedMps,
			MaxSpeedMps:       t.MaxSpeedMps,
			ObjectClass:       t.ObjectClass,
			ClassConfidence:   t.ObjectConfidence,
			TrackLengthMetres: t.TrackLengthMeters,
			TrackDurationSecs: t.TrackDurationSecs,
			OcclusionCount:    t.OcclusionCount,
			Alpha:             1.0, // Fully visible
			HeadingSource:     int(t.HeadingSource),
		}

		publishBox(&track, t)

		// Copy covariance
		if t.P != [16]float32{} {
			track.Covariance4x4 = t.P[:]
		}

		ts.Tracks = append(ts.Tracks, track)

		// Build trail from history
		// History is deep-copied by GetActiveTracks(), safe to iterate directly.
		if len(t.History) > 0 {
			trail := TrackTrail{
				TrackID: t.TrackID,
				Points:  make([]TrackPoint, len(t.History)),
			}
			for j, hp := range t.History {
				trail.Points[j] = trailPoint(hp)
			}
			ts.Trails = append(ts.Trails, trail)
		}
	}

	// Include recently-deleted tracks with fade-out alpha for smooth disappearance.
	// Only render fade-out for tracks that were previously confirmed
	// (ObservationCount >= HitsToConfirm). Tentative tracks that never
	// confirmed are short-lived noise — rendering their fade-out produces
	// clusters of stale red boxes around active objects.
	nowNanos := timestamp.UnixNano()
	deletedTracks := tracker.GetRecentlyDeletedTracks(nowNanos)
	// Fade over the render window, not the re-association grace period. The
	// two were the same number, so a deleted track's frozen box sat on screen
	// for five seconds while the real object drove out from under it.
	fadeNanos := float64(tracker.GetDeletedTrackRenderFade())

	for _, t := range deletedTracks {
		// Skip tracks that never reached confirmed state.
		if t.ObservationCount < 3 {
			continue
		}

		elapsed := float64(nowNanos - t.EndUnixNanos)
		alpha := float32(1.0)
		if fadeNanos > 0 {
			alpha = float32(1.0 - elapsed/fadeNanos)
		}
		if alpha < 0 {
			alpha = 0
		}

		track := Track{
			TrackID:           t.TrackID,
			SensorID:          t.SensorID,
			State:             TrackStateDeleted,
			Hits:              t.Hits,
			Misses:            t.Misses,
			ObservationCount:  t.ObservationCount,
			FirstSeenNanos:    t.StartUnixNanos,
			LastSeenNanos:     t.EndUnixNanos,
			X:                 t.X,
			Y:                 t.Y,
			Z:                 t.LatestZ,
			VX:                t.VX,
			VY:                t.VY,
			VZ:                0,
			SpeedMps:          t.Speed(),
			HeadingRad:        t.Heading(),
			BBoxLength:        t.OBBLength,
			BBoxWidth:         t.OBBWidth,
			BBoxHeight:        t.OBBHeight,
			BBoxHeadingRad:    t.OBBHeadingRad,
			HeightP95Max:      t.HeightP95Max,
			IntensityMeanAvg:  t.IntensityMeanAvg,
			AvgSpeedMps:       t.AvgSpeedMps,
			MaxSpeedMps:       t.MaxSpeedMps,
			ObjectClass:       t.ObjectClass,
			ClassConfidence:   t.ObjectConfidence,
			TrackLengthMetres: t.TrackLengthMeters,
			TrackDurationSecs: t.TrackDurationSecs,
			OcclusionCount:    t.OcclusionCount,
			Alpha:             alpha, // Fade from 1.0 → 0.0 over grace period
		}
		publishBox(&track, t)

		ts.Tracks = append(ts.Tracks, track)

		// Include trail for fading tracks too
		if len(t.History) > 0 {
			trail := TrackTrail{
				TrackID: t.TrackID,
				Points:  make([]TrackPoint, len(t.History)),
			}
			for j, hp := range t.History {
				trail.Points[j] = trailPoint(hp)
			}
			ts.Trails = append(ts.Trails, trail)
		}
	}

	return ts
}

// adaptTrackState converts l5tracks.TrackState to visualiser.TrackState.
func adaptTrackState(state l5tracks.TrackState) TrackState {
	switch state {
	case l5tracks.TrackTentative:
		return TrackStateTentative
	case l5tracks.TrackConfirmed:
		return TrackStateConfirmed
	case l5tracks.TrackDeleted:
		return TrackStateDeleted
	default:
		return TrackStateUnknown
	}
}

// adaptDebugFrame converts debug.DebugFrame to visualiser.DebugOverlaySet.
func (a *FrameAdapter) adaptDebugFrame(debugFrame interface{}, timestamp time.Time) *DebugOverlaySet {
	// Type-assert to debug.DebugFrame
	df, ok := debugFrame.(*debug.DebugFrame)
	if !ok || df == nil {
		return nil
	}

	overlay := &DebugOverlaySet{
		FrameID:               df.FrameID,
		TimestampNanos:        timestamp.UnixNano(),
		AssociationCandidates: make([]AssociationCandidate, len(df.AssociationCandidates)),
		GatingEllipses:        make([]GatingEllipse, len(df.GatingRegions)),
		Residuals:             make([]InnovationResidual, len(df.Innovations)),
		Predictions:           make([]StatePrediction, len(df.StatePredictions)),
	}

	// Convert association candidates
	for i, rec := range df.AssociationCandidates {
		overlay.AssociationCandidates[i] = AssociationCandidate{
			ClusterID: rec.ClusterID,
			TrackID:   rec.TrackID,
			Distance:  rec.MahalanobisDistSquared,
			Accepted:  rec.Accepted,
		}
	}

	// Convert gating regions
	for i, region := range df.GatingRegions {
		overlay.GatingEllipses[i] = GatingEllipse{
			TrackID:     region.TrackID,
			CenterX:     region.CenterX,
			CenterY:     region.CenterY,
			SemiMajor:   region.SemiMajorM,
			SemiMinor:   region.SemiMinorM,
			RotationRad: region.RotationRad,
		}
	}

	// Convert innovations
	for i, innov := range df.Innovations {
		overlay.Residuals[i] = InnovationResidual{
			TrackID:           innov.TrackID,
			PredictedX:        innov.PredictedX,
			PredictedY:        innov.PredictedY,
			MeasuredX:         innov.MeasuredX,
			MeasuredY:         innov.MeasuredY,
			ResidualMagnitude: innov.ResidualMag,
		}
	}

	// Convert predictions
	for i, pred := range df.StatePredictions {
		overlay.Predictions[i] = StatePrediction{
			TrackID: pred.TrackID,
			X:       pred.X,
			Y:       pred.Y,
			VX:      pred.VX,
			VY:      pred.VY,
		}
	}

	return overlay
}

// trailPoint preserves unrecorded metadata on old/restored history. Modern
// display snapshots carry the box's centre and base at the frame timestamp;
// acquisition time remains distinct on the wire for measurement bookkeeping.
func trailPoint(point l5tracks.TrackPoint) TrackPoint {
	result := TrackPoint{X: point.X, Y: point.Y, TimestampNanos: point.Timestamp, Support: point.Support.String(), ReferenceAnchor: "filter_state_xy"}
	if point.DisplayAnchor.String() != "" && point.FrameUnixNanos != 0 {
		result.X, result.Y, result.Z = point.DisplayX, point.DisplayY, point.DisplayZ
		result.FrameTimestampNanos = point.FrameUnixNanos
		result.ReferenceAnchor = point.DisplayAnchor.String()
		result.EstimateStage = "online"
	}
	return result
}
