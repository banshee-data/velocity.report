package l3grid

import "math"

// ProtectPoseFootprints preserves pre-event occupancy in a replay rebuild.
func (bm *BackgroundManager) ProtectPoseFootprints(boxes []GuardBox) {
	g := bm.Grid
	g.mu.Lock()
	defer g.mu.Unlock()
	// Bound the displacement of each corner under the measured Scott step.
	grown := make([]GuardBox, len(boxes))
	for i, b := range boxes {
		radius := math.Hypot(math.Hypot(b.X, b.Y), b.Z) + math.Hypot(math.Hypot(b.Length, b.Width), b.Height)/2
		margin := 0.04 + 2*radius*math.Sin(0.54*math.Pi/360)
		b.Length += 2 * margin
		b.Width += 2 * margin
		b.Height += 2 * margin
		grown[i] = b
	}
	bm.poseProtection.prepare(grown, 0, 0, g.AzimuthBins)
}

// LockedForeground restricts post-step measurement support to locked cells.
func (bm *BackgroundManager) LockedForeground(points []PointPolar, mask []bool) ([]bool, bool) {
	g := bm.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()
	threshold := g.Params.LockedBaselineThreshold
	if threshold == 0 {
		threshold = DefaultLockedBaselineThreshold
	}
	result := make([]bool, len(mask))
	withheld := false
	for i, p := range points {
		if !mask[i] {
			continue
		}
		ring := p.Channel - 1
		bin := azBin(p.Azimuth, g.AzimuthBins)
		if ring >= 0 && ring < g.Rings && bin >= 0 && bin < g.AzimuthBins {
			result[i] = g.Cells[g.Idx(ring, bin)].LockedAtCount >= uint32(threshold)
		}
		withheld = withheld || !result[i]
	}
	return result, withheld
}
