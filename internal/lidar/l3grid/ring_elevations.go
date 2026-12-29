package l3grid

import (
	"encoding/json"
	"fmt"
)

// DecodeRingElevations validates persisted ring metadata without treating JSON
// null as a genuine zero-degree angle. It does not establish calibration
// provenance or physical accuracy.
func DecodeRingElevations(data string, rings int) ([]float64, error) {
	if data == "" {
		return nil, fmt.Errorf("no ring elevations")
	}
	var raw []*float64
	if err := json.Unmarshal([]byte(data), &raw); err != nil {
		return nil, err
	}
	if len(raw) != rings || rings <= 0 {
		return nil, fmt.Errorf("elevations length %d does not match rings %d", len(raw), rings)
	}
	elevations := make([]float64, rings)
	for i, elevation := range raw {
		if elevation == nil {
			return nil, fmt.Errorf("missing ring elevation at index %d", i)
		}
		elevations[i] = *elevation
	}
	if err := validateRingElevations(rings, elevations); err != nil {
		return nil, err
	}
	return elevations, nil
}
