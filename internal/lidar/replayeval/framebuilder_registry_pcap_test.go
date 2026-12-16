//go:build pcap

package replayeval

import (
	"path/filepath"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
)

// The server runs this harness in-process for lane proposals and segment
// clips, for the sensor it is itself replaying. The harness's frame builder is
// private to the run and must not replace the server's registered one, which
// clip replays look up to switch on blocking sends and to drain between
// passes.
func TestRunLeavesTheSensorsRegisteredFrameBuilder(t *testing.T) {
	pcapPath := requireKirk0(t)
	const sensorID = "test-replay-registry"
	server := l2frames.NewFrameBuilderDI(l2frames.FrameBuilderConfig{SensorID: sensorID})
	l2frames.RegisterFrameBuilder(sensorID, server)
	t.Cleanup(func() {
		l2frames.UnregisterFrameBuilder(sensorID)
		server.Close()
	})

	if _, err := Run(Config{
		PCAPFile:        pcapPath,
		OutDir:          filepath.Join(t.TempDir(), "run"),
		SensorID:        sensorID,
		UDPPort:         2369,
		DurationSeconds: 2,
	}); err != nil {
		t.Fatalf("Run: %v", err)
	}
	if got := l2frames.GetFrameBuilder(sensorID); got != server {
		t.Fatal("Run replaced the sensor's registered frame builder")
	}
}
