// Package radarfusion implements the offline radar/LiDAR survey spike.
package radarfusion

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"slices"
	"sort"
	"strconv"

	"github.com/banshee-data/velocity.report/internal/lidar/l4bobserve"
)

const (
	ModelVersion = "unique-gate-v2"
	// Leave room for the drift-adjusted difference, uncertainty and gate arithmetic.
	maxTimestamp = math.MaxInt64 / 2
	maxGateNS    = 60_000_000_000
)

type Source struct {
	SHA256 string `json:"sha256"`
	Clock  string `json:"clock"`
}

type RadarSource struct {
	Source
	Unit               string   `json:"unit"`
	PositiveDirection  string   `json:"positive_direction"`
	Correction         string   `json:"correction"`
	SettingsEvidence   string   `json:"settings_evidence"`
	AppliedApproachDeg *float64 `json:"applied_approach_deg,omitempty"`
	AppliedRecedeDeg   *float64 `json:"applied_recede_deg,omitempty"`
}

type LidarSource struct {
	Source
	ObservationSource string `json:"observation_source"`
	PoseCalibration   string `json:"pose_calibration"`
}

type RadarReading struct {
	Key            string          `json:"key"`
	NativeNS       int64           `json:"native_ns"`
	ClockEpoch     string          `json:"clock_epoch"`
	SensorUptimeNS *int64          `json:"sensor_uptime_ns,omitempty"`
	HostWriteNS    *int64          `json:"host_write_ns,omitempty"`
	RawEvent       json.RawMessage `json:"raw_event"`
}

type LidarReading struct {
	FrameNS   int64   `json:"frame_ns"`
	ClusterID int64   `json:"cluster_id"`
	NativeNS  int64   `json:"native_ns"`
	SpeedMPS  float64 `json:"speed_mps"`
}

type Window struct {
	StartNS int64 `json:"start_ns"`
	EndNS   int64 `json:"end_ns"`
}

type ClockSegment struct {
	// The first native time in the segment maps to AlignedStartNS.
	Window
	ClockEpoch     string  `json:"clock_epoch"`
	AlignedStartNS int64   `json:"aligned_start_ns"`
	DriftPPM       float64 `json:"drift_ppm"`
	UncertaintyNS  int64   `json:"uncertainty_ns"`
}

type ClockModel struct {
	Evidence string         `json:"evidence"`
	Segments []ClockSegment `json:"segments"`
}

type BeamTarget struct {
	FrameNS    int64  `json:"frame_ns"`
	ClusterID  int64  `json:"cluster_id"`
	Membership string `json:"membership"`
	Direction  string `json:"direction"`
	Lane       string `json:"lane,omitempty"`
}

type Geometry struct {
	Evidence    string       `json:"evidence"`
	ApproachDeg *float64     `json:"approach_deg,omitempty"`
	RecedeDeg   *float64     `json:"recede_deg,omitempty"`
	Targets     []BeamTarget `json:"targets"`
}

// Survey is one frozen pair of source windows. It uses native radar JSON
// with radar_data's speed field and L4B identities for the LiDAR evidence.
type Survey struct {
	SurveyID          string         `json:"survey_id"`
	PlacementEvidence string         `json:"placement_evidence"`
	RadarSource       RadarSource    `json:"radar_source"`
	LidarSource       LidarSource    `json:"lidar_source"`
	LidarEstimator    string         `json:"lidar_estimator"`
	Clock             ClockModel     `json:"clock_model"`
	Geometry          Geometry       `json:"geometry"`
	LidarCoverage     []Window       `json:"lidar_coverage"`
	PairToleranceNS   int64          `json:"pair_tolerance_ns"`
	Radar             []RadarReading `json:"radar"`
	Lidar             []LidarReading `json:"lidar"`
}

type observationRef struct {
	frameNS   int64
	clusterID int64
}

func (s LidarSource) key(ref observationRef) string {
	// The source identifiers have already passed validation.
	key, _ := l4bobserve.ObservationID(s.ObservationSource, s.PoseCalibration, ref.frameNS, ref.clusterID)
	return key
}

func (s Survey) normalise() Survey {
	s.Radar = slices.Clone(s.Radar)
	s.Lidar = slices.Clone(s.Lidar)
	s.Geometry.Targets = slices.Clone(s.Geometry.Targets)
	sort.Slice(s.Radar, func(i, j int) bool { return s.Radar[i].Key < s.Radar[j].Key })
	sort.Slice(s.Lidar, func(i, j int) bool {
		a, b := s.Lidar[i], s.Lidar[j]
		if a.NativeNS != b.NativeNS {
			return a.NativeNS < b.NativeNS
		}
		if a.FrameNS != b.FrameNS {
			return a.FrameNS < b.FrameNS
		}
		return a.ClusterID < b.ClusterID
	})
	sort.Slice(s.Geometry.Targets, func(i, j int) bool {
		a, b := s.Geometry.Targets[i], s.Geometry.Targets[j]
		if a.FrameNS != b.FrameNS {
			return a.FrameNS < b.FrameNS
		}
		return a.ClusterID < b.ClusterID
	})
	return s
}

func (s Survey) validate() error {
	if s.SurveyID == "" || s.PlacementEvidence == "" || s.Clock.Evidence == "" || s.Geometry.Evidence == "" || s.LidarEstimator == "" {
		return errors.New("survey, placement, clock, geometry and LiDAR estimator evidence are required")
	}
	for _, source := range []Source{s.RadarSource.Source, s.LidarSource.Source} {
		if decoded, err := hex.DecodeString(source.SHA256); err != nil || len(decoded) != sha256.Size || hex.EncodeToString(decoded) != source.SHA256 || source.Clock == "" {
			return errors.New("source requires a lowercase SHA-256 and a native clock name")
		}
	}
	if _, err := l4bobserve.ObservationID(s.LidarSource.ObservationSource, s.LidarSource.PoseCalibration, 0, 0); err != nil {
		return err
	}
	if err := s.RadarSource.validate(); err != nil {
		return err
	}
	if !validAngle(s.Geometry.ApproachDeg, 90) || !validAngle(s.Geometry.RecedeDeg, 90) {
		return errors.New("geometry angles must be between 0 and 90 degrees")
	}
	if s.PairToleranceNS < 0 || s.PairToleranceNS > maxGateNS || len(s.Radar) == 0 || len(s.Lidar) == 0 {
		return errors.New("invalid pairing tolerance or empty sensor evidence")
	}
	if err := validateWindows(s.LidarCoverage); err != nil {
		return fmt.Errorf("LiDAR coverage: %w", err)
	}
	epochWindows := make(map[string][]Window)
	var previousEnd int64
	for _, segment := range s.Clock.Segments {
		epochWindows[segment.ClockEpoch] = append(epochWindows[segment.ClockEpoch], segment.Window)
		if segment.ClockEpoch == "" || !finite(segment.DriftPPM) || math.Abs(segment.DriftPPM) > 10_000 ||
			segment.UncertaintyNS < 0 || segment.UncertaintyNS > maxGateNS ||
			segment.AlignedStartNS <= 0 || segment.AlignedStartNS > maxTimestamp {
			return errors.New("invalid clock mapping")
		}
		end, ok := segment.aligned(segment.EndNS)
		if !ok || segment.AlignedStartNS < previousEnd {
			return errors.New("clock mapping reverses or overflows aligned time")
		}
		previousEnd = end
	}
	if len(epochWindows) == 0 {
		return errors.New("at least one clock segment is required")
	}
	for _, windows := range epochWindows {
		if err := validateWindows(windows); err != nil {
			return fmt.Errorf("clock segments: %w", err)
		}
	}
	for i, reading := range s.Radar {
		if reading.Key == "" || reading.ClockEpoch == "" || reading.NativeNS < 0 || reading.NativeNS > maxTimestamp ||
			!validTime(reading.SensorUptimeNS) || !validTime(reading.HostWriteNS) || (i > 0 && reading.Key == s.Radar[i-1].Key) {
			return errors.New("invalid or duplicate radar reading key or time")
		}
		if _, err := reportedSpeed(reading.RawEvent); err != nil {
			return fmt.Errorf("radar reading %s: %w", reading.Key, err)
		}
	}
	observations := make(map[observationRef]bool, len(s.Lidar))
	for _, reading := range s.Lidar {
		ref := observationRef{reading.FrameNS, reading.ClusterID}
		if reading.FrameNS <= 0 || reading.FrameNS > maxTimestamp || !finite(reading.SpeedMPS) ||
			reading.SpeedMPS < 0 || reading.ClusterID < 0 || observations[ref] ||
			!covered(s.LidarCoverage, reading.NativeNS, reading.NativeNS) {
			return errors.New("invalid, uncovered or duplicate LiDAR reading")
		}
		observations[ref] = true
	}
	for _, target := range s.Geometry.Targets {
		ref := observationRef{target.FrameNS, target.ClusterID}
		if !observations[ref] || !slices.Contains([]string{"inside", "outside", "unknown"}, target.Membership) ||
			!slices.Contains([]string{"approaching", "receding", "unknown"}, target.Direction) {
			return errors.New("invalid, duplicate or unrecognised beam target")
		}
		delete(observations, ref)
	}
	return nil
}

func validateWindows(windows []Window) error {
	if len(windows) == 0 {
		return errors.New("at least one supported window is required")
	}
	for i, w := range windows {
		if w.StartNS < 0 || w.EndNS <= w.StartNS || w.EndNS > maxTimestamp ||
			(i > 0 && w.StartNS < windows[i-1].EndNS) {
			return errors.New("windows must be ordered, half-open and disjoint")
		}
	}
	return nil
}

func covered(windows []Window, lo, hi int64) bool {
	i := sort.Search(len(windows), func(i int) bool { return windows[i].EndNS > lo })
	if i == len(windows) || windows[i].StartNS > lo {
		return false
	}
	// Coverage intervals are ordered, disjoint and half-open. A closed
	// pairing gate may cross any number of touching intervals, but cannot
	// extend even one timestamp beyond their contiguous union.
	end := windows[i].EndNS
	for i++; hi >= end && i < len(windows) && windows[i].StartNS == end; i++ {
		end = windows[i].EndNS
	}
	return hi < end
}

func (c ClockSegment) aligned(nativeNS int64) (int64, bool) {
	if c.StartNS < 0 || nativeNS < c.StartNS || nativeNS > maxTimestamp {
		return 0, false
	}
	delta := nativeNS - c.StartNS
	drift := int64(math.Round(float64(delta) * c.DriftPPM / 1_000_000))
	if delta+drift > maxTimestamp-c.AlignedStartNS {
		return 0, false
	}
	return c.AlignedStartNS + delta + drift, true
}

func finite(x float64) bool { return !math.IsNaN(x) && !math.IsInf(x, 0) }

func validTime(time *int64) bool {
	return time == nil || (*time >= 0 && *time <= maxTimestamp)
}

func validAngle(angle *float64, limit float64) bool {
	return angle == nil || (finite(*angle) && *angle >= 0 && *angle <= limit)
}

func (r RadarSource) validate() error {
	if !slices.Contains([]string{"m/s", "km/h", "mph", "cm/s", "ft/s", "unknown"}, r.Unit) ||
		!slices.Contains([]string{"approaching", "receding", "unknown"}, r.PositiveDirection) ||
		!slices.Contains([]string{"radial", "firmware_corrected", "application_corrected", "unknown"}, r.Correction) ||
		!validAngle(r.AppliedApproachDeg, 90) || !validAngle(r.AppliedRecedeDeg, 90) {
		return errors.New("invalid radar speed settings")
	}
	if (r.Unit != "unknown" || r.PositiveDirection != "unknown" || r.Correction != "unknown") && r.SettingsEvidence == "" {
		return errors.New("known radar settings require provenance")
	}
	if (r.Correction == "radial" || r.Correction == "unknown") &&
		(r.AppliedApproachDeg != nil || r.AppliedRecedeDeg != nil) {
		return errors.New("applied angles require a known upstream correction")
	}
	return nil
}

func reportedSpeed(raw json.RawMessage) (*float64, error) {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil || fields == nil {
		return nil, errors.New("raw event must be a JSON object")
	}
	value, ok := fields["speed"]
	if !ok || string(value) == "null" {
		return nil, nil
	}
	var number float64
	if err := json.Unmarshal(value, &number); err != nil {
		var str string
		if err := json.Unmarshal(value, &str); err != nil {
			return nil, errors.New("speed must be a number or numeric string")
		}
		var parseErr error
		number, parseErr = strconv.ParseFloat(str, 64)
		if parseErr != nil {
			return nil, errors.New("speed must be a number or numeric string")
		}
	}
	if !finite(number) {
		return nil, errors.New("speed must be finite")
	}
	return &number, nil
}

func digest(value any) (string, error) {
	b, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	return digestBytes(b), nil
}

func digestBytes(b []byte) string {
	hash := sha256.Sum256(b)
	return hex.EncodeToString(hash[:])
}
