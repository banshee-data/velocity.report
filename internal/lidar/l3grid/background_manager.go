package l3grid

import (
	"fmt"
	"math"
	"sync"
	"sync/atomic"
	"time"

	"github.com/banshee-data/velocity.report/internal/monitoring"
)

// BackgroundManager handles automatic persistence following schema lidar_bg_snapshot pattern
type BackgroundManager struct {
	Grid            *BackgroundGrid
	SettlingTimer   *time.Timer
	PersistTimer    *time.Timer
	HasSettled      bool
	LastPersistTime time.Time
	StartTime       time.Time

	// Persistence callback to main app - should save to schema lidar_bg_snapshot table
	PersistCallback func(snapshot *BgSnapshot) error
	// store retains the BgStore reference for region persistence and restoration.
	// When the store also implements RegionStore, regions are persisted on settling
	// completion and can be restored on subsequent PCAP runs.
	store BgStore
	// enableDiagnostics controls whether this manager emits high-frequency
	// trace / monitoring diagnostics (per-frame processing logs) via the
	// shared monitoring logger. Human-readable diagnostic logs are enabled
	// separately via SetLogWriters on the owning manager. Default: false.
	// Accessed atomically — use SetEnableDiagnostics / enableDiagnostics.Load().
	enableDiagnostics atomic.Bool
	// frameProcessCount tracks the number of ProcessFramePolar calls for rate-limited diagnostics.
	// Accessed atomically to allow concurrent ProcessFramePolar invocations.
	frameProcessCount int64
	// noRegionRestore and noRegionPersist switch off the region store's two
	// uses: restoring a persisted region map and grid ten frames into
	// settling, and persisting them when settling completes. Both false, the
	// zero value, is live input's behaviour; SetRegionStoreUse sets them.
	noRegionRestore atomic.Bool
	noRegionPersist atomic.Bool

	// replayMode disables foreground-output suppression during warmup. It leaves
	// the background model parameters unchanged, allowing offline tools to use
	// the same tuning as live while still detecting a capture that starts moving.
	replayMode atomic.Bool

	// maskBuf is a reusable buffer for ProcessFramePolarWithMask to avoid
	// allocating a new []bool (69k elements, ~69 KB) every frame.
	// Safe because the pipeline callback runs synchronously on a single goroutine.
	maskBuf []bool

	// traceOn and trace are the per-return decision trace (decision_trace.go).
	traceOn atomic.Bool
	trace   []DecisionRecord

	// refine is foreground refinement's state (foreground_refine.go), used
	// only when Params.ForegroundRefine is set.
	refine foregroundRefine

	// supportScratch holds the support filter's per-frame buffers, reused for
	// the same reason as maskBuf. Only used when Params.SupportFilter is set.
	supportScratch supportFilterScratch

	// The track guard's state (Params.TrackGuard; see track_guard.go), all
	// guarded by Grid.mu. trackHolds are the boxes SetTrackHolds gave, as
	// they stood at trackHoldsAt; holdSet is the frame's prepared copy;
	// heldMask the frame's held returns, heldAny whether there were any; and
	// heldUntil, per cell, the end of the cell's cool-down.
	poseProtection boxSet
	trackHolds     []GuardBox
	trackHoldsAt   int64
	holdSet        boxSet
	heldMask       []bool
	heldAny        bool
	heldUntil      []int64

	// SourcePath stores the current data source path (e.g., PCAP filename).
	// Used for region restoration: matching by source path is faster and more
	// reliable than scene hash matching during early settling.
	// Protected by sourceMu.
	sourcePath string
	sourceMu   sync.RWMutex
}

// GetParams returns a copy of the BackgroundParams for the manager's grid.
func (bm *BackgroundManager) GetParams() BackgroundParams {
	if bm == nil || bm.Grid == nil {
		return BackgroundParams{}
	}
	g := bm.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()
	return g.Params
}

// SetParams replaces the manager's BackgroundParams atomically.
func (bm *BackgroundManager) SetParams(p BackgroundParams) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params = p
	g.surfaceRevision++
	g.mu.Unlock()
	return nil
}

// SetReplayMode toggles offline replay behaviour. Replay mode only prevents
// warmup from suppressing foreground output; it does not alter L3 tuning.
func (bm *BackgroundManager) SetReplayMode(enabled bool) {
	if bm != nil {
		bm.replayMode.Store(enabled)
	}
}

// IsReplayMode reports whether foreground warmup suppression is disabled.
func (bm *BackgroundManager) IsReplayMode() bool {
	return bm != nil && bm.replayMode.Load()
}

// SetNoiseRelativeFraction safely updates the NoiseRelativeFraction parameter.
func (bm *BackgroundManager) SetNoiseRelativeFraction(v float32) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.NoiseRelativeFraction = v
	g.mu.Unlock()
	return nil
}

// SetDisableRegionOverrides switches the per-region parameter overrides off
// or on (gap analysis B8). See BackgroundParams.DisableRegionOverrides.
func (bm *BackgroundManager) SetDisableRegionOverrides(v bool) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.DisableRegionOverrides = v
	g.mu.Unlock()
	return nil
}

// SetRegionOverrideScope limits the region overrides to the volatile or the
// quiet terciles (replay experiments region_overrides_volatile_only and
// region_overrides_quiet_only). See BackgroundParams.RegionOverrideScope.
func (bm *BackgroundManager) SetRegionOverrideScope(v RegionOverrideScope) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	if v < RegionOverrideScopeAll || v > RegionOverrideScopeQuiet {
		return fmt.Errorf("invalid region override scope %d", v)
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.RegionOverrideScope = v
	g.mu.Unlock()
	return nil
}

// SetRegionOverridesByCellTercile serves each settled cell the overrides of
// its own variance tercile rather than its merged region's (replay experiment
// region_overrides_cell_tercile). See
// BackgroundParams.RegionOverridesByCellTercile.
func (bm *BackgroundManager) SetRegionOverridesByCellTercile(v bool) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.RegionOverridesByCellTercile = v
	g.mu.Unlock()
	return nil
}

// SetRegionStoreUse sets whether settling may restore a persisted region map
// and grid by source path or scene signature, and whether a completed settle
// persists one. Live input uses both, which is what the store is for: a
// sensor restarted on a scene it knows skips settling. A PCAP replay uses
// neither, so it runs from its own packets whatever the database holds; a
// replay with a settling pass persists its own settle, which the recorded
// pass then reloads explicitly (l3bg0021).
func (bm *BackgroundManager) SetRegionStoreUse(restore, persist bool) {
	if bm == nil {
		return
	}
	bm.noRegionRestore.Store(!restore)
	bm.noRegionPersist.Store(!persist)
}

// RegionStoreUse reports what SetRegionStoreUse last set: whether settling may
// restore a persisted region map, and whether a completed settle persists one.
func (bm *BackgroundManager) RegionStoreUse() (restore, persist bool) {
	if bm == nil {
		return false, false
	}
	return !bm.noRegionRestore.Load(), !bm.noRegionPersist.Load()
}

// SetSettlingRelativeSpreadRatio judges the spread delta against ratio times
// the mean spread (replay experiment settling_relative_0075). See
// BackgroundParams.SettlingRelativeSpreadRatio.
func (bm *BackgroundManager) SetSettlingRelativeSpreadRatio(ratio float64) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	if ratio < 0 {
		return fmt.Errorf("settling relative spread ratio %g is negative", ratio)
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.SettlingRelativeSpreadRatio = ratio
	g.mu.Unlock()
	return nil
}

// SetSettlingHonestFirstCheck makes the first convergence check after a reset
// fail on its unmeasured spread delta (replay experiment settling_honest). See
// BackgroundParams.SettlingHonestFirstCheck.
func (bm *BackgroundManager) SetSettlingHonestFirstCheck(v bool) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.SettlingHonestFirstCheck = v
	g.mu.Unlock()
	return nil
}

// SetVolatileWindowCapMetres bounds each acceptance window of a volatile
// override at the larger of the cell's global window and v metres, or
// switches the bound off with zero (replay experiments volatile_window_cap_1m
// and volatile_window_cap_2m). A negative or non-finite cap is refused. See
// BackgroundParams.VolatileWindowCapMetres.
func (bm *BackgroundManager) SetVolatileWindowCapMetres(v float64) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	if v < 0 || math.IsNaN(v) || math.IsInf(v, 0) {
		return fmt.Errorf("invalid volatile window cap %v m", v)
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.VolatileWindowCapMetres = v
	g.mu.Unlock()
	return nil
}

// SetSupportFilter switches the range-image support filter on with the given
// parameters, or off with nil (the beam-wise review's E4; replay experiment
// support_filter). See BackgroundParams.SupportFilter.
func (bm *BackgroundManager) SetSupportFilter(p *SupportFilterParams) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	if p != nil && (p.VertNeighbours < 0 || p.HorNeighbours < 0 || p.MinSupport < 1 || p.TauBaseMetres < 0 || p.TauSlope < 0) {
		return fmt.Errorf("invalid support filter params %+v", *p)
	}
	g := bm.Grid
	g.mu.Lock()
	if p == nil {
		g.Params.SupportFilter = nil
	} else {
		cp := *p
		g.Params.SupportFilter = &cp
	}
	g.mu.Unlock()
	return nil
}

// SetClosenessSensitivityMultiplier safely updates the ClosenessSensitivityMultiplier parameter.
func (bm *BackgroundManager) SetClosenessSensitivityMultiplier(v float32) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.ClosenessSensitivityMultiplier = v
	g.mu.Unlock()
	return nil
}

// SetNeighbourConfirmationCount safely updates the NeighbourConfirmationCount parameter.
func (bm *BackgroundManager) SetNeighbourConfirmationCount(v int) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.NeighbourConfirmationCount = v
	g.mu.Unlock()
	return nil
}

// SetSeedFromFirstObservation toggles seeding empty cells from the first observation.
func (bm *BackgroundManager) SetSeedFromFirstObservation(v bool) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.SeedFromFirstObservation = v
	g.mu.Unlock()
	return nil
}

// SetWarmupParams updates settle duration/frame requirements.
func (bm *BackgroundManager) SetWarmupParams(durationNanos int64, minFrames int) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.WarmupDurationNanos = durationNanos
	g.Params.WarmupMinFrames = minFrames
	g.mu.Unlock()
	return nil
}

// SetPostSettleUpdateFraction updates the post-settle alpha.
func (bm *BackgroundManager) SetPostSettleUpdateFraction(v float32) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	g.Params.PostSettleUpdateFraction = v
	g.mu.Unlock()
	return nil
}

// SetForegroundClusterParams updates the minimum cluster size and eps used for foreground gating.
func (bm *BackgroundManager) SetForegroundClusterParams(minPts int, eps float32) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	if minPts > 0 {
		g.Params.ForegroundMinClusterPoints = minPts
	}
	if eps > 0 {
		g.Params.ForegroundDBSCANEps = eps
	}
	g.mu.Unlock()
	return nil
}

// SetEnableDiagnostics toggles emission of diagnostics for this manager.
// Safe for concurrent use.
func (bm *BackgroundManager) SetEnableDiagnostics(v bool) {
	if bm == nil {
		return
	}
	bm.enableDiagnostics.Store(v)
}

// GetEnableDiagnostics returns whether diagnostics are enabled for this manager.
// Safe for concurrent use.
func (bm *BackgroundManager) GetEnableDiagnostics() bool {
	if bm == nil {
		return false
	}
	return bm.enableDiagnostics.Load()
}

// SetSourcePath sets the current data source path (e.g., PCAP filename).
// This is used for region restoration: when processing the same PCAP file
// again, regions can be restored immediately by matching the source path.
func (bm *BackgroundManager) SetSourcePath(path string) {
	if bm == nil {
		return
	}
	bm.sourceMu.Lock()
	bm.sourcePath = path
	bm.sourceMu.Unlock()
	diagf("[BackgroundManager] Source path set to: %s", path)
}

// GetSourcePath returns the current data source path.
func (bm *BackgroundManager) GetSourcePath() string {
	if bm == nil {
		return ""
	}
	bm.sourceMu.RLock()
	defer bm.sourceMu.RUnlock()
	return bm.sourcePath
}

// AcceptanceMetrics exposes the acceptance/rejection counts per range bucket.
type AcceptanceMetrics struct {
	BucketsMeters []float64
	AcceptCounts  []int64
	RejectCounts  []int64
}

// GetAcceptanceMetrics returns a snapshot of the acceptance metrics. The
// returned slices are copies and safe for the caller to inspect without
// further synchronization.
func (bm *BackgroundManager) GetAcceptanceMetrics() *AcceptanceMetrics {
	if bm == nil || bm.Grid == nil {
		return &AcceptanceMetrics{}
	}
	g := bm.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()
	if len(g.AcceptanceBucketsMeters) == 0 {
		return &AcceptanceMetrics{}
	}
	buckets := make([]float64, len(g.AcceptanceBucketsMeters))
	copy(buckets, g.AcceptanceBucketsMeters)
	accept := make([]int64, len(g.AcceptByRangeBuckets))
	copy(accept, g.AcceptByRangeBuckets)
	reject := make([]int64, len(g.RejectByRangeBuckets))
	copy(reject, g.RejectByRangeBuckets)
	return &AcceptanceMetrics{BucketsMeters: buckets, AcceptCounts: accept, RejectCounts: reject}
}

// ResetAcceptanceMetrics zeros the acceptance/rejection counters for the grid.
// This is intended for clean A/B testing when tuning parameters.
func (bm *BackgroundManager) ResetAcceptanceMetrics() error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	defer g.mu.Unlock()
	if len(g.AcceptByRangeBuckets) != len(g.AcceptanceBucketsMeters) {
		g.AcceptByRangeBuckets = make([]int64, len(g.AcceptanceBucketsMeters))
	} else {
		for i := range g.AcceptByRangeBuckets {
			g.AcceptByRangeBuckets[i] = 0
		}
	}
	if len(g.RejectByRangeBuckets) != len(g.AcceptanceBucketsMeters) {
		g.RejectByRangeBuckets = make([]int64, len(g.AcceptanceBucketsMeters))
	} else {
		for i := range g.RejectByRangeBuckets {
			g.RejectByRangeBuckets[i] = 0
		}
	}
	return nil
}

// GridStatus returns a simple snapshot of grid-level statistics useful for
// debugging settling behavior. The returned map includes total_cells, frozen_cells,
// a times-seen distribution (string->count) and foreground/background counters.
func (bm *BackgroundManager) GridStatus() map[string]interface{} {
	if bm == nil || bm.Grid == nil {
		return nil
	}
	g := bm.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()

	total := len(g.Cells)
	frozen := 0
	timesSeenDist := map[string]int{}
	for _, c := range g.Cells {
		if c.FrozenUntilUnixNanos > time.Now().UnixNano() {
			frozen++
		}
		key := fmt.Sprintf("%d", c.TimesSeenCount)
		timesSeenDist[key]++
	}

	return map[string]interface{}{
		"total_cells":      total,
		"frozen_cells":     frozen,
		"times_seen_dist":  timesSeenDist,
		"foreground_count": g.ForegroundCount,
		"background_count": g.BackgroundCount,
	}
}

// SettlingStatus describes how far the background grid is through settling.
//
// Until it completes there is no usable background, so foreground extraction
// yields nothing and the visualiser shows an empty scene. That looks
// indistinguishable from a broken sensor, which is why the progress is
// reported rather than left to be inferred from an empty screen.
type SettlingStatus struct {
	Complete bool
	// Elapsed is how long the grid has been settling. Reported alongside the
	// fraction because a percentage of an unknown total tells an operator
	// nothing about how long they are waiting.
	Elapsed time.Duration
	// Progress runs 0..1. Settling needs both a minimum frame count and a
	// minimum duration, so this is whichever of the two is furthest from being
	// satisfied — the one still holding completion up.
	Progress float64
}

// SettlingStatus reports the grid's settling progress. Safe to call
// concurrently with ProcessFramePolar.
func (bm *BackgroundManager) SettlingStatus() SettlingStatus {
	if bm == nil || bm.Grid == nil {
		return SettlingStatus{}
	}
	g := bm.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()

	elapsed := time.Duration(0)
	if !bm.StartTime.IsZero() {
		elapsed = time.Since(bm.StartTime)
	}

	if g.SettlingComplete {
		return SettlingStatus{Complete: true, Progress: 1, Elapsed: elapsed}
	}

	// Nothing has been processed yet: StartTime is only set on the first frame,
	// and WarmupFramesRemaining is still at its zero value, which means
	// "uninitialised" rather than "no frames left to wait for". Reading it as
	// the latter reported a grid that had not seen a single frame as fully
	// settled.
	if bm.StartTime.IsZero() {
		return SettlingStatus{}
	}

	progress := 1.0
	if g.Params.WarmupMinFrames > 0 {
		done := g.Params.WarmupMinFrames - g.WarmupFramesRemaining
		progress = math.Min(progress, float64(done)/float64(g.Params.WarmupMinFrames))
	}
	if g.Params.WarmupDurationNanos > 0 {
		elapsed := time.Since(bm.StartTime).Nanoseconds()
		progress = math.Min(progress, float64(elapsed)/float64(g.Params.WarmupDurationNanos))
	}
	if progress < 0 {
		progress = 0
	}
	if progress > 1 {
		progress = 1
	}
	return SettlingStatus{Progress: progress, Elapsed: elapsed}
}

// IsSettlingComplete returns whether the background grid has completed settling.
// It acquires a read lock internally so it is safe to call concurrently with
// ProcessFramePolar.
func (bm *BackgroundManager) IsSettlingComplete() bool {
	if bm == nil || bm.Grid == nil {
		return false
	}
	g := bm.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()
	return g.SettlingComplete
}

// RegionsIdentified reports whether the region manager has identified (or
// restored) its regions, the map the per-region overrides read. It acquires
// a read lock internally, like IsSettlingComplete.
func (bm *BackgroundManager) RegionsIdentified() bool {
	if bm == nil || bm.Grid == nil {
		return false
	}
	g := bm.Grid
	g.mu.RLock()
	defer g.mu.RUnlock()
	return g.RegionMgr != nil && g.RegionMgr.IdentificationComplete
}

// ResetGrid zeros per-cell stats (AverageRangeMeters, RangeSpreadMeters, TimesSeenCount,
// LastUpdateUnixNanos, FrozenUntilUnixNanos) and acceptance counters. Intended for
// testing and A/B sweeps only.
func (bm *BackgroundManager) ResetGrid() error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	g := bm.Grid
	g.mu.Lock()
	defer g.mu.Unlock()
	g.surfaceRevision++

	// Reset BackgroundManager timing state
	bm.StartTime = time.Time{} // Reset to zero value
	bm.HasSettled = false
	// A reset grid has held nothing: no cell is cooling down.
	bm.poseProtection = boxSet{}
	clear(bm.heldUntil)
	// Nor has a reset grid an envelope or a run of far returns: left set, a
	// replay would depend on the source before it.
	clear(bm.refine.nearEnvelope)
	clear(bm.refine.farRun)
	clear(bm.refine.farRange)

	// Count nonzero cells BEFORE reset (Log A: grid reset diagnostics)
	nonzeroBefore := 0
	for i := range g.Cells {
		if g.Cells[i].AverageRangeMeters != 0 || g.Cells[i].RangeSpreadMeters != 0 || g.Cells[i].TimesSeenCount != 0 {
			nonzeroBefore++
		}
	}

	for i := range g.Cells {
		g.Cells[i].AverageRangeMeters = 0
		g.Cells[i].RangeSpreadMeters = 0
		g.Cells[i].TimesSeenCount = 0
		g.Cells[i].LastUpdateUnixNanos = 0
		g.Cells[i].FrozenUntilUnixNanos = 0
		// Also reset foreground tracking and locked baseline fields
		g.Cells[i].RecentForegroundCount = 0
		g.Cells[i].LockedBaseline = 0
		g.Cells[i].LockedSpread = 0
		g.Cells[i].LockedAtCount = 0
	}
	for i := range g.AcceptByRangeBuckets {
		g.AcceptByRangeBuckets[i] = 0
		g.RejectByRangeBuckets[i] = 0
	}
	g.ChangesSinceSnapshot = 0
	g.ForegroundCount = 0
	g.BackgroundCount = 0
	g.nonzeroCellCount = 0

	// Reset the convergence evaluation's state. Left set, the first check
	// after a reset compared this grid's spreads against the previous
	// source's, so a reused manager settled differently from a new one: at
	// the warm-up ceiling where a new one settles at its first check
	// (l3bg0020).
	g.prevSpreads = nil
	g.prevRegionIDs = nil
	g.settlingCheckCounter = 0
	g.settlingAnnounced = false
	g.settlingChecks = nil
	g.settledAfter, g.settledOnConvergence, g.settledRecorded = 0, false, false
	g.LastObservedNoiseRel = 0

	// Reset settling state for region identification
	g.SettlingComplete = false
	// Reset WarmupFramesRemaining to 0 so ProcessFramePolar reinitializes it on next call
	g.WarmupFramesRemaining = 0
	// Allow region restoration attempt on next settling cycle
	g.regionRestoreAttempted = false

	// Reset region manager to allow re-identification
	if g.RegionMgr != nil {
		g.RegionMgr = NewRegionManager(g.Rings, g.AzimuthBins)
	}

	// Count nonzero cells AFTER reset (should be 0)
	nonzeroAfter := 0
	for i := range g.Cells {
		if g.Cells[i].AverageRangeMeters != 0 || g.Cells[i].RangeSpreadMeters != 0 || g.Cells[i].TimesSeenCount != 0 {
			nonzeroAfter++
		}
	}

	// Log with timestamp and counts
	diagf("[ResetGrid] sensor=%s nonzero_before=%d nonzero_after=%d total_cells=%d timestamp=%d",
		g.SensorID, nonzeroBefore, nonzeroAfter, len(g.Cells), time.Now().UnixNano())

	return nil
}

// Simple registry for BackgroundManager instances keyed by SensorID.
// This allows an external API to look up managers and trigger persistence.
var (
	bgMgrRegistry   = map[string]*BackgroundManager{}
	bgMgrRegistryMu = &sync.RWMutex{}
)

// RegisterBackgroundManager registers a BackgroundManager for a sensor ID.
func RegisterBackgroundManager(sensorID string, mgr *BackgroundManager) {
	if sensorID == "" || mgr == nil {
		return
	}
	bgMgrRegistryMu.Lock()
	defer bgMgrRegistryMu.Unlock()
	bgMgrRegistry[sensorID] = mgr
}

// GetBackgroundManager returns a registered manager or nil
func GetBackgroundManager(sensorID string) *BackgroundManager {
	bgMgrRegistryMu.RLock()
	defer bgMgrRegistryMu.RUnlock()
	return bgMgrRegistry[sensorID]
}

// NewBackgroundManager creates a BackgroundGrid and manager, registers it under sensorID,
// and optionally wires a BgStore for persistence (sets PersistCallback to call Persist).
func NewBackgroundManager(sensorID string, rings, azBins int, params BackgroundParams, store BgStore) *BackgroundManager {
	if sensorID == "" || rings <= 0 || azBins <= 0 {
		return nil
	}
	cells := make([]BackgroundCell, rings*azBins)
	grid := &BackgroundGrid{
		SensorID:    sensorID,
		SensorFrame: FrameID(sensorID),
		Rings:       rings,
		AzimuthBins: azBins,
		Cells:       cells,
		Params:      params,
		RegionMgr:   NewRegionManager(rings, azBins), // Initialize region manager
	}
	mgr := &BackgroundManager{Grid: grid, store: store}
	grid.Manager = mgr

	// initialize simple acceptance metric buckets (meters)
	grid.AcceptanceBucketsMeters = []float64{1, 2, 4, 8, 10, 12, 16, 20, 50, 100, 200}
	grid.AcceptByRangeBuckets = make([]int64, len(grid.AcceptanceBucketsMeters))
	grid.RejectByRangeBuckets = make([]int64, len(grid.AcceptanceBucketsMeters))

	// If a store is provided, set PersistCallback to call Persist which will serialize and write
	if store != nil {
		mgr.PersistCallback = func(s *BgSnapshot) error {
			// use provided reason when present
			reason := "manual"
			if s != nil && s.SnapshotReason != "" {
				reason = s.SnapshotReason
			}
			return mgr.Persist(store, reason)
		}
	} else {
		// Explicit runtime log to indicate persistence is disabled for this manager
		opsf("BackgroundManager for sensor '%s' created without a BgStore: persistence disabled", sensorID)
	}

	RegisterBackgroundManager(sensorID, mgr)
	return mgr
}

// NewBackgroundManagerDI creates a BackgroundManager without registering it
// in the global registry. Prefer this constructor when wiring dependencies
// explicitly via pipeline.SensorRuntime.
func NewBackgroundManagerDI(sensorID string, rings, azBins int, params BackgroundParams, store BgStore) *BackgroundManager {
	if sensorID == "" || rings <= 0 || azBins <= 0 {
		return nil
	}
	cells := make([]BackgroundCell, rings*azBins)
	grid := &BackgroundGrid{
		SensorID:    sensorID,
		SensorFrame: FrameID(sensorID),
		Rings:       rings,
		AzimuthBins: azBins,
		Cells:       cells,
		Params:      params,
		RegionMgr:   NewRegionManager(rings, azBins),
	}
	mgr := &BackgroundManager{Grid: grid, store: store}
	grid.Manager = mgr

	grid.AcceptanceBucketsMeters = []float64{1, 2, 4, 8, 10, 12, 16, 20, 50, 100, 200}
	grid.AcceptByRangeBuckets = make([]int64, len(grid.AcceptanceBucketsMeters))
	grid.RejectByRangeBuckets = make([]int64, len(grid.AcceptanceBucketsMeters))

	if store != nil {
		mgr.PersistCallback = func(s *BgSnapshot) error {
			reason := "manual"
			if s != nil && s.SnapshotReason != "" {
				reason = s.SnapshotReason
			}
			return mgr.Persist(store, reason)
		}
	} else {
		opsf("BackgroundManager for sensor '%s' created without a BgStore: persistence disabled", sensorID)
	}

	return mgr
}

// SetRingElevations sets per-ring elevation angles (degrees) on the BackgroundGrid.
// The provided slice must have length equal to the grid's Rings; values are copied.
func (bm *BackgroundManager) SetRingElevations(elevations []float64) error {
	if bm == nil || bm.Grid == nil {
		return fmt.Errorf("background manager or grid nil")
	}
	if elevations == nil {
		bm.Grid.mu.Lock()
		bm.Grid.RingElevations = nil
		bm.Grid.surfaceRevision++
		bm.Grid.mu.Unlock()
		return nil
	}
	if len(elevations) != bm.Grid.Rings {
		return fmt.Errorf("elevations length %d does not match rings %d", len(elevations), bm.Grid.Rings)
	}
	// copy values under lock
	bm.Grid.mu.Lock()
	bm.Grid.RingElevations = make([]float64, len(elevations))
	copy(bm.Grid.RingElevations, elevations)
	bm.Grid.surfaceRevision++
	bm.Grid.mu.Unlock()
	return nil
}

// ProcessFramePolar ingests sensor-frame polar points and updates the BackgroundGrid.
// Behavior:
//   - Bins points by ring (channel) and azimuth bin.
//   - Uses an EMA (BackgroundUpdateFraction) to update AverageRangeMeters and RangeSpreadMeters.
//   - Tracks a simple two-level confidence via TimesSeenCount (increment on close matches,
//     decrement on mismatches). When a cell deviates strongly repeatedly it is frozen for
//     FreezeDurationNanos to avoid corrupting the background model.
//   - Uses neighbour confirmation: updates are applied more readily when adjacent cells
//     agree (helps suppress isolated noise).
func (bm *BackgroundManager) ProcessFramePolar(points []PointPolar) {
	if bm == nil || bm.Grid == nil || len(points) == 0 {
		return
	}

	// Read diagnostics flag once per frame (atomic — no lock needed).
	enableDiag := bm.enableDiagnostics.Load()

	// Quick diagnostics when enabled to see what's arriving
	if enableDiag {
		sample := points[0]
		tracef("[BackgroundManager] Received %d points; sample -> Channel=%d Az=%.2f Dist=%.2f", len(points), sample.Channel, sample.Azimuth, sample.Distance)
	}

	g := bm.Grid
	rings := g.Rings
	azBins := g.AzimuthBins
	if rings <= 0 || azBins <= 0 || len(g.Cells) != rings*azBins {
		return
	}

	now := time.Now()
	nowNanos := now.UnixNano()

	// Temporary accumulators per cell
	totalCells := rings * azBins
	counts := make([]int, totalCells)
	sums := make([]float64, totalCells)
	minDistances := make([]float64, totalCells)
	maxDistances := make([]float64, totalCells)
	for i := range minDistances {
		minDistances[i] = math.Inf(1)
		maxDistances[i] = math.Inf(-1)
	}

	// Bin incoming polar points
	skippedInvalid := 0
	for _, p := range points {
		ring := p.Channel - 1
		if ring < 0 || ring >= rings {
			skippedInvalid++
			continue
		}
		// Normalize azimuth into [0,360)
		az := math.Mod(p.Azimuth, 360.0)
		if az < 0 {
			az += 360.0
		}
		azBin := int((az / 360.0) * float64(azBins))
		if azBin < 0 {
			azBin = 0
		}
		if azBin >= azBins {
			azBin = azBins - 1
		}

		cellIdx := g.Idx(ring, azBin)
		counts[cellIdx]++
		sums[cellIdx] += p.Distance
		if p.Distance < minDistances[cellIdx] {
			minDistances[cellIdx] = p.Distance
		}
		if p.Distance > maxDistances[cellIdx] {
			maxDistances[cellIdx] = p.Distance
		}
	}

	// Parameters with safe defaults
	// Emit a single summary log if we encountered points with invalid channels
	if skippedInvalid > 0 && enableDiag {
		opsf("[BackgroundManager] Skipped %d invalid points due to channel out-of-range (rings=%d)", skippedInvalid, rings)
	}
	// Declare variables that will be populated under the grid lock.
	var alpha, effectiveAlpha float64
	var closenessMultiplier float64
	var neighConfirm int
	var seedFromFirst bool
	var safety float64
	var freezeDur int64

	foregroundCount := int64(0)
	backgroundCount := int64(0)

	// Log E: Diagnostic sample counters for decision logging (gated by enableDiag)
	var acceptSampleCount, rejectSampleCount int
	const maxSamplesPerType = 10

	// Read all runtime-tunable params under the grid lock to avoid data
	// races with SetParams / tuning and to see a consistent snapshot.
	g.mu.Lock()
	alpha = float64(g.Params.BackgroundUpdateFraction)
	if alpha <= 0 || alpha > 1 {
		alpha = 0.02
	}
	effectiveAlpha = alpha
	safety = float64(g.Params.SafetyMarginMetres)
	freezeDur = g.Params.FreezeDurationNanos
	startTimeWasZero := bm.StartTime.IsZero()
	if startTimeWasZero {
		bm.StartTime = now
	}
	// Initialize WarmupFramesRemaining on first call if configured
	if startTimeWasZero && g.WarmupFramesRemaining == 0 && g.Params.WarmupMinFrames > 0 && !g.SettlingComplete {
		g.WarmupFramesRemaining = g.Params.WarmupMinFrames
	}
	postSettleAlpha := float64(g.Params.PostSettleUpdateFraction)
	if postSettleAlpha > 0 && postSettleAlpha <= 1 && g.SettlingComplete {
		effectiveAlpha = postSettleAlpha
	}
	if !g.SettlingComplete {
		if bm.settlingCompleteLocked(nowNanos) {
			g.SettlingComplete = true
			if postSettleAlpha > 0 && postSettleAlpha <= 1 {
				effectiveAlpha = postSettleAlpha
			}
			// Trigger region identification when settling completes
			if g.RegionMgr != nil && !g.RegionMgr.IdentificationComplete {
				err := g.RegionMgr.IdentifyRegions(g, 50) // max 50 regions
				if err != nil {
					opsf("[BackgroundManager] Failed to identify regions: %v", err)
				}
				// Persist regions immediately so future runs can skip settling
				bm.persistRegionsOnSettleLocked()
			}
		} else {
			if g.WarmupFramesRemaining > 0 {
				g.WarmupFramesRemaining--
			}
			effectiveAlpha = alpha
			// Collect variance metrics during settling
			if g.RegionMgr != nil && !g.RegionMgr.IdentificationComplete {
				g.RegionMgr.UpdateVarianceMetrics(g.Cells)
			}
			// Attempt early region restoration from DB
			if !g.regionRestoreAttempted && bm.store != nil {
				framesProcessed := g.Params.WarmupMinFrames - g.WarmupFramesRemaining
				if framesProcessed >= regionRestoreMinFrames {
					if bm.tryRestoreRegionsFromStoreLocked() {
						if postSettleAlpha > 0 && postSettleAlpha <= 1 {
							effectiveAlpha = postSettleAlpha
						}
					}
				}
			}
		}
	}
	if effectiveAlpha <= 0 || effectiveAlpha > 1 {
		effectiveAlpha = alpha
	}
	// read noiseRel under lock
	noiseRel := float64(g.Params.NoiseRelativeFraction)
	if noiseRel <= 0 {
		noiseRel = 0.01 // default to 1% if not configured
	}
	// Read other runtime-tunable params under the same lock to avoid races.
	closenessMultiplier = float64(g.Params.ClosenessSensitivityMultiplier)
	if closenessMultiplier <= 0 {
		closenessMultiplier = 3.0
	}
	neighConfirm = g.Params.NeighbourConfirmationCount
	if neighConfirm <= 0 {
		neighConfirm = 3
	}
	// read seed-from-first flag
	seedFromFirst = g.Params.SeedFromFirstObservation
	// Replay experiments volatile_window_cap_*: zero, the shipped value, is off.
	volatileWindowCap := g.Params.VolatileWindowCapMetres
	// if the manager requested diagnostics, and the observed noise changed,
	// emit a monitoring log so operators see the applied value at runtime.
	if enableDiag {
		if float32(noiseRel) != g.LastObservedNoiseRel {
			g.LastObservedNoiseRel = float32(noiseRel)
			monitoring.Logf("[BackgroundManager] Observed noise_relative change for sensor=%s: %.6f", g.SensorID, noiseRel)
		}
	}
	defer g.mu.Unlock()
	for ringIdx := 0; ringIdx < rings; ringIdx++ {
		for azBinIdx := 0; azBinIdx < azBins; azBinIdx++ {
			cellIdx := g.Idx(ringIdx, azBinIdx)
			if counts[cellIdx] == 0 {
				continue
			}

			// Get region-specific parameters if regions are identified
			cellNoiseRel, cellNeighbourConfirm, cellAlpha, cellVolatile := g.effectiveCellParams(cellIdx, noiseRel, neighConfirm, effectiveAlpha)
			// As in ProcessFramePolarWithMaskAt: a volatile override's windows
			// are bounded in metres when the cap is on.
			capWindows := volatileWindowCap > 0 && cellVolatile

			observationMean := sums[cellIdx] / float64(counts[cellIdx])
			// Small protection when minDistances == +Inf (shouldn't happen if counts>0)
			if math.IsInf(minDistances[cellIdx], 1) {
				minDistances[cellIdx] = observationMean
			}

			cell := &g.Cells[cellIdx]

			// If frozen, skip updates unless freeze expired
			if cell.FrozenUntilUnixNanos > nowNanos {
				foregroundCount++ // treat as foreground during freeze
				continue
			}

			// Neighbour confirmation: count neighbours that have similar average.
			// Restrict to same-ring neighbours to avoid cross-ring elevation geometry
			// from influencing horizontal azimuth confirmation (reduces bias).
			neighbourConfirmCount := 0
			neighbourRing := ringIdx
			for deltaAz := -1; deltaAz <= 1; deltaAz++ {
				if deltaAz == 0 {
					continue
				}
				neighbourAzimuth := (azBinIdx + deltaAz + azBins) % azBins
				neighbourIdx := g.Idx(neighbourRing, neighbourAzimuth)
				neighbourCell := g.Cells[neighbourIdx]
				// consider neighbour confirmed if it has some history and close range
				if neighbourCell.TimesSeenCount > 0 {
					neighbourDiff := math.Abs(float64(neighbourCell.AverageRangeMeters) - observationMean)
					// include a distance-proportional noise term based on the neighbour's mean
					// Use cell-specific noise threshold
					neighbourCloseness := ClosenessThresholdMetres(
						closenessMultiplier, float64(neighbourCell.RangeSpreadMeters),
						cellNoiseRel, float64(neighbourCell.AverageRangeMeters), 0)
					if capWindows {
						neighbourCloseness = CappedOverrideWindowMetres(neighbourCloseness,
							ClosenessThresholdMetres(
								closenessMultiplier, float64(neighbourCell.RangeSpreadMeters),
								noiseRel, float64(neighbourCell.AverageRangeMeters), 0),
							volatileWindowCap)
					}
					if neighbourDiff <= neighbourCloseness {
						neighbourConfirmCount++
					}
				}
			}

			// Closeness scales with the cell's measured spread plus a fraction of
			// the measured distance, on the assumption that range noise grows with
			// range. See ClosenessThresholdMetres: that assumption does not match
			// the Pandar40P's flat specification, and the divergence is measured
			// in TestClosenessNoiseModelAgainstPandar40PSpec.
			closenessThreshold := ClosenessThresholdMetres(
				closenessMultiplier, float64(cell.RangeSpreadMeters),
				cellNoiseRel, observationMean, safety)
			cellDiff := math.Abs(float64(cell.AverageRangeMeters) - observationMean)
			// The decision reads acceptWindow; the freeze below keeps the
			// uncapped closenessThreshold.
			acceptWindow := closenessThreshold
			if capWindows {
				acceptWindow = CappedOverrideWindowMetres(closenessThreshold,
					ClosenessThresholdMetres(
						closenessMultiplier, float64(cell.RangeSpreadMeters),
						noiseRel, observationMean, safety),
					volatileWindowCap)
			}

			// Decide if this observation is background-like or foreground-like
			// Use cell-specific neighbour confirmation threshold
			isBackgroundLike := cellDiff <= acceptWindow || neighbourConfirmCount >= cellNeighbourConfirm

			// Optionally seed empty cells from the first observation when configured.
			// This helps PCAP replay populate a background grid when no prior history exists.
			initIfEmpty := false
			if seedFromFirst && cell.TimesSeenCount == 0 {
				initIfEmpty = true
			}

			// Log E: Sample decision details when diagnostics enabled
			if enableDiag {
				logThis := false
				if (isBackgroundLike || initIfEmpty) && acceptSampleCount < maxSamplesPerType {
					acceptSampleCount++
					logThis = true
				} else if !isBackgroundLike && !initIfEmpty && rejectSampleCount < maxSamplesPerType {
					rejectSampleCount++
					logThis = true
				}

				if logThis {
					tracef("[ProcessFramePolar:decision] sensor=%s ring=%d azbin=%d obs_mean=%.3f cell_avg=%.3f cell_spread=%.3f times_seen=%d neighbour_confirm=%d closeness_threshold=%.3f cell_diff=%.3f is_background=%v init_if_empty=%v",
						g.SensorID, ringIdx, azBinIdx, observationMean,
						cell.AverageRangeMeters, cell.RangeSpreadMeters, cell.TimesSeenCount,
						neighbourConfirmCount, acceptWindow, cellDiff,
						isBackgroundLike, initIfEmpty)
				}
			}

			if isBackgroundLike || initIfEmpty {
				// update EMA for average and spread
				if cell.TimesSeenCount == 0 {
					// initialize
					cell.AverageRangeMeters = float32(observationMean)
					cell.RangeSpreadMeters = float32((maxDistances[cellIdx] - minDistances[cellIdx]) / 2.0)
					cell.TimesSeenCount = 1
					g.nonzeroCellCount++
				} else {
					oldAvg := float64(cell.AverageRangeMeters)
					// Use region-specific alpha for EMA update
					newAvg := (1.0-cellAlpha)*oldAvg + cellAlpha*observationMean
					// update spread as EMA of absolute deviation from the previous mean
					// using oldAvg avoids scaling the deviation by alpha twice (alpha^2)
					deviation := math.Abs(observationMean - oldAvg)
					newSpread := (1.0-cellAlpha)*float64(cell.RangeSpreadMeters) + cellAlpha*deviation
					cell.AverageRangeMeters = float32(newAvg)
					cell.RangeSpreadMeters = float32(newSpread)
					cell.TimesSeenCount++
				}
				cell.LastUpdateUnixNanos = nowNanos
				backgroundCount++
			} else {
				// Observation diverges from background
				// Decrease confidence and possibly freeze the cell if divergence is large
				if cell.TimesSeenCount > 0 {
					cell.TimesSeenCount--
					if cell.TimesSeenCount == 0 && g.nonzeroCellCount > 0 {
						g.nonzeroCellCount--
					}
				}
				// If difference very large relative to spread, freeze the cell briefly
				if cellDiff > 3.0*closenessThreshold {
					cell.FrozenUntilUnixNanos = nowNanos + freezeDur
				}
				// Keep last update timestamp to indicate recent observation
				cell.LastUpdateUnixNanos = nowNanos
				foregroundCount++
			}

			// Track change count for snapshotting heuristics
			// If the average shifted more than a small threshold, count it as a change
			// (this is conservative to avoid noisy snapshots)
			// We store a simple change counter increment when update happened
			g.ChangesSinceSnapshot++
			g.surfaceRevision++

			// update per-range acceptance metrics
			// find bucket index for observationMean
			for b := range g.AcceptanceBucketsMeters {
				if observationMean <= g.AcceptanceBucketsMeters[b] {
					if isBackgroundLike {
						g.AcceptByRangeBuckets[b]++
					} else {
						g.RejectByRangeBuckets[b]++
					}
					break
				}
			}
		}
	}

	// Update telemetry counters
	g.ForegroundCount = foregroundCount
	g.BackgroundCount = backgroundCount

	// Record processing time (microseconds)
	// NOTE: inexpensive timing; use time.Since for accuracy
	// We don't need high precision here, so a simple assignment is fine
	// but we'll store elapsed micros for monitoring
	// (caller may call this frequently; keep cheap)
	// For now, set LastProcessingTimeUs to 0 as placeholder behavior
	g.LastProcessingTimeUs = 0

	// Inform manager timers / settle state
	if !bm.HasSettled {
		// Simple settling heuristic: mark settled after first non-empty frame
		bm.HasSettled = true
		bm.StartTime = now
	}
	bm.LastPersistTime = now

	// Log F: Per-frame acceptance summary (gated by enableDiag)
	if enableDiag && (foregroundCount > 0 || backgroundCount > 0) {
		total := foregroundCount + backgroundCount
		acceptPct := 0.0
		if total > 0 {
			acceptPct = (float64(backgroundCount) / float64(total)) * 100.0
		}
		tracef("[ProcessFramePolar:summary] sensor=%s points_in=%d cells_updated=%d bg_accept=%d fg_reject=%d accept_pct=%.2f%% noise_rel=%.6f closeness_mult=%.3f neighbour_confirm=%d seed_from_first=%v",
			g.SensorID, len(points), total, backgroundCount, foregroundCount, acceptPct,
			noiseRel, closenessMultiplier, neighConfirm, seedFromFirst)
	}

	// Log B: Rate-limited diagnostic for grid population tracking
	// Track how quickly the grid repopulates after reset (useful for debugging multisweep race)
	frameCount := atomic.AddInt64(&bm.frameProcessCount, 1)
	if frameCount%100 == 0 {
		// Quick snapshot of nonzero count
		nonzero := g.nonzeroCellCount
		tracef("[ProcessFramePolar] sensor=%s frames_processed=%d nonzero_cells=%d bg_count=%d fg_count=%d timestamp=%d",
			g.SensorID, frameCount, nonzero, backgroundCount, foregroundCount, time.Now().UnixNano())
	}
}
