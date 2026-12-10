package l3grid

import (
	"math"
	"time"
)

// Constants for foreground extraction configuration.
// These are internal algorithm parameters, NOT user-tunable defaults.
// All user-tunable values come from config/tuning.defaults.json.
const (
	// safetyClosenessSensitivityMultiplier is a safety guard used only when
	// BackgroundParams.ClosenessSensitivityMultiplier is zero/negative,
	// which should never happen with a properly loaded config.
	safetyClosenessSensitivityMultiplier = 3.0
	// safetyNeighbourConfirmationCount is a safety guard used only when
	// BackgroundParams.NeighbourConfirmationCount is negative.
	safetyNeighbourConfirmationCount = 3
	// defaultFreezeThresholdMultiplier is the fallback freeze-gate multiplier when
	// config has not provided a positive value.
	defaultFreezeThresholdMultiplier = 3.0
	// DefaultReacquisitionBoostMultiplier is the default multiplier for fast re-acquisition
	DefaultReacquisitionBoostMultiplier = 5.0
	// DefaultMinConfidenceFloor is the minimum TimesSeenCount to preserve during foreground
	DefaultMinConfidenceFloor = 3
	// ThawGracePeriodNanos is the minimum time after freeze expiry before thaw detection triggers.
	// This prevents false triggers when FreezeDurationNanos=0 causes immediate "expiry".
	ThawGracePeriodNanos = int64(1_000_000) // 1ms
	// DefaultLockedBaselineThreshold is the minimum observations before locking baseline
	DefaultLockedBaselineThreshold = 50
	// DefaultLockedBaselineMultiplier defines the acceptance window as LockedSpread * multiplier
	DefaultLockedBaselineMultiplier = 4.0
	// regionRestoreMinFrames is the minimum number of warmup frames before
	// attempting to restore regions from the database. After this many frames,
	// enough data exists to compute a stable scene signature for matching.
	regionRestoreMinFrames = 10
)

// ProcessFramePolarWithMask classifies each point as foreground/background in polar coordinates.
// Returns a mask where true indicates foreground (object), false indicates background (static).
// Foreground extraction stage of the tracking pipeline.
//
// Unlike ProcessFramePolar which aggregates points per cell, this operates per-point
// for finer-grained foreground detection suitable for downstream clustering.
func (bm *BackgroundManager) ProcessFramePolarWithMask(points []PointPolar) (foregroundMask []bool, err error) {
	return bm.ProcessFramePolarWithMaskAt(points, time.Now())
}

// ProcessFramePolarWithMaskAt classifies points at the supplied observation
// time. Live callers should use ProcessFramePolarWithMask; offline replay must
// pass the PCAP timestamp so warmup and freeze durations advance in capture
// time rather than CPU time.
func (bm *BackgroundManager) ProcessFramePolarWithMaskAt(points []PointPolar, now time.Time) (foregroundMask []bool, err error) {
	if bm == nil || bm.Grid == nil {
		return nil, nil
	}
	if len(points) == 0 {
		return []bool{}, nil
	}

	g := bm.Grid
	rings := g.Rings
	azBins := g.AzimuthBins
	if rings <= 0 || azBins <= 0 || len(g.Cells) != rings*azBins {
		return nil, nil
	}

	// Reuse mask buffer to avoid allocating ~69 KB every frame.
	// The buffer is zeroed (all false) before use since we only set true
	// for foreground points. Grown if the point count increases.
	n := len(points)
	if cap(bm.maskBuf) < n {
		bm.maskBuf = make([]bool, n)
	}
	foregroundMask = bm.maskBuf[:n]
	// Zero the slice — mandatory since we reuse the backing array and
	// previous iterations may have set elements to true.
	for i := range foregroundMask {
		foregroundMask[i] = false
	}

	// Read diagnostics flag once per frame (atomic — no lock needed).
	enableDiag := bm.enableDiagnostics.Load()

	if now.IsZero() {
		now = time.Now()
	}
	nowNanos := now.UnixNano()

	// Pre-read parameters outside lock to minimize lock duration
	alpha := float64(g.Params.BackgroundUpdateFraction)
	if alpha <= 0 || alpha > 1 {
		alpha = 0.02
	}
	safety := float64(g.Params.SafetyMarginMetres)
	freezeDur := g.Params.FreezeDurationNanos

	warmupActive := false
	effectiveAlpha := alpha
	warmupFramesRemaining := 0
	warmupDuration := int64(0)
	warmupElapsed := time.Duration(0)

	g.mu.Lock()
	geometryChanged := false
	defer func() {
		if geometryChanged {
			g.surfaceRevision++
		}
		g.mu.Unlock()
	}()

	// Initialise warmup counters on first frame
	startTimeWasZero := bm.StartTime.IsZero()
	if startTimeWasZero {
		bm.StartTime = now
	}
	if startTimeWasZero && g.WarmupFramesRemaining == 0 && g.Params.WarmupMinFrames > 0 && !g.SettlingComplete {
		g.WarmupFramesRemaining = g.Params.WarmupMinFrames
	}

	// Read runtime-tunable params under lock
	noiseRel := float64(g.Params.NoiseRelativeFraction)
	if noiseRel <= 0 {
		noiseRel = 0.01
	}
	closenessMultiplier := float64(g.Params.ClosenessSensitivityMultiplier)
	if closenessMultiplier <= 0 {
		closenessMultiplier = safetyClosenessSensitivityMultiplier
	}
	neighConfirm := g.Params.NeighbourConfirmationCount
	if neighConfirm < 0 {
		neighConfirm = safetyNeighbourConfirmationCount
	}
	seedFromFirst := g.Params.SeedFromFirstObservation
	freezeThresholdMultiplier := float64(g.Params.FreezeThresholdMultiplier)
	if freezeThresholdMultiplier <= 0 {
		freezeThresholdMultiplier = defaultFreezeThresholdMultiplier
	}

	// Fast re-acquisition parameters
	reacqBoost := float64(g.Params.ReacquisitionBoostMultiplier)
	if reacqBoost <= 0 {
		reacqBoost = DefaultReacquisitionBoostMultiplier
	}
	minConfFloor := g.Params.MinConfidenceFloor
	if minConfFloor == 0 {
		minConfFloor = DefaultMinConfidenceFloor
	}

	// Locked baseline parameters
	lockedThreshold := g.Params.LockedBaselineThreshold
	if lockedThreshold == 0 {
		lockedThreshold = DefaultLockedBaselineThreshold
	}
	lockedMultiplier := float64(g.Params.LockedBaselineMultiplier)
	if lockedMultiplier <= 0 {
		lockedMultiplier = DefaultLockedBaselineMultiplier
	}
	// Replay experiments volatile_window_cap_*: zero, the shipped value, is off.
	volatileWindowCap := g.Params.VolatileWindowCapMetres

	// Warmup gating: suppress foreground output until duration and/or frames satisfied.
	postSettleAlpha := float64(g.Params.PostSettleUpdateFraction)
	if postSettleAlpha > 0 && postSettleAlpha <= 1 {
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
			warmupActive = true
			if g.WarmupFramesRemaining > 0 {
				g.WarmupFramesRemaining--
			}
			// During warmup use pre-set alpha to seed background faster.
			effectiveAlpha = alpha
			// Collect variance metrics during settling
			if g.RegionMgr != nil && !g.RegionMgr.IdentificationComplete {
				g.RegionMgr.UpdateVarianceMetrics(g.Cells)
			}
			// Attempt early region restoration from DB after enough frames to
			// build a scene signature (~10 frames). This allows skipping the
			// remaining settling period when the scene matches a previous run.
			if !g.regionRestoreAttempted && bm.store != nil {
				framesProcessed := g.Params.WarmupMinFrames - g.WarmupFramesRemaining
				if framesProcessed >= regionRestoreMinFrames {
					if bm.tryRestoreRegionsFromStoreLocked() {
						// Settling was skipped — update local variables to reflect
						warmupActive = false
						if postSettleAlpha > 0 && postSettleAlpha <= 1 {
							effectiveAlpha = postSettleAlpha
						}
					}
				}
			}
		}
	}
	warmupFramesRemaining = g.WarmupFramesRemaining
	warmupDuration = g.Params.WarmupDurationNanos
	warmupElapsed = now.Sub(bm.StartTime)
	if effectiveAlpha <= 0 || effectiveAlpha > 1 {
		effectiveAlpha = alpha
	}

	// The track guard's boxes for this frame; off unless Params.TrackGuard
	// holds tracks.
	guardFrame := bm.beginTrackGuardLocked(n, nowNanos)
	trace := bm.prepareTrace(n)
	refine := g.Params.ForegroundRefine
	if refine != nil {
		bm.refine.prepare(len(g.Cells), n)
	}

	// Process each point individually
	foregroundCount := int64(0)
	backgroundCount := int64(0)

	for i, p := range points {
		ring := p.Channel - 1
		if ring < 0 || ring >= rings {
			// Invalid channel - treat as foreground
			foregroundMask[i] = true
			foregroundCount++
			if trace != nil {
				trace[i] = DecisionRecord{Code: DecisionInvalidChannel}
			}
			continue
		}

		// Normalize azimuth into [0,360)
		az := math.Mod(p.Azimuth, 360.0)
		if az < 0 {
			az += 360.0
		}
		// az is normalised into [0, 360) above, so the bin is already in range.
		azBin := int((az / 360.0) * float64(azBins))

		cellIdx := g.Idx(ring, azBin)
		cell := &g.Cells[cellIdx]
		if bm.poseProtection.holds(p, azBin) {
			// Abstain before any cell, envelope or far-return update.
			if trace != nil {
				trace[i] = DecisionRecord{Code: DecisionPoseProtected, Held: true}
			}
			foregroundMask[i] = true
			foregroundCount++
			continue
		}
		if refine != nil {
			bm.refine.cell[i] = int32(cellIdx)
		}

		// Track guard: a return inside a confirmed track's box, or in a cell
		// still cooling down from one, is classed by the cell's model as any
		// other and leaves the cell exactly as it was (track_guard.go).
		readOnly := guardFrame.readOnly(i, p, cellIdx, azBin, nowNanos, bm)

		// Region-adaptive parameter overrides (if identified) must apply on the
		// mask path as well, since this is the production runtime path.
		cellNoiseRel, cellNeighbourConfirm, cellAlpha, cellVolatile := g.effectiveCellParams(cellIdx, noiseRel, neighConfirm, effectiveAlpha)
		// With the cap on, a volatile override's windows are bounded in
		// metres: each is computed a second time at the global noiseRel, and
		// the override's may exceed that only up to the cap.
		capWindows := volatileWindowCap > 0 && cellVolatile

		// If frozen, treat as foreground but don't accumulate recFg
		// The freeze itself is sufficient protection; accumulating recFg during freeze
		// causes unnecessarily high values (observed 70+) that persist after thaw.
		frozen := cell.FrozenUntilUnixNanos > nowNanos
		if frozen && refine != nil && p.Distance-float64(cell.AverageRangeMeters) > ForegroundClosenessWindowMetres(
			closenessMultiplier, float64(cell.RangeSpreadMeters), cellNoiseRel, p.Distance, safety, WarmupMultiplier(cell.TimesSeenCount)) {
			frozen = false // beyond the surface: the decision below is one-sided
		}
		if frozen {
			foregroundMask[i] = true
			foregroundCount++
			if trace != nil {
				window := ForegroundClosenessWindowMetres(closenessMultiplier, float64(cell.RangeSpreadMeters),
					cellNoiseRel, p.Distance, safety, WarmupMultiplier(cell.TimesSeenCount))
				code := DecisionFrozenDiverges
				if traceDiff(cell, p.Distance) <= window {
					code = DecisionFrozenMatches
				}
				trace[i] = traceCell(cell, code, window,
					traceBaseWindow(closenessMultiplier, float64(cell.RangeSpreadMeters), noiseRel, p.Distance, safety))
			}
			// Debug: log frozen cell observations to track freeze behavior
			if enableDiag && g.Params.IsInDebugRange(ring, az) {
				remainingFreeze := float64(cell.FrozenUntilUnixNanos-nowNanos) / 1e9
				tracef("[FG_FROZEN] r=%d az=%.1f dist=%.3f avg=%.3f remainingFreezeSec=%.2f recFg=%d",
					ring, az, p.Distance, cell.AverageRangeMeters, remainingFreeze, cell.RecentForegroundCount)
			}
			continue
		}

		// Check if freeze just expired - reset recFg to give fast re-acquisition a clean start
		// This prevents artificially high recFg values accumulated during freeze from
		// causing prolonged boosted updates after thaw.
		// Note: We only trigger thaw when the freeze was meaningful (expired at least 1ms ago).
		// This avoids false triggers when FreezeDurationNanos=0 causes immediate "expiry".
		// Limitation: Thaw is only detected when a point observation hits this cell.
		if !readOnly && cell.FrozenUntilUnixNanos > 0 && cell.FrozenUntilUnixNanos+ThawGracePeriodNanos <= nowNanos {
			if enableDiag && g.Params.IsInDebugRange(ring, az) {
				tracef("[FG_THAW] r=%d az=%.1f thawed after freeze, resetting recFg from %d to 0",
					ring, az, cell.RecentForegroundCount)
			}
			cell.RecentForegroundCount = 0
			cell.FrozenUntilUnixNanos = 0 // Clear the expired freeze timestamp
		}

		// Same-ring neighbour confirmation
		neighbourConfirmCount := 0
		if cellNeighbourConfirm > 0 {
			// Search radius should be at least equal to the required confirmation count
			// to make it possible to satisfy the condition.
			// cellNeighbourConfirm is > 0 here, so the radius needs no floor.
			searchRadius := cellNeighbourConfirm
			// Cap search radius to avoid excessive checks
			if searchRadius > 10 {
				searchRadius = 10
			}

			for deltaAz := -searchRadius; deltaAz <= searchRadius; deltaAz++ {
				if deltaAz == 0 {
					continue
				}
				neighbourAzimuth := (azBin + deltaAz + azBins) % azBins
				neighbourIdx := g.Idx(ring, neighbourAzimuth)
				neighbourCell := g.Cells[neighbourIdx]
				if neighbourCell.TimesSeenCount > 0 {
					neighbourDiff := math.Abs(float64(neighbourCell.AverageRangeMeters) - p.Distance)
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
		}

		// Closeness threshold: scales with cell spread and distance
		// Warmup sensitivity scaling:
		// When a cell is new (low confidence), we haven't learned its true variance yet.
		// We should be more tolerant (higher threshold) to avoid classifying noise as foreground,
		// which prevents "initialization trails" where wall points are flagged as FG before spread converges.
		warmupMultiplier := WarmupMultiplier(cell.TimesSeenCount)

		closenessThreshold := ForegroundClosenessWindowMetres(
			closenessMultiplier, float64(cell.RangeSpreadMeters),
			cellNoiseRel, p.Distance, safety, warmupMultiplier)
		cellDiff := math.Abs(float64(cell.AverageRangeMeters) - p.Distance)
		// acceptWindow is the closeness window the decision reads. The freeze
		// and stale-model thresholds below keep closenessThreshold, so the
		// window cap moves the acceptance decision and nothing else.
		acceptWindow := closenessThreshold
		if capWindows {
			acceptWindow = CappedOverrideWindowMetres(closenessThreshold,
				ForegroundClosenessWindowMetres(
					closenessMultiplier, float64(cell.RangeSpreadMeters),
					noiseRel, p.Distance, safety, warmupMultiplier),
				volatileWindowCap)
		}

		// Locked baseline classification: if cell has a locked baseline, use it for classification
		// This protects against EMA drift during transits
		isWithinLockedRange := false
		lockedThresholdU32 := uint32(lockedThreshold)
		if cell.LockedBaseline > 0 && cell.LockedAtCount >= lockedThresholdU32 {
			// Use locked baseline for classification - more stable than EMA average
			lockedDiff := math.Abs(float64(cell.LockedBaseline) - p.Distance)
			lockedWindow := LockedBaselineWindowMetres(
				lockedMultiplier, float64(cell.LockedSpread),
				cellNoiseRel, p.Distance, safety)
			if capWindows {
				lockedWindow = CappedOverrideWindowMetres(lockedWindow,
					LockedBaselineWindowMetres(
						lockedMultiplier, float64(cell.LockedSpread),
						noiseRel, p.Distance, safety),
					volatileWindowCap)
			}
			isWithinLockedRange = lockedDiff <= lockedWindow
		}

		// Classification decision: prioritize locked baseline if available
		isBackgroundLike := isWithinLockedRange ||
			cellDiff <= acceptWindow ||
			(cellNeighbourConfirm > 0 && neighbourConfirmCount >= cellNeighbourConfirm)

		// One-sided decision: a return beyond the surface the cell has learned
		// is not an object in front of it (foreground_refine.go).
		farReturn := false
		if refine != nil {
			if cell.TimesSeenCount > 0 && p.Distance-float64(cell.AverageRangeMeters) > acceptWindow {
				farReturn = !isBackgroundLike
				isBackgroundLike = true
			} else {
				bm.refine.farRun[cellIdx] = 0
			}
			if isBackgroundLike && cell.TimesSeenCount > 0 {
				bm.refine.markWeak(refine, cell, cellIdx, i, p.Distance)
			}
		}

		// wasBackgroundLike and cellBefore let the trace name the rule that
		// decided; the deadlock breaker below can still change the decision.
		wasBackgroundLike := isBackgroundLike
		var cellBefore DecisionRecord
		if trace != nil {
			base := traceBaseWindow(closenessMultiplier, float64(cell.RangeSpreadMeters), noiseRel, p.Distance, safety)
			code := DecisionForeground
			switch {
			case farReturn:
				code = DecisionBackgroundFar
			case cellDiff <= base:
				code = DecisionBackgroundBase
			case isWithinLockedRange:
				code = DecisionBackgroundLocked
			case cellDiff <= acceptWindow:
				code = DecisionBackgroundWidened
			case isBackgroundLike:
				code = DecisionBackgroundNeighbour
			}
			cellBefore = traceCell(cell, code, acceptWindow, base)
		}

		// Deadlock Breaker:
		// If a cell is persistently classified as foreground (RecentForegroundCount high)
		// but we have low confidence in our background model (TimesSeenCount at floor),
		// and the divergence isn't massive enough to trigger a freeze ("Gray Zone"),
		// we assume our background model is stale/corrupted and force an update.
		// This fixes "ghost trails" where the model learns a transient edge value
		// and then rejects the true background because it differs from that edge.
		// A held cell is never force-learned: its divergent returns are the
		// tracked object, not a stale model.
		if !readOnly && !isBackgroundLike && cell.TimesSeenCount <= minConfFloor && cell.RecentForegroundCount > 4 {
			// Only force-learn if we wouldn't otherwise freeze this cell (avoid learning dynamic obstacles)
			freezeThresh := freezeThresholdMultiplier * closenessThreshold
			if cellDiff <= freezeThresh {
				isBackgroundLike = true
			}
		}

		// Handle empty cells based on seed-from-first setting
		initIfEmpty := false
		if seedFromFirst && cell.TimesSeenCount == 0 && !readOnly {
			initIfEmpty = true
		}

		// Set mask value: true = foreground, false = background
		if isBackgroundLike || initIfEmpty {
			foregroundMask[i] = false
			backgroundCount++

			// Update cell EMA for background points
			if readOnly {
				// Held: the cell learns nothing from the tracked object.
			} else if farReturn {
				bm.refine.farReturn(refine, cell, cellIdx, p.Distance)
			} else if cell.TimesSeenCount == 0 {
				cell.AverageRangeMeters = float32(p.Distance)
				cell.RangeSpreadMeters = 0.0 // Single point, no spread yet
				cell.TimesSeenCount = 1
				g.nonzeroCellCount++
				cell.RecentForegroundCount = 0
				// Initialize locked baseline tracking
				cell.LockedBaseline = 0
				cell.LockedSpread = 0
				cell.LockedAtCount = 0
			} else {
				// Fast re-acquisition: if cell recently saw foreground, use boosted alpha
				// to quickly re-converge to background after object passes
				updateAlpha := cellAlpha
				if cell.RecentForegroundCount > 0 {
					updateAlpha = math.Min(cellAlpha*reacqBoost, 0.5) // cap at 0.5 to avoid instability
				}

				oldAvg := float64(cell.AverageRangeMeters)
				newAvg := (1.0-updateAlpha)*oldAvg + updateAlpha*p.Distance
				deviation := math.Abs(p.Distance - oldAvg)
				if refine != nil && bm.refine.weak[i] && deviation > refine.WeakSpreadCapMetres {
					deviation = refine.WeakSpreadCapMetres
				}
				newSpread := (1.0-updateAlpha)*float64(cell.RangeSpreadMeters) + updateAlpha*deviation
				cell.AverageRangeMeters = float32(newAvg)
				cell.RangeSpreadMeters = float32(newSpread)
				cell.TimesSeenCount++

				// Lock the baseline once we've seen enough observations
				// This provides a stable reference that doesn't drift during transits
				lockedThresholdU32 := uint32(lockedThreshold)
				if cell.LockedAtCount < lockedThresholdU32 && cell.TimesSeenCount >= lockedThresholdU32 {
					cell.LockedBaseline = cell.AverageRangeMeters
					cell.LockedSpread = cell.RangeSpreadMeters
					cell.LockedAtCount = cell.TimesSeenCount
				} else if cell.LockedAtCount >= lockedThresholdU32 && cell.RecentForegroundCount == 0 {
					// Only update locked baseline during sustained background periods
					// (no recent foreground detections)
					lockAlpha := 0.001 // Very slow update rate for locked baseline
					cell.LockedBaseline = float32((1.0-lockAlpha)*float64(cell.LockedBaseline) + lockAlpha*p.Distance)
					lockSpreadDev := math.Abs(p.Distance - float64(cell.LockedBaseline))
					cell.LockedSpread = float32((1.0-lockAlpha)*float64(cell.LockedSpread) + lockAlpha*lockSpreadDev)
				}

				// Decay RecentForegroundCount now that we're seeing background again
				if cell.RecentForegroundCount > 0 {
					cell.RecentForegroundCount--
				}
			}
			if !readOnly {
				cell.LastUpdateUnixNanos = nowNanos
			}
		} else if readOnly {
			// Held: foreground, and the cell keeps its confidence and stays
			// unfrozen, since the divergence is the tracked object.
			foregroundMask[i] = true
			foregroundCount++
		} else {
			foregroundMask[i] = true
			foregroundCount++

			// Track that this cell is seeing foreground (for fast re-acquisition)
			if cell.RecentForegroundCount < 65535 {
				cell.RecentForegroundCount++
			}

			// Decrease confidence for divergent observations, down to the
			// floor, so a cell does not "forget" a settled background after a
			// few transits.
			//
			// There is no full-drain branch. The one removed here required
			// TimesSeenCount <= minConfFloor and TimesSeenCount > 0 and
			// minConfFloor == 0 at once, which cannot hold — and minConfFloor
			// is never 0 anyway, because an unset floor is coerced to
			// DefaultMinConfidenceFloor above. TimesSeenCount therefore cannot
			// reach zero here, which is why no nonzeroCellCount bookkeeping
			// belongs on this path.
			if cell.TimesSeenCount > minConfFloor {
				cell.TimesSeenCount--
			}
			// Freeze cell if divergence is very large, but only if we are not confident
			// (TimesSeenCount < 100). If we have a solid background (e.g. static road),
			// a passing object should not freeze the background model.
			if cell.TimesSeenCount < 100 && cellDiff > freezeThresholdMultiplier*closenessThreshold {
				if enableDiag && g.Params.IsInDebugRange(ring, az) {
					tracef("[FG_FREEZE] r=%d az=%.1f froze for %.1fs, dist=%.3f avg=%.3f cellDiff=%.3f freezeThresh=%.3f recFg=%d",
						ring, az, float64(freezeDur)/1e9, p.Distance, cell.AverageRangeMeters,
						cellDiff, freezeThresholdMultiplier*closenessThreshold, cell.RecentForegroundCount)
				}
				cell.FrozenUntilUnixNanos = nowNanos + freezeDur
			}
			cell.LastUpdateUnixNanos = nowNanos
		}

		if trace != nil {
			cellBefore.Held = readOnly
			switch {
			case foregroundMask[i] && !readOnly && cell.FrozenUntilUnixNanos > nowNanos:
				cellBefore.Code = DecisionForegroundFroze
			case !foregroundMask[i] && initIfEmpty:
				cellBefore.Code = DecisionBackgroundSeed
			case !foregroundMask[i] && !wasBackgroundLike:
				cellBefore.Code = DecisionBackgroundDeadlock
			}
			trace[i] = cellBefore
		}

		// Debug logging for specific region to investigate trailing foreground
		if enableDiag && g.Params.IsInDebugRange(ring, az) {
			tracef("[FG_DEBUG] r=%d az=%.1f dist=%.3f avg=%.3f spread=%.3f diff=%.3f thresh=%.3f seen=%d recFg=%d frozen=%v isBg=%v",
				ring, az, p.Distance, cell.AverageRangeMeters, cell.RangeSpreadMeters,
				cellDiff, acceptWindow, cell.TimesSeenCount, cell.RecentForegroundCount,
				cell.FrozenUntilUnixNanos > nowNanos, !foregroundMask[i])
		}

		if !readOnly {
			g.ChangesSinceSnapshot++
			geometryChanged = true
		}

		// Update per-range acceptance metrics (mirrors ProcessFramePolar logic).
		// This is essential for the sweep tool to measure background-model fit.
		for b := range g.AcceptanceBucketsMeters {
			if p.Distance <= g.AcceptanceBucketsMeters[b] {
				if isBackgroundLike {
					g.AcceptByRangeBuckets[b]++
				} else {
					g.RejectByRangeBuckets[b]++
				}
				break
			}
		}
	}

	// Foreground refinement: weak returns join connected foreground, and what
	// stays background teaches the near envelope.
	if refine != nil {
		grown := bm.refine.grow(g, refine, points, foregroundMask)
		foregroundCount += int64(grown)
		backgroundCount -= int64(grown)
		bm.refine.learnEnvelope(refine, points, foregroundMask, guardFrame.until, nowNanos)
		if trace != nil && grown > 0 {
			for i := range trace {
				if foregroundMask[i] && trace[i].Code >= DecisionBackgroundLocked && trace[i].Code <= DecisionBackgroundSeed {
					trace[i].Code = DecisionForegroundGrown
				}
			}
		}
	}

	// Range-image support filter (replay experiment support_filter): the
	// foreground of a cell without enough similar-range foreground neighbours
	// becomes background. Output only: every cell above has already been
	// updated, so a filtered return still counted as a rejection.
	sf := g.Params.SupportFilter
	if sf == nil && refine != nil && refine.SupportFilter {
		defaults := DefaultSupportFilterParams()
		sf = &defaults
	}
	if sf != nil {
		flipped := g.applySupportFilter(*sf, &bm.supportScratch, points, foregroundMask)
		foregroundCount -= int64(flipped)
		backgroundCount += int64(flipped)
	}

	// Live observation suppresses foreground during warmup while still allowing
	// background seeding. Offline replay keeps the same model tuning but exposes
	// foreground from frame zero so a capture that begins moving can be classified.
	if warmupActive && !bm.IsReplayMode() {
		suppressedFg := foregroundCount
		for i := range foregroundMask {
			foregroundMask[i] = false
		}
		foregroundCount = 0
		backgroundCount = int64(len(points))

		if enableDiag {
			tracef("[Foreground] warmup active: suppressed_fg=%d total_points=%d warmup_frames_remaining=%d warmup_duration_ns=%d elapsed_ms=%d",
				suppressedFg, len(points), warmupFramesRemaining, warmupDuration, warmupElapsed.Milliseconds())
		}
	}

	// Update telemetry counters
	g.ForegroundCount = foregroundCount
	g.BackgroundCount = backgroundCount

	return foregroundMask, nil
}

// ExtractForegroundPoints returns only the foreground points from the input slice
// based on the provided mask. Points where mask[i] == true are included.
func ExtractForegroundPoints(points []PointPolar, mask []bool) []PointPolar {
	if len(points) == 0 || len(mask) == 0 {
		return nil
	}
	if len(points) != len(mask) {
		return nil
	}

	// Pre-count foreground for efficient allocation
	count := 0
	for _, isFg := range mask {
		if isFg {
			count++
		}
	}

	foregroundPoints := make([]PointPolar, 0, count)
	for i, isForeground := range mask {
		if isForeground {
			foregroundPoints = append(foregroundPoints, points[i])
		}
	}

	return foregroundPoints
}

// FrameMetrics contains per-frame statistics about foreground extraction.
type FrameMetrics struct {
	TotalPoints        int     `json:"total_points"`
	ForegroundPoints   int     `json:"foreground_points"`
	BackgroundPoints   int     `json:"background_points"`
	ForegroundFraction float64 `json:"foreground_fraction"`
	ProcessingTimeUs   int64   `json:"processing_time_us"`
}

// ComputeFrameMetrics computes metrics from a foreground mask.
func ComputeFrameMetrics(mask []bool, processingTimeUs int64) FrameMetrics {
	total := len(mask)
	fg := 0
	for _, isFg := range mask {
		if isFg {
			fg++
		}
	}
	bg := total - fg

	fraction := 0.0
	if total > 0 {
		fraction = float64(fg) / float64(total)
	}

	return FrameMetrics{
		TotalPoints:        total,
		ForegroundPoints:   fg,
		BackgroundPoints:   bg,
		ForegroundFraction: fraction,
		ProcessingTimeUs:   processingTimeUs,
	}
}
