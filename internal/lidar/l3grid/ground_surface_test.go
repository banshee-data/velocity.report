package l3grid

import (
	"math"
	"testing"
	"time"
)

func TestFitGroundSurfaceRecoversConstantGradeDespiteHighOutliers(t *testing.T) {
	points := make([]PointASC, 0, 36)
	for x := -2; x <= 3; x++ {
		for y := -2; y <= 3; y++ {
			points = append(points, PointASC{X: float64(x), Y: float64(y), Z: .1*float64(x) - .05*float64(y) - 3})
		}
	}
	points = append(points, PointASC{X: 0, Y: 0, Z: 8}, PointASC{X: 1, Y: 1, Z: 9})
	surface, err := FitGroundSurface(points)
	if err != nil {
		t.Fatal(err)
	}
	if math.Abs(surface.A-.1) > .01 || math.Abs(surface.B+.05) > .01 || math.Abs(surface.C+3) > .02 {
		t.Fatalf("surface = %+v, want z=0.1x-0.05y-3", surface)
	}
	if surface.RMSEMetres > .02 {
		t.Fatalf("surface RMSE = %f, want <= .02", surface.RMSEMetres)
	}
}

func TestFitGroundSurfaceRejectsInsufficientAndDegenerateEvidence(t *testing.T) {
	if _, err := FitGroundSurface(nil); err == nil {
		t.Fatal("accepted no evidence")
	}
	points := make([]PointASC, 12)
	for i := range points {
		points[i] = PointASC{X: float64(i), Y: 0, Z: -3}
	}
	if _, err := FitGroundSurface(points); err == nil {
		t.Fatal("accepted a line as a surface")
	}
	if _, err := FitGroundSurfaceFromBackground(nil); err == nil {
		t.Fatal("accepted nil background")
	}
}

func TestFitGroundSurfaceRejectsNonFiniteAndTooNarrowLowEvidence(t *testing.T) {
	points := make([]PointASC, 12)
	for i := range points {
		points[i] = PointASC{X: float64(i), Y: float64(i % 3), Z: -3}
	}
	points[0].Z = math.NaN()
	if _, err := FitGroundSurface(points); err == nil {
		t.Fatal("accepted fewer than twelve finite points")
	}

	// Every z is unique, so the lower quartile cannot make a 12-point
	// surface candidate. This must fail rather than extrapolating a plane
	// from an arbitrarily thin height slice.
	for i := range points {
		points[i] = PointASC{X: float64(i), Y: float64(i % 3), Z: float64(i)}
	}
	if _, err := FitGroundSurface(points); err == nil {
		t.Fatal("accepted too few low-surface candidates")
	}
}

func TestFitGroundSurfaceFromBackgroundFailsClosedBeforeGridEvidence(t *testing.T) {
	manager := NewBackgroundManagerDI(t.Name(), 2, 8, BackgroundParams{}, nil)
	if _, err := FitGroundSurfaceFromBackground(manager); err == nil {
		t.Fatal("accepted an unsettled grid")
	}
	manager.Grid.mu.Lock()
	manager.Grid.SettlingComplete = true
	manager.Grid.mu.Unlock()
	if _, err := FitGroundSurfaceFromBackground(manager); err == nil {
		t.Fatal("accepted a settled grid without ring elevations")
	}
	if err := manager.SetRingElevations([]float64{-0.1, 0.1}); err != nil {
		t.Fatal(err)
	}
	if _, err := FitGroundSurfaceFromBackground(manager); err == nil {
		t.Fatal("accepted a settled but empty grid")
	}
}

// flatRegion returns a 5x5 grid of points at a constant height, standing in
// for one locally flat patch of settled background.
func flatRegion(originX, originY, z float64) []PointASC {
	points := make([]PointASC, 0, 25)
	for x := 0; x < 5; x++ {
		for y := 0; y < 5; y++ {
			points = append(points, PointASC{X: originX + float64(x), Y: originY + float64(y), Z: z})
		}
	}
	return points
}

func TestFitRegionalGroundSurfaceRecoversACrestNoSinglePlaneCanFit(t *testing.T) {
	// Three flat regions in a row: two at -3.0m bracketing one 1m higher, at
	// x=0-4, x=50-54, x=100-104. No single plane fits "up then back down";
	// a global linear fit is pulled toward the symmetric mean of all three
	// (~-2.67m) at every one of them.
	var points []PointASC
	points = append(points, flatRegion(0, 0, -3.0)...)
	points = append(points, flatRegion(50, 0, -2.0)...)
	points = append(points, flatRegion(100, 0, -3.0)...)

	regional, err := FitRegionalGroundSurface(points, 10)
	if err != nil {
		t.Fatal(err)
	}
	if regional.RegionCount != 3 {
		t.Fatalf("region count = %d, want 3 (one per flat patch)", regional.RegionCount)
	}
	for _, tc := range []struct{ x, y, want float64 }{
		{2, 2, -3.0},
		{52, 2, -2.0},
		{102, 2, -3.0},
	} {
		if got := regional.HeightAt(tc.x, tc.y); math.Abs(got-tc.want) > 1e-6 {
			t.Errorf("HeightAt(%.0f,%.0f) = %f, want %f", tc.x, tc.y, got, tc.want)
		}
	}
	// The crest region is exactly where a single global plane cannot keep
	// up: it must be pulled well away from the true -2.0m by the two
	// bracketing regions it shares a plane with.
	if globalAtCrest := regional.Global.HeightAt(52, 2); math.Abs(globalAtCrest-(-2.0)) < 0.3 {
		t.Fatalf("global-only fit at the crest = %f, expected it to miss -2.0m by more than 0.3m", globalAtCrest)
	}
}

func TestFitRegionalGroundSurfaceFallsBackToGlobalForSparseCells(t *testing.T) {
	var points []PointASC
	points = append(points, flatRegion(0, 0, -3.0)...)
	// Ten metres per cell puts these three points in a cell of their own,
	// far short of the twelve a local fit requires.
	points = append(points, PointASC{X: 200, Y: 0, Z: -5.0}, PointASC{X: 201, Y: 0, Z: -5.0}, PointASC{X: 202, Y: 0, Z: -5.0})

	regional, err := FitRegionalGroundSurface(points, 10)
	if err != nil {
		t.Fatal(err)
	}
	if regional.RegionCount != 1 {
		t.Fatalf("region count = %d, want 1 (the sparse cell has too few points to fit its own plane)", regional.RegionCount)
	}
	if got := regional.HeightAt(2, 2); math.Abs(got-(-3.0)) > 1e-6 {
		t.Fatalf("HeightAt in the well-populated region = %f, want -3.0", got)
	}
	if got, want := regional.HeightAt(201, 0), regional.Global.HeightAt(201, 0); got != want {
		t.Fatalf("HeightAt in the sparse region = %f, want the global fallback %f exactly", got, want)
	}
	if plane, ok := regional.RegionAt(2, 2); !ok || math.Abs(plane.HeightAt(2, 2)-(-3.0)) > 1e-6 {
		t.Fatalf("RegionAt in the well-populated region = %+v, %v; want its own plane at -3.0", plane, ok)
	}
	if _, ok := regional.RegionAt(201, 0); ok {
		t.Fatal("RegionAt in the sparse region reports a plane of its own")
	}
}

func TestFitRegionalGroundSurfaceSingleCellMatchesGlobalFit(t *testing.T) {
	points := flatRegion(0, 0, -3.0)
	regional, err := FitRegionalGroundSurface(points, 10)
	if err != nil {
		t.Fatal(err)
	}
	if regional.RegionCount != 1 {
		t.Fatalf("region count = %d, want 1 (every point falls in one cell)", regional.RegionCount)
	}
	// A capture entirely within one region cell has nothing left for that
	// cell's local fit to disagree with the global fit about: both are
	// fit from the exact same points.
	for _, x := range []float64{0, 2, 4} {
		if got, want := regional.HeightAt(x, 2), regional.Global.HeightAt(x, 2); math.Abs(got-want) > 1e-9 {
			t.Fatalf("HeightAt(%.0f,2) = %f, want the global fit's %f", x, got, want)
		}
	}
}

func TestFitRegionalGroundSurfaceDefaultsCellSize(t *testing.T) {
	regional, err := FitRegionalGroundSurface(flatRegion(0, 0, -3.0), 0)
	if err != nil {
		t.Fatal(err)
	}
	if regional.CellMetres != DefaultRegionSizeMetres {
		t.Fatalf("cell size = %f, want the default %f when 0 is passed", regional.CellMetres, DefaultRegionSizeMetres)
	}
}

func TestFitRegionalGroundSurfaceRejectsInsufficientEvidence(t *testing.T) {
	if _, err := FitRegionalGroundSurface(nil, 0); err == nil {
		t.Fatal("accepted no evidence")
	}
}

func TestFitRegionalGroundSurfaceFromBackgroundFailsClosedBeforeGridEvidence(t *testing.T) {
	manager := NewBackgroundManagerDI(t.Name(), 2, 8, BackgroundParams{}, nil)
	if _, err := FitRegionalGroundSurfaceFromBackground(manager, 0); err == nil {
		t.Fatal("accepted an unsettled grid")
	}
	manager.Grid.mu.Lock()
	manager.Grid.SettlingComplete = true
	manager.Grid.mu.Unlock()
	if _, err := FitRegionalGroundSurfaceFromBackground(manager, 0); err == nil {
		t.Fatal("accepted a settled grid without ring elevations")
	}
	if err := manager.SetRingElevations([]float64{-0.1, 0.1}); err != nil {
		t.Fatal(err)
	}
	if _, err := FitRegionalGroundSurfaceFromBackground(manager, 0); err == nil {
		t.Fatal("accepted a settled but empty grid")
	}
	if _, err := FitRegionalGroundSurfaceFromBackground(nil, 0); err == nil {
		t.Fatal("accepted nil manager")
	}
}

// Two neighbouring cells fitted half a metre apart: HeightAt steps by the
// whole disagreement at their shared edge, and a box standing on it would
// hop there. BlendedHeightAt meets each cell's plane at its centre and
// crosses the edge without a step.
func TestBlendedHeightAtHasNoStepAtACellEdge(t *testing.T) {
	var points []PointASC
	points = append(points, flatRegion(2, 2, -2.3)...)  // cell (0, 0), centre (5, 5)
	points = append(points, flatRegion(12, 2, -1.8)...) // cell (1, 0), centre (15, 5)
	regional, err := FitRegionalGroundSurface(points, 10)
	if err != nil {
		t.Fatal(err)
	}
	if regional.RegionCount != 2 {
		t.Fatalf("region count = %d, want 2", regional.RegionCount)
	}
	const eps = 1e-6
	if step := regional.HeightAt(10+eps, 5) - regional.HeightAt(10-eps, 5); math.Abs(step) < 0.4 {
		t.Fatalf("HeightAt steps %.3f m at the edge, want the cells' half-metre disagreement", step)
	}
	if step := regional.BlendedHeightAt(10+eps, 5) - regional.BlendedHeightAt(10-eps, 5); math.Abs(step) > 1e-4 {
		t.Fatalf("BlendedHeightAt steps %.4f m at the edge, want none", step)
	}
	for _, c := range []struct{ x, want float64 }{{5, -2.3}, {15, -1.8}, {10, -2.05}} {
		if got := regional.BlendedHeightAt(c.x, 5); math.Abs(got-c.want) > 1e-6 {
			t.Errorf("BlendedHeightAt(%.0f, 5) = %.4f, want %.4f", c.x, got, c.want)
		}
	}
	if got := (BlendedSurface{Surface: &regional}).HeightAt(15, 5); math.Abs(got-(-1.8)) > 1e-6 {
		t.Fatalf("BlendedSurface.HeightAt = %.4f, want the blended height -1.8", got)
	}
}

func TestBlendedHeightAtWithoutCellsIsTheGlobalPlane(t *testing.T) {
	// A surface built without a cell size (the zero value) has no cells to
	// blend, so it answers as HeightAt does: the global plane.
	s := RegionalGroundSurface{Global: GroundSurface{A: 0.01, C: -2}}
	if got, want := s.BlendedHeightAt(50, 3), s.HeightAt(50, 3); math.Abs(got-want) > 1e-9 {
		t.Fatalf("BlendedHeightAt = %.4f, want the global plane's %.4f", got, want)
	}
}

func TestGroundSurfaceVersionSurvivesSnapshotAndReset(t *testing.T) {
	var absent *BackgroundManager
	if v, ready := absent.GroundSurfaceVersion(); v != 0 || ready {
		t.Fatal("nil manager has a surface version")
	}
	bm := NewBackgroundManager("surface-revision", 1, 10, DefaultBackgroundConfig().ToBackgroundParams(), nil)
	v0, _ := bm.GroundSurfaceVersion()
	if err := bm.SetRingElevations([]float64{-10}); err != nil {
		t.Fatal(err)
	}
	v1, _ := bm.GroundSurfaceVersion()
	if v1 <= v0 {
		t.Fatal("elevation change not versioned")
	}
	p := bm.GetParams()
	if err := bm.SetParams(p); err != nil {
		t.Fatal(err)
	}
	v2, _ := bm.GroundSurfaceVersion()
	if v2 <= v1 {
		t.Fatal("params not versioned")
	}
	if _, err := bm.ProcessFramePolarWithMaskAt([]PointPolar{{Channel: 1, Azimuth: 0, Distance: 10}}, time.Unix(1700000000, 0)); err != nil {
		t.Fatal(err)
	}
	v3, _ := bm.GroundSurfaceVersion()
	if v3 <= v2 {
		t.Fatal("cell updates not versioned")
	}
	bm.Grid.mu.Lock()
	bm.Grid.ChangesSinceSnapshot = 0
	bm.Grid.mu.Unlock()
	if v, _ := bm.GroundSurfaceVersion(); v != v3 {
		t.Fatal("snapshot counter rewound the surface version")
	}
	if err := bm.ResetGrid(); err != nil {
		t.Fatal(err)
	}
	v4, ready := bm.GroundSurfaceVersion()
	if v4 <= v3 || ready {
		t.Fatal("reset did not invalidate surface")
	}
	if err := bm.SetRingElevations(nil); err != nil {
		t.Fatal(err)
	}
	v5, _ := bm.GroundSurfaceVersion()
	if v5 <= v4 {
		t.Fatal("cleared elevations not versioned")
	}
}

// An incomplete or malformed calibration table must not fabricate flat ground,
// even if the remaining good ring alone has enough points to fit a plane.
func TestGroundFitsRequireValidRingElevations(t *testing.T) {
	bm := NewBackgroundManagerDI(t.Name(), 2, 48, BackgroundParams{}, nil)
	g := bm.Grid
	g.mu.Lock()
	g.SettlingComplete = true
	for i := range g.Cells {
		g.Cells[i].AverageRangeMeters = 10
		g.Cells[i].TimesSeenCount = 100
	}
	g.mu.Unlock()

	assertFits := func(want float64) {
		t.Helper()
		if _, ready := bm.GroundSurfaceVersion(); !ready {
			t.Fatal("valid angles and settled background not ready")
		}
		global, err := FitGroundSurfaceFromBackground(bm)
		if err != nil || math.Abs(global.C-want) > 1e-9 {
			t.Fatalf("global = %+v, err = %v; want height %g", global, err, want)
		}
		regional, err := FitRegionalGroundSurfaceFromBackground(bm, 10)
		if err != nil || math.Abs(regional.Global.C-want) > 1e-9 {
			t.Fatalf("regional = %+v, err = %v; want height %g", regional.Global, err, want)
		}
	}
	assertNotReady := func() {
		t.Helper()
		if _, ready := bm.GroundSurfaceVersion(); ready {
			t.Fatal("invalid or absent angles reported ready")
		}
		if _, err := FitGroundSurfaceFromBackground(bm); err == nil {
			t.Fatal("global accepted invalid or absent angles")
		}
		if _, err := FitRegionalGroundSurfaceFromBackground(bm, 10); err == nil {
			t.Fatal("regional accepted invalid or absent angles")
		}
	}
	valid := []float64{-10, -10}
	want := 10 * math.Sin(-10*math.Pi/180)
	if err := bm.SetRingElevations(valid); err != nil {
		t.Fatal(err)
	}
	assertFits(want)
	for _, bad := range []float64{math.NaN(), math.Inf(1), math.Inf(-1), 91, -91} {
		if err := bm.SetRingElevations([]float64{-10, bad}); err == nil {
			t.Fatalf("setter accepted invalid angle %g", bad)
		}
		assertFits(want) // a rejected update must preserve the valid table
		g.mu.Lock()
		g.RingElevations[1] = bad // simulate malformed existing metadata
		g.mu.Unlock()
		assertNotReady()
		if err := bm.SetRingElevations(valid); err != nil {
			t.Fatal(err)
		}
	}
	// Zero degrees is a genuine valid angle, not a missing-value sentinel.
	if err := bm.SetRingElevations([]float64{0, 0}); err != nil {
		t.Fatal(err)
	}
	assertFits(0)
	if err := bm.SetRingElevations(nil); err != nil {
		t.Fatal(err)
	}
	assertNotReady()
}
