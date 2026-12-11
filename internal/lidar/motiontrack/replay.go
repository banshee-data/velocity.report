package motiontrack

import (
	"fmt"
	"math"
	"sort"
	"time"

	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/egotrack"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/motionexport"
)

const (
	// Review gates for the first offline arm. An odometry fit passing these
	// gates still needs independent pose and vehicle truth before publication.
	maxResidualM   = 0.10
	maxPositionSDM = 0.075
	minInlierShare = 0.20
	clockSlopS     = 0.010
)

// Frame is one reviewed tracking instant. Gap is set when the input could
// not support a measurement. Tracks contains only confirmed, observed IDs.
type Frame struct {
	Frame            uint32  `json:"frame"`
	TimeS            float64 `json:"t_s"`
	Gap              string  `json:"gap,omitempty"`
	GapBeforeS       float64 `json:"gap_before_s,omitempty"`
	Returns          int     `json:"returns"`
	ReferenceReturns int     `json:"reference_returns"`
	Foreground       int     `json:"foreground"`
	Clusters         int     `json:"clusters"`
	Tracks           []Track `json:"tracks,omitempty"`
}

type Track struct {
	ID       int64   `json:"id"`
	X        float32 `json:"x_m"`
	Y        float32 `json:"y_m"`
	SpeedMPS float64 `json:"speed_mps"`
}

// Replay consumes the same poses and source frame clock used by Gerardus. It
// keeps live and ordinary PCAP replay on their existing fixed-sensor path.
func Replay(recording *motionexport.Recording, trajectory *egotrack.Trajectory, trajectorySHA string, reference Reference, tuning *config.TuningConfig, emit func(Frame) error) error {
	if err := bindTrajectory(recording, trajectory); err != nil {
		return err
	}
	if reference.Schema != ReferenceSchema || reference.Frame != trajectory.Frame || reference.TrajectorySHA256 != trajectorySHA || trajectorySHA == "" {
		return fmt.Errorf("reference must match the trajectory frame and SHA-256")
	}
	trackerCfg := l5tracks.TrackerConfigFromTuning(tuning.L5.CvKfV1)
	if trackerCfg.SolidBody.Enabled || trackerCfg.BumperMotion {
		return fmt.Errorf("motion replay needs the centre tracker without sensor-origin-dependent solid-body or bumper profiles")
	}
	b, err := newBackground(reference)
	if err != nil {
		return err
	}
	period := recording.Manifest.Time.MedianPeriodS
	maxGap := 1.5 * period
	tracker := l5tracks.NewTracker(trackerCfg)
	clusterCfg := l4perception.DBSCANParamsFromTuning(tuning.L4.DbscanXyV1)
	sensor := recording.Manifest.Sensor["sensor_id"]
	var previous float64
	return recording.Replay(func(frame motionexport.FrameRecord, points []motionexport.LASPoint) error {
		middle := frame.StartS + period/2
		result := Frame{Frame: frame.Frame, TimeS: middle, Returns: len(points)}
		if delta := middle - previous; frame.Frame > 0 && delta > maxGap {
			result.GapBeforeS = delta - period
			// An unrecorded interval has no observed continuity to preserve.
			// Update at the incoming time as a gap before reading the frame.
			tracker.UpdatePoseGap(captureTime(recording.Epoch, middle-period), "unrecorded_rotation")
		}
		previous = middle
		instant := captureTime(recording.Epoch, middle)
		withhold := func(reason string) error {
			tracker.UpdatePoseGap(instant, reason)
			result.Gap = reason
			return emit(result)
		}
		if !frame.Complete || frame.PacketGaps != 0 {
			return withhold("incomplete_rotation")
		}
		if !frame.Clock.OK || frame.Clock.RMSResidUS > motionexport.MaxKeptRMSResidUS || frame.Clock.MaxResidUS > clockSlopS*1e6 {
			return withhold("clock_unavailable")
		}
		first, last := middle, middle
		for _, point := range points {
			first, last = math.Min(first, point.TimeS), math.Max(last, point.TimeS)
		}
		if first < frame.StartS-clockSlopS || last > frame.StartS+frame.Clock.PeriodS+clockSlopS {
			return withhold("point_time_outside_rotation")
		}
		positionSD, ok := qualifiedSpan(trajectory.Samples, first, last, maxGap)
		if !ok {
			return withhold("pose_unavailable")
		}

		var foreground []l4perception.WorldPoint
		for _, point := range points {
			p, q, err := trajectory.PoseAt(point.TimeS, maxGap)
			if err != nil {
				return withhold("pose_unavailable")
			}
			world := worldPoint(p, q, point)
			c := worldCell(world)
			_, seenFree := b.free[c]
			_, seenOccupied := b.occupied[c]
			if seenFree || seenOccupied {
				result.ReferenceReturns++
			}
			if b.isForeground(world) {
				foreground = append(foreground, l4perception.WorldPoint{
					X: world[0], Y: world[1], Z: world[2], Intensity: point.Intensity,
					Timestamp: captureTime(recording.Epoch, point.TimeS), SensorID: sensor,
				})
			}
		}
		if result.ReferenceReturns == 0 {
			return withhold("reference_unavailable")
		}
		result.Foreground = len(foreground)
		if clusterCfg.MaxInputPoints > 0 && len(foreground) > clusterCfg.MaxInputPoints {
			return withhold("foreground_over_budget")
		}
		clusters := l4perception.DBSCAN(foreground, clusterCfg)
		result.Clusters = len(clusters)
		tracker.UpdateConfig(func(c *l5tracks.TrackerConfig) {
			c.MeasurementNoise = trackerCfg.MeasurementNoise + float32(positionSD*positionSD)
		})
		tracker.Update(clusters, instant)
		for _, track := range tracker.GetConfirmedTracks() {
			if track.Misses == 0 {
				result.Tracks = append(result.Tracks, Track{
					ID: track.CreationSequence, X: track.X, Y: track.Y,
					SpeedMPS: math.Hypot(float64(track.VX), float64(track.VY)),
				})
			}
		}
		sort.Slice(result.Tracks, func(i, j int) bool { return result.Tracks[i].ID < result.Tracks[j].ID })
		return emit(result)
	})
}

func bindTrajectory(recording *motionexport.Recording, trajectory *egotrack.Trajectory) error {
	epoch, err := time.Parse(time.RFC3339Nano, trajectory.EpochUTC)
	if err != nil || !epoch.Equal(recording.Epoch) || trajectory.TimeScale != "session_seconds" || trajectory.Frame == "" {
		return fmt.Errorf("trajectory and motion export must share a named frame clock and epoch")
	}
	if trajectory.Source["run_sha256"] != recording.RunSHA256 || trajectory.Source["frames_sha256"] != recording.FramesSHA256 {
		return fmt.Errorf("trajectory source does not match run.json and frames.csv")
	}
	if period := recording.Manifest.Time.MedianPeriodS; !finite(period) || period < 0.04 || period > 0.25 {
		return fmt.Errorf("motion export has no qualified median rotation period")
	}
	previous := -1
	for _, sample := range trajectory.Samples {
		frame, ok := recording.Frame(sample.Frame)
		if !ok || sample.Frame <= previous || !frame.Clock.OK || !validPoint(sample.P) ||
			sample.T < frame.StartS-clockSlopS || sample.T > frame.StartS+frame.Clock.PeriodS+clockSlopS {
			return fmt.Errorf("trajectory sample for frame %d disagrees with its motion clock", sample.Frame)
		}
		previous = sample.Frame
	}
	return nil
}

func qualifiedSpan(samples []egotrack.Sample, first, last, maxGap float64) (float64, bool) {
	start := sort.Search(len(samples), func(i int) bool { return samples[i].T >= first })
	end := sort.Search(len(samples), func(i int) bool { return samples[i].T >= last })
	if end == len(samples) || (start == 0 && samples[0].T > first) {
		return 0, false
	}
	if samples[start].T > first {
		start--
	}
	var maxSD float64
	for i := start; i <= end; i++ {
		q := samples[i].Quality
		if q == nil || !finite(q.SigmaPosM) || q.SigmaPosM <= 0 || q.SigmaPosM > maxPositionSDM ||
			!finite(q.Residual) || q.Residual < 0 || q.Residual > maxResidualM ||
			!finite(q.InlierFraction) || q.InlierFraction < minInlierShare || q.InlierFraction > 1 {
			return 0, false
		}
		if i > start && (samples[i].T-samples[i-1].T > maxGap || samples[i].Frame != samples[i-1].Frame+1) {
			return 0, false
		}
		maxSD = math.Max(maxSD, q.SigmaPosM)
	}
	return maxSD, true
}

func captureTime(epoch time.Time, seconds float64) time.Time {
	return epoch.Add(time.Duration(math.Round(seconds * 1e9)))
}

func worldPoint(p [3]float64, q [4]float64, v motionexport.LASPoint) [3]float64 {
	w, x, y, z := q[0], q[1], q[2], q[3]
	// Quaternion rotation as v + 2w(q.xyz × v) + 2(q.xyz × (q.xyz × v)).
	a, b, c := 2*(y*v.Z-z*v.Y), 2*(z*v.X-x*v.Z), 2*(x*v.Y-y*v.X)
	return [3]float64{
		p[0] + v.X + w*a + y*c - z*b,
		p[1] + v.Y + w*b + z*a - x*c,
		p[2] + v.Z + w*c + x*b - y*a,
	}
}
