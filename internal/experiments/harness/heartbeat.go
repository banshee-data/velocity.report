package harness

import (
	"path/filepath"
	"time"
)

// Write locally first so a stalled NAS cannot hide the start of a tick.
func (o Options) heartbeat(s Status) error {
	s.Updated = time.Now().UTC()
	if o.LocalStatusDir != "" {
		if err := atomicJSON(filepath.Join(o.LocalStatusDir, "heartbeat.json"), s); err != nil {
			return err
		}
	}
	return atomicJSON(filepath.Join(o.Host.EvidenceRoot, "status", "heartbeat.json"), s)
}

// The scheduling loop waits for each spec. Join the pulse writer before
// changing the status or releasing the tick lock, including on write failure.
func (o Options) startPulse(s Status, interval time.Duration) func() error {
	stop := make(chan struct{})
	done := make(chan error, 1)
	go func() {
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-stop:
				done <- nil
				return
			case <-ticker.C:
				if err := o.heartbeat(s); err != nil {
					done <- err
					return
				}
			}
		}
	}()
	return func() error {
		close(stop)
		return <-done
	}
}
