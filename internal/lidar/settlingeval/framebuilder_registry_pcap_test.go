//go:build pcap

package settlingeval

import (
	"path/filepath"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
)

// The evaluation's frame builder is private to the run. It must not replace a
// frame builder registered for the same sensor, which a server's replays look
// up by sensor ID.
func TestRunLeavesTheSensorsRegisteredFrameBuilder(t *testing.T) {
	const sensorID = "test-settling-registry"
	server := l2frames.NewFrameBuilderDI(l2frames.FrameBuilderConfig{SensorID: sensorID})
	l2frames.RegisterFrameBuilder(sensorID, server)
	t.Cleanup(func() {
		l2frames.UnregisterFrameBuilder(sensorID)
		server.Close()
	})

	if _, err := Run(Config{PCAPFile: filepath.Clean(fixturePCAP), SensorID: sensorID, UDPPort: fixturePort, DurationSeconds: 2}); err != nil {
		t.Fatalf("Run: %v", err)
	}
	if got := l2frames.GetFrameBuilder(sensorID); got != server {
		t.Fatal("Run replaced the sensor's registered frame builder")
	}
}
