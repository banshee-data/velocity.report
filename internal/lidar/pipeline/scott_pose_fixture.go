package pipeline

import (
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"github.com/banshee-data/velocity.report/internal/lidar/l3grid"
)

// VRLOG frame 12430, clip 808580ced. Offsets follow the raw-return windows
// in docs/research/lidar-scene-motion-clutter-oracle-brief.md, E1.
const scottAnchorNS int64 = 1796695069226558330

type scottPoseReplay struct {
	referenceSeen, held, rebuilt, pickup bool
	footprints                           []l3grid.GuardBox
}

func (s *scottPoseReplay) beforeFrame(f *l2frames.LiDARFrame, cfg *TrackingPipelineConfig) string {
	start := time.Duration(f.StartTimestamp.UnixNano() - scottAnchorNS)
	end := start
	if f.EndTimestamp.After(f.StartTimestamp) {
		end += f.EndTimestamp.Sub(f.StartTimestamp)
	}
	// Pickup has no supported recovery in the evidence cut.
	if s.pickup {
		return "pose_unavailable:pickup"
	}
	if end < -1500*time.Millisecond {
		s.referenceSeen = s.referenceSeen || len(f.PolarPoints) > 0
		return ""
	}
	if end >= 32*time.Second {
		s.pickup = true
		return "pose_unavailable:pickup"
	}
	if start < 10*time.Second {
		if !s.held && !isNilInterface(cfg.Tracker) {
			// Conservatively retain every confirmed footprint, stopped actors included.
			s.footprints = holdBoxes(cfg.Tracker.GetConfirmedTracks(), 0)
		}
		s.held = true
		return "pose_suspect:bump"
	}
	// Both movement stages finished at +5 s. The next five seconds are
	// declared stable in this fixture. A run starting here lacks the old
	// occupancy and cannot perform a protected rebuild.
	if !s.rebuilt {
		if !s.referenceSeen || !s.held || cfg.BackgroundManager == nil {
			return "pose_unavailable:missing_history"
		}
		// Never associate against a state in the old sensor frame. Use ordinary
		// expiry even on sparse captures where few rotations reach the callback.
		if !isNilInterface(cfg.Tracker) && len(cfg.Tracker.GetActiveTracks()) > 0 {
			return "pose_unavailable:old_tracks"
		}
		if err := cfg.BackgroundManager.PersistAt(cfg.PoseSnapshotStore, "pre_bump", f.StartTimestamp); err != nil {
			return "pose_unavailable:snapshot"
		}
		if err := cfg.BackgroundManager.ResetGrid(); err != nil {
			return "pose_unavailable:rebuild"
		}
		cfg.BackgroundManager.ProtectPoseFootprints(s.footprints)
		s.rebuilt = true
	}
	return ""
}
