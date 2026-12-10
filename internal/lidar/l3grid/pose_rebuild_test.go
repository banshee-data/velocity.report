package l3grid

import (
	"testing"
	"time"
)

func TestRebuildProtectsStoppedReturnUntilBackgroundIsVisible(t *testing.T) {
	p := DefaultBackgroundConfig().ToBackgroundParams()
	p.SeedFromFirstObservation = true
	bm := NewBackgroundManagerDI(t.Name(), 1, 360, p, nil)
	bm.SetReplayMode(true)
	bm.ProtectPoseFootprints([]GuardBox{{Y: 10, Length: 2, Width: 2, Height: 2}})
	at := time.Unix(1, 0)
	returns := []PointPolar{{Channel: 1, Distance: 10}}
	for i := 0; i < 100; i++ {
		mask, err := bm.ProcessFramePolarWithMaskAt(returns, at.Add(time.Duration(i)*100*time.Millisecond))
		if err != nil {
			t.Fatal(err)
		}
		locked, _ := bm.LockedForeground(returns, mask)
		if locked[0] || bm.Grid.Cells[0] != (BackgroundCell{}) {
			t.Fatalf("frame %d mask=%v locked=%v cell=%+v", i, mask, locked, bm.Grid.Cells[0])
		}
	}
	returns[0].Distance = 20
	for i := 100; i < 200; i++ {
		if _, err := bm.ProcessFramePolarWithMaskAt(returns, at.Add(time.Duration(i)*100*time.Millisecond)); err != nil {
			t.Fatal(err)
		}
	}
	if cell := bm.Grid.Cells[0]; cell.LockedBaseline != 20 {
		t.Fatalf("visible background behind stopped actor failed to lock: %+v", cell)
	}
}
