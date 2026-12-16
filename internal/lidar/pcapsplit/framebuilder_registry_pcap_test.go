//go:build pcap

package pcapsplit

import (
	"context"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
)

// registerServerBuilder stands in for the server's frame builder: the one
// registered for the sensor at startup, which replays look up by sensor ID to
// switch on blocking sends and to drain between the settling and recorded
// passes.
func registerServerBuilder(t *testing.T, sensorID string) *l2frames.FrameBuilder {
	t.Helper()
	fb := l2frames.NewFrameBuilderDI(l2frames.FrameBuilderConfig{SensorID: sensorID})
	l2frames.RegisterFrameBuilder(sensorID, fb)
	t.Cleanup(func() {
		l2frames.UnregisterFrameBuilder(sensorID)
		fb.Close()
	})
	return fb
}

// The capture scan and the period and clip backgrounds run inside the server,
// for the sensor the server is replaying. Their builders are private to the
// pass. Registered under the sensor ID they replaced the server's builder, so
// the next clip replay switched blocking on for a closed builder, dropped
// frames whenever tracking fell behind, and recorded the settling pass's
// queued frames at the head of the VRLOG.
func TestOfflinePassesLeaveTheServersFrameBuilderRegistered(t *testing.T) {
	cfg := fixtureConfig(t)
	server := registerServerBuilder(t, cfg.SensorID)

	if _, err := Analyse(cfg); err != nil {
		t.Fatalf("Analyse: %v", err)
	}
	if got := l2frames.GetFrameBuilder(cfg.SensorID); got != server {
		t.Fatal("Analyse replaced the sensor's registered frame builder")
	}

	if _, err := SettledBackground(context.Background(), cfg); err != nil {
		t.Fatalf("SettledBackground: %v", err)
	}
	if got := l2frames.GetFrameBuilder(cfg.SensorID); got != server {
		t.Fatal("SettledBackground replaced the sensor's registered frame builder")
	}
}
