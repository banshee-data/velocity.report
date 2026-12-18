package radarfusion

import (
	"math"
	"sort"
)

type candidate struct {
	reading  LidarReading
	target   BeamTarget
	residual int64
}

type decision struct {
	radar        RadarReading
	alignedNS    *int64
	uncertainty  *int64
	candidates   []candidate
	status       string
	reason       string
	correctedMPS *float64
	speedReason  string
	radial       *radialComparison
}

type radialComparison struct {
	radarMPS float64
	lidarMPS float64
}

func (s Survey) pair() []decision {
	targets := make(map[observationRef]BeamTarget, len(s.Geometry.Targets))
	for _, target := range s.Geometry.Targets {
		targets[observationRef{target.FrameNS, target.ClusterID}] = target
	}
	segments := make(map[string][]ClockSegment)
	for _, segment := range s.Clock.Segments {
		segments[segment.ClockEpoch] = append(segments[segment.ClockEpoch], segment)
	}
	claims := make(map[observationRef]int)
	decisions := make([]decision, 0, len(s.Radar))
	for _, radar := range s.Radar {
		d := s.candidates(radar, targets, segments[radar.ClockEpoch])
		for _, c := range d.candidates {
			claims[observationRef{c.reading.FrameNS, c.reading.ClusterID}]++
		}
		decisions = append(decisions, d)
	}
	for i := range decisions {
		d := &decisions[i]
		if d.status != "" {
			continue
		}
		if len(d.candidates) == 0 {
			d.status, d.reason = "unmatched", "no_candidate"
			continue
		}
		if len(d.candidates) != 1 {
			d.status, d.reason = "ambiguous", "multiple_lidar_candidates"
			continue
		}
		c := d.candidates[0]
		speed, _ := reportedSpeed(d.radar.RawEvent)
		direction := s.RadarSource.direction(speed)
		switch {
		case claims[observationRef{c.reading.FrameNS, c.reading.ClusterID}] > 1:
			d.status, d.reason = "ambiguous", "multiple_radar_claims"
		case c.target.Membership != "inside":
			d.status, d.reason = "ambiguous", "unknown_beam_membership"
		case direction == "unknown" || c.target.Direction == "unknown":
			d.status, d.reason = "ambiguous", "unknown_direction"
		case c.residual < *d.uncertainty-s.PairToleranceNS || c.residual > s.PairToleranceNS-*d.uncertainty:
			d.status, d.reason = "unsupported", "clock_uncertainty"
		default:
			d.status, d.reason = "paired", "unique_supported_candidate"
			d.correctedMPS, d.speedReason = s.correctedSpeed(*speed, direction)
			d.radial = s.radialSpeed(*speed, c.reading.SpeedMPS, direction)
		}
	}
	return decisions
}

func (s Survey) candidates(radar RadarReading, targets map[observationRef]BeamTarget, segments []ClockSegment) decision {
	d := decision{radar: radar}
	i := sort.Search(len(segments), func(i int) bool { return segments[i].EndNS > radar.NativeNS })
	if i == len(segments) || radar.NativeNS < segments[i].StartNS {
		d.status, d.reason = "unsupported", "clock_gap"
		return d
	}
	segment := segments[i]
	at, _ := segment.aligned(radar.NativeNS)
	d.alignedNS, d.uncertainty = &at, &segment.UncertaintyNS
	reach := s.PairToleranceNS + segment.UncertaintyNS
	lo, hi := at-reach, at+reach
	if !covered(s.LidarCoverage, lo, hi) {
		d.status, d.reason = "unsupported", "lidar_coverage_gap"
		// Visible candidates still compete for their observations when other
		// radar readings have a complete gate.
	}
	speed, _ := reportedSpeed(radar.RawEvent)
	direction := s.RadarSource.direction(speed)
	first := sort.Search(len(s.Lidar), func(i int) bool { return s.Lidar[i].NativeNS >= lo })
	for _, reading := range s.Lidar[first:] {
		if reading.NativeNS > hi {
			break
		}
		target := targets[observationRef{reading.FrameNS, reading.ClusterID}]
		if target.Membership == "" {
			target.Membership, target.Direction = "unknown", "unknown"
		}
		if target.Membership == "outside" || (direction != "unknown" && target.Direction != "unknown" && direction != target.Direction) {
			continue
		}
		d.candidates = append(d.candidates, candidate{reading, target, reading.NativeNS - at})
	}
	return d
}

func (r RadarSource) direction(speed *float64) string {
	if speed == nil || *speed == 0 || r.PositiveDirection == "unknown" {
		return "unknown"
	}
	if *speed > 0 {
		return r.PositiveDirection
	}
	if r.PositiveDirection == "approaching" {
		return "receding"
	}
	return "approaching"
}

func metresPerUnit(unit string) float64 {
	return map[string]float64{"m/s": 1, "km/h": 1.0 / 3.6, "mph": 0.44704, "cm/s": 0.01, "ft/s": 0.3048}[unit]
}

func (s Survey) radialSpeed(reported, lidarMPS float64, direction string) *radialComparison {
	factor := metresPerUnit(s.RadarSource.Unit)
	angle := s.Geometry.ApproachDeg
	if direction == "receding" {
		angle = s.Geometry.RecedeDeg
	}
	if factor == 0 || s.RadarSource.Correction != "radial" || angle == nil {
		return nil
	}
	projected := lidarMPS * math.Cos(*angle*math.Pi/180)
	return &radialComparison{reported * factor, math.Copysign(projected, reported)}
}

func (s Survey) correctedSpeed(reported float64, direction string) (*float64, string) {
	r := s.RadarSource
	factor := metresPerUnit(r.Unit)
	if factor == 0 {
		return nil, "unknown_units"
	}
	speed := math.Abs(reported) * factor
	applied, geometry := r.AppliedApproachDeg, s.Geometry.ApproachDeg
	if direction == "receding" {
		applied, geometry = r.AppliedRecedeDeg, s.Geometry.RecedeDeg
	}
	var method string
	switch r.Correction {
	case "radial":
		if geometry == nil {
			return nil, "unknown_geometry_angle"
		}
		if *geometry > 80 {
			return nil, "near_perpendicular"
		}
		speed /= math.Cos(*geometry * math.Pi / 180)
		method = "geometry_cosine"
	case "firmware_corrected", "application_corrected":
		if applied == nil {
			return nil, "unknown_upstream_angle"
		}
		method = r.Correction
	default:
		return nil, "unknown_correction"
	}
	if !finite(speed) {
		return nil, "speed_overflow"
	}
	return &speed, method
}
