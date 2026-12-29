package l3grid

import (
	"bytes"
	"compress/gzip"
	"encoding/gob"
	"fmt"

	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
)

// ExportBgSnapshotToASC decodes a BgSnapshot's grid blob, constructs a temporary
// BackgroundGrid and BackgroundManager, supplies per-ring elevations (preferring
// stored snapshot metadata, then caller-supplied or live elevations), and
// exports the resulting points to an ASC file. Fallbacks are approximate and
// explicitly marked in the file; none establishes capture-specific calibration.
// Returns the path where the file was written.
func ExportBgSnapshotToASC(snap *BgSnapshot, ringElevations []float64) (string, error) {
	if snap == nil {
		return "", fmt.Errorf("nil snapshot")
	}

	// Decode grid blob
	gz, err := gzip.NewReader(bytes.NewReader(snap.GridBlob))
	if err != nil {
		return "", fmt.Errorf("gunzip error: %v", err)
	}
	defer gz.Close()
	var cells []BackgroundCell
	dec := gob.NewDecoder(gz)
	if err := dec.Decode(&cells); err != nil {
		return "", fmt.Errorf("gob decode error: %v", err)
	}

	grid := &BackgroundGrid{
		SensorID:    snap.SensorID,
		Rings:       snap.Rings,
		AzimuthBins: snap.AzimuthBins,
		Cells:       cells,
	}
	mgr := &BackgroundManager{Grid: grid}

	export := func(source string) (string, error) {
		return l2frames.ExportPointsToASC(mgr.ToASCPoints(), " AverageRangeMeters TimesSeenCount", source)
	}

	// Prefer stored metadata, then caller-supplied, then live manager copy.
	if snap.RingElevationsJSON != "" {
		elevs, err := DecodeRingElevations(snap.RingElevationsJSON, grid.Rings)
		if err != nil {
			diagf("Export: invalid snapshot ring elevations for sensor %s: %v; trying approximate fallback", snap.SensorID, err)
		} else {
			if err := mgr.SetRingElevations(elevs); err != nil {
				return "", err
			}
			diagf("Export: used ring elevations embedded in snapshot for sensor %s", snap.SensorID)
			return export("Ring elevations: stored snapshot metadata (not independently calibrated)")
		}
	}

	if ringElevations != nil {
		if err := mgr.SetRingElevations(ringElevations); err == nil {
			diagf("Export: set ring elevations from caller for sensor %s", snap.SensorID)
			return export("Ring elevations: caller fallback (approximate; not capture-bound)")
		}
	}

	if live := GetBackgroundManager(snap.SensorID); live != nil && live.Grid != nil {
		live.Grid.mu.RLock()
		elevCopy := append([]float64(nil), live.Grid.RingElevations...)
		live.Grid.mu.RUnlock()
		if len(elevCopy) == grid.Rings && len(elevCopy) > 0 {
			if err := mgr.SetRingElevations(elevCopy); err != nil {
				diagf("Export: failed to set ring elevations from live manager for sensor %s: %v", snap.SensorID, err)
			} else {
				diagf("Export: copied ring elevations from live BackgroundManager for sensor %s", snap.SensorID)
				return export("Ring elevations: live-manager fallback (approximate; not capture-bound)")
			}
		}
	}

	return export("Ring elevations: unavailable (approximate XY projection; Z = 0)")
}
