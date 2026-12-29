package l3grid

import (
	"fmt"
	"math"
	"sort"
)

// GroundSurface is a local site-frame plane z = AX + BY + C fitted from the
// settled L3 background. It deliberately models only a coarse road surface;
// kerbs, steps and intersecting approaches remain evidence of an ambiguous
// surface rather than an excuse to force one global ground height.
type GroundSurface struct {
	A, B, C       float64
	Support       int
	RMSEMetres    float64
	GradientMetre float64
}

// HeightAt returns the expected ground height at a site-frame position.
func (s GroundSurface) HeightAt(x, y float64) float64 { return s.A*x + s.B*y + s.C }

// FitGroundSurface fits a plane to the low, stable portion of a settled
// background. A first lower-quartile pass excludes most walls and awnings;
// a second fit drops residual outliers. The caller must supply points from a
// settled background, not foreground returns from a live frame.
func FitGroundSurface(points []PointASC) (GroundSurface, error) {
	if len(points) < 12 {
		return GroundSurface{}, fmt.Errorf("at least 12 settled background points are required")
	}
	usable := make([]PointASC, 0, len(points))
	for _, point := range points {
		if finite(point.X) && finite(point.Y) && finite(point.Z) {
			usable = append(usable, point)
		}
	}
	if len(usable) < 12 {
		return GroundSurface{}, fmt.Errorf("settled background has fewer than 12 finite points")
	}
	z := make([]float64, len(usable))
	for i, point := range usable {
		z[i] = point.Z
	}
	sort.Float64s(z)
	cutoff := z[(len(z)-1)/4]
	candidates := make([]PointASC, 0, len(usable)/4)
	for _, point := range usable {
		if point.Z <= cutoff {
			candidates = append(candidates, point)
		}
	}
	if len(candidates) < 12 {
		return GroundSurface{}, fmt.Errorf("settled background has too few low-surface candidates")
	}
	first, err := fitPlane(candidates)
	if err != nil {
		return GroundSurface{}, err
	}
	residuals := make([]float64, len(candidates))
	for i, point := range candidates {
		residuals[i] = math.Abs(point.Z - first.HeightAt(point.X, point.Y))
	}
	sort.Float64s(residuals)
	median := residuals[len(residuals)/2]
	threshold := math.Max(0.05, 3*median)
	inliers := make([]PointASC, 0, len(candidates))
	for _, point := range candidates {
		if math.Abs(point.Z-first.HeightAt(point.X, point.Y)) <= threshold {
			inliers = append(inliers, point)
		}
	}
	if len(inliers) < 12 {
		return GroundSurface{}, fmt.Errorf("ground fit rejected too many settled background points")
	}
	return fitPlane(inliers)
}

// FitGroundSurfaceFromBackground turns the settled L3 grid into the points
// used for the fit. It fails closed until the grid has ring elevations and has
// declared itself settled: projecting a 2D range grid onto z=0 would fabricate
// a flat surface precisely where the remedy is needed.
func FitGroundSurfaceFromBackground(manager *BackgroundManager) (GroundSurface, error) {
	points, err := groundFitPoints(manager)
	if err != nil {
		return GroundSurface{}, err
	}
	return FitGroundSurface(points)
}

// groundFitPoints checks readiness and projects the same locked snapshot.
// An absent or invalid ring table must not invoke the XY-only export fallback.
// A valid table permits geometry in the configured frame, not a diagnosis of
// beam calibration or independently measured absolute height.
func groundFitPoints(manager *BackgroundManager) ([]PointASC, error) {
	if manager == nil || manager.Grid == nil {
		return nil, fmt.Errorf("background manager or grid is nil")
	}
	g := manager.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()
	if !g.SettlingComplete {
		return nil, fmt.Errorf("background is not settled")
	}
	if err := validateRingElevations(g.Rings, g.RingElevations); err != nil {
		return nil, err
	}
	return g.toASCPointsLocked(), nil
}

func validateRingElevations(rings int, elevations []float64) error {
	if rings <= 0 || len(elevations) != rings {
		return fmt.Errorf("elevations length %d does not match rings %d", len(elevations), rings)
	}
	for i, elevation := range elevations {
		if !finite(elevation) || elevation < -90 || elevation > 90 {
			return fmt.Errorf("invalid ring elevation at index %d", i)
		}
	}
	return nil
}

func fitPlane(points []PointASC) (GroundSurface, error) {
	var sx, sy, sz, sxx, syy, sxy, sxz, syz float64
	for _, point := range points {
		sx += point.X
		sy += point.Y
		sz += point.Z
		sxx += point.X * point.X
		syy += point.Y * point.Y
		sxy += point.X * point.Y
		sxz += point.X * point.Z
		syz += point.Y * point.Z
	}
	n := float64(len(points))
	// Solve normal equations for [A B C] with Cramer's rule. This small,
	// deterministic system avoids a dependency on a general matrix package.
	det := sxx*(syy*n-sy*sy) - sxy*(sxy*n-sy*sx) + sx*(sxy*sy-syy*sx)
	if math.Abs(det) < 1e-9 {
		return GroundSurface{}, fmt.Errorf("ground candidates do not span a surface")
	}
	detA := sxz*(syy*n-sy*sy) - sxy*(syz*n-sy*sz) + sx*(syz*sy-syy*sz)
	detB := sxx*(syz*n-sy*sz) - sxz*(sxy*n-sy*sx) + sx*(sxy*sz-syz*sx)
	detC := sxx*(syy*sz-syz*sy) - sxy*(sxy*sz-syz*sx) + sxz*(sxy*sy-syy*sx)
	surface := GroundSurface{A: detA / det, B: detB / det, C: detC / det, Support: len(points)}
	var sumSq float64
	for _, point := range points {
		delta := point.Z - surface.HeightAt(point.X, point.Y)
		sumSq += delta * delta
	}
	surface.RMSEMetres = math.Sqrt(sumSq / float64(len(points)))
	surface.GradientMetre = math.Hypot(surface.A, surface.B)
	return surface, nil
}

func finite(value float64) bool { return !math.IsNaN(value) && !math.IsInf(value, 0) }

// DefaultRegionSizeMetres is the per-side size of a ground-plane region cell
// when the caller does not specify one. Large enough that a typical settled
// background gives a cell 12+ points to fit its own plane; small enough to
// separate a road segment from an adjoining driveway apron or shoulder at a
// grade change.
const DefaultRegionSizeMetres = 10.0

// regionKey identifies one square cell of a region grid, floor-divided from a
// site-frame position by the grid's cell size. Two positions share a key
// exactly when they fall in the same cell, so the map lookup is deterministic
// and independent of point insertion order.
type regionKey struct{ ix, iy int }

func regionKeyFor(x, y, cellMetres float64) regionKey {
	return regionKey{ix: int(math.Floor(x / cellMetres)), iy: int(math.Floor(y / cellMetres))}
}

// RegionalGroundSurface generalises GroundSurface from one plane for the
// whole capture to a grid of independently fitted local planes, so a crest,
// valley, or a driveway apron meeting the road at a different grade does not
// have to share one global slope. A cell without enough settled background
// points to fit its own plane falls back to Global, so this is a strict
// generalisation of the single-plane fit: a capture small enough to fit one
// cell behaves exactly as GroundSurface did.
type RegionalGroundSurface struct {
	CellMetres float64
	Global     GroundSurface
	// RegionCount is the number of cells with their own locally-fitted
	// plane, for logging; it does not include cells served by Global.
	RegionCount int
	regions     map[regionKey]GroundSurface
}

// HeightAt returns the expected ground height at a site-frame position: the
// local region's plane if one was fitted, otherwise Global's.
func (s RegionalGroundSurface) HeightAt(x, y float64) float64 {
	if s.CellMetres <= 0 {
		return s.Global.HeightAt(x, y)
	}
	if surface, ok := s.regions[regionKeyFor(x, y, s.CellMetres)]; ok {
		return surface.HeightAt(x, y)
	}
	return s.Global.HeightAt(x, y)
}

// RegionAt returns the plane fitted for the cell holding a site-frame
// position, and whether that cell has one of its own; a cell without one is
// served by Global.
func (s RegionalGroundSurface) RegionAt(x, y float64) (GroundSurface, bool) {
	if s.CellMetres <= 0 {
		return GroundSurface{}, false
	}
	surface, ok := s.regions[regionKeyFor(x, y, s.CellMetres)]
	return surface, ok
}

// BlendedHeightAt is HeightAt without its steps. Each cell's plane is fitted
// on its own, so neighbouring planes can disagree at their shared edge, and
// HeightAt steps there by the disagreement: up to 0.4 m on kirk0, where it
// was most of what moved a box stood on the surface. This blends the planes
// of the four cells whose centres surround the position, each evaluated at
// the position, with bilinear weights from its distance to their centres, so
// it is continuous everywhere and equals HeightAt at a cell's centre. A cell
// without its own plane contributes Global's.
func (s RegionalGroundSurface) BlendedHeightAt(x, y float64) float64 {
	c := s.CellMetres
	if c <= 0 {
		return s.HeightAt(x, y)
	}
	fx, fy := x/c-0.5, y/c-0.5
	ix, iy := math.Floor(fx), math.Floor(fy)
	tx, ty := fx-ix, fy-iy
	at := func(i, j float64) float64 {
		if surface, ok := s.regions[regionKey{ix: int(i), iy: int(j)}]; ok {
			return surface.HeightAt(x, y)
		}
		return s.Global.HeightAt(x, y)
	}
	return (1-tx)*(1-ty)*at(ix, iy) + tx*(1-ty)*at(ix+1, iy) +
		(1-tx)*ty*at(ix, iy+1) + tx*ty*at(ix+1, iy+1)
}

// BlendedSurface queries a regional surface through BlendedHeightAt, for a
// reader that needs a continuous height, such as the published box's base,
// rather than the clip's per-cell planes.
type BlendedSurface struct{ Surface *RegionalGroundSurface }

// HeightAt is the surface's BlendedHeightAt.
func (b BlendedSurface) HeightAt(x, y float64) float64 { return b.Surface.BlendedHeightAt(x, y) }

// FitRegionalGroundSurface fits one global plane exactly as FitGroundSurface
// does, then independently re-fits every cellMetres x cellMetres cell that
// has at least enough settled background points of its own, using the same
// two-pass robust method per cell. cellMetres <= 0 uses
// DefaultRegionSizeMetres. Fails exactly when FitGroundSurface would: the
// global fit is not optional, since every cell without its own evidence
// depends on it.
func FitRegionalGroundSurface(points []PointASC, cellMetres float64) (RegionalGroundSurface, error) {
	global, err := FitGroundSurface(points)
	if err != nil {
		return RegionalGroundSurface{}, err
	}
	if cellMetres <= 0 {
		cellMetres = DefaultRegionSizeMetres
	}

	byCell := make(map[regionKey][]PointASC)
	for _, point := range points {
		if !finite(point.X) || !finite(point.Y) || !finite(point.Z) {
			continue
		}
		key := regionKeyFor(point.X, point.Y, cellMetres)
		byCell[key] = append(byCell[key], point)
	}

	regions := make(map[regionKey]GroundSurface, len(byCell))
	for key, cellPoints := range byCell {
		surface, err := FitGroundSurface(cellPoints)
		if err != nil {
			// Too few points, or too narrow a height band, to trust a
			// cell-local fit. Leave this cell to the global fallback
			// rather than extrapolating from thin per-cell evidence.
			continue
		}
		regions[key] = surface
	}

	return RegionalGroundSurface{
		CellMetres:  cellMetres,
		Global:      global,
		RegionCount: len(regions),
		regions:     regions,
	}, nil
}

// FitRegionalGroundSurfaceFromBackground is FitGroundSurfaceFromBackground's
// regional counterpart: it applies the same settling and ring-elevation
// guards before turning the background into per-cell plane fits.
func FitRegionalGroundSurfaceFromBackground(manager *BackgroundManager, cellMetres float64) (RegionalGroundSurface, error) {
	points, err := groundFitPoints(manager)
	if err != nil {
		return RegionalGroundSurface{}, err
	}
	return FitRegionalGroundSurface(points, cellMetres)
}

// GroundSurfaceVersion returns the fit input's revision and readiness. A settled
// grid without valid ring elevations is not ready, so consumers clear cached fits.
// Unlike ChangesSinceSnapshot, persistence cannot rewind this revision.
func (bm *BackgroundManager) GroundSurfaceVersion() (uint64, bool) {
	if bm == nil || bm.Grid == nil {
		return 0, false
	}
	g := bm.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()
	return g.surfaceRevision, g.SettlingComplete && validateRingElevations(g.Rings, g.RingElevations) == nil
}
