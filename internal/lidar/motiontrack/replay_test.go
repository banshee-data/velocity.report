package motiontrack

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/egotrack"
	"github.com/banshee-data/velocity.report/internal/lidar/motionexport"
)

const (
	rotations = 100
	bumpFrame = 49
)

var passSpeeds = [2]float64{4, -3}

func position(t float64, vehicle int) (float64, float64) {
	return [2]float64{4, 39}[vehicle] + passSpeeds[vehicle]*t, [2]float64{20, 24}[vehicle]
}

// The labelled test rig moves and turns during each revolution. Both axes
// change steeply over one frame at the bump. The truth is specified in the
// world frame before sampling sensor returns.
func rigPose(t float64) (x, y, yaw float64) {
	bump := math.Min(1, math.Max(0, (t-4.85)*10))
	return 1.6*t + 0.8*bump, 0.20*t - 0.5*bump, 0.08*t + 0.4*bump
}

func fixture(t *testing.T, badClock int) (*motionexport.Recording, *egotrack.Trajectory, Reference) {
	t.Helper()
	dir := t.TempDir()
	epoch := time.Date(2026, 12, 8, 0, 0, 0, 0, time.UTC)
	man := motionexport.Manifest{
		Schema: motionexport.ManifestSchema, Sensor: map[string]string{"sensor_id": "test-rig"},
		Coordinates: map[string]string{"frame": "sensor, before any motion correction"},
		Time:        motionexport.TimeInfo{EpochUTC: epoch.Format(time.RFC3339), Source: motionexport.TimeAzimuthClock, MedianPeriodS: .1},
	}
	trajectory := &egotrack.Trajectory{Schema: egotrack.SchemaV0, Frame: "local", TimeScale: "session_seconds", EpochUTC: man.Time.EpochUTC}
	var clock strings.Builder
	fmt.Fprintln(&clock, "frame,rotation,start_s,points,complete,packet_gaps,clock_ok,period_s,rms_resid_us,max_resid_us")
	for part := range 2 {
		first, end := part*rotations/2, (part+1)*rotations/2
		las := filepath.Join(dir, fmt.Sprintf("part-%d.las", part))
		writer, err := motionexport.CreateLAS(las, "test", epoch)
		if err != nil {
			t.Fatal(err)
		}
		for i := first; i < end; i++ {
			start := float64(i) / 10
			middle := start + .05
			x, y, yaw := rigPose(middle)
			if i != badClock {
				trajectory.Samples = append(trajectory.Samples, egotrack.Sample{
					Frame: i, T: middle, P: [3]float64{x, y, 0}, Q: [4]float64{math.Cos(yaw / 2), 0, 0, math.Sin(yaw / 2)},
					Quality: &egotrack.Quality{SigmaPosM: .01, Residual: .01, InlierFraction: .9},
				})
			}
			write := func(at, wx, wy, wz float64) {
				t.Helper()
				sx, sy, angle := rigPose(at)
				dx, dy := wx-sx, wy-sy
				p := motionexport.LASPoint{
					X: math.Cos(angle)*dx + math.Sin(angle)*dy, Y: -math.Sin(angle)*dx + math.Cos(angle)*dy,
					Z: wz, Frame: uint32(i), TimeS: at, Ring: 1,
				}
				if err := writer.Write(p); err != nil {
					t.Fatal(err)
				}
			}
			for car := range passSpeeds {
				for j := range 24 {
					at := start + .01 + float64(j)*.003
					cx, cy := position(at, car)
					write(at, cx+float64(j%6-3)*.3, cy+float64(j/6-2)*.28, 1+float64(j%3)*.2)
				}
			}
			write(middle, 16, 40, 2)
			fmt.Fprintf(&clock, "%d,%d,%.6f,49,true,0,%t,.1,100,200\n", i, i, start, i != badClock)
		}
		if err := writer.Close(); err != nil {
			t.Fatal(err)
		}
		digest, err := motionexport.Digest(las)
		if err != nil {
			t.Fatal(err)
		}
		man.Files = append(man.Files, motionexport.PointFile{FileDigest: digest, Points: writer.Count(), FirstFrame: uint32(first), LastFrame: uint32(end - 1)})
	}
	man.Frames.Exported = rotations
	encoded, err := json.Marshal(man)
	if err != nil {
		t.Fatal(err)
	}
	for name, data := range map[string][]byte{"run.json": encoded, "frames.csv": []byte(clock.String())} {
		if err := os.WriteFile(filepath.Join(dir, name), data, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	rec, err := motionexport.OpenRecording(dir)
	if err != nil {
		t.Fatal(err)
	}
	trajectory.Source = map[string]string{"run_sha256": rec.RunSHA256, "frames_sha256": rec.FramesSHA256}
	if err := trajectory.Validate(); err != nil {
		t.Fatal(err)
	}
	static := ReferenceScan{Origin: [3]float64{0, 0, 0}}
	for x := -5.0; x <= 95; x += .25 {
		for z := 0.0; z <= 4; z += .25 {
			static.Points = append(static.Points, [3]float64{x, 40, z})
		}
	}
	return rec, trajectory, Reference{
		Schema: ReferenceSchema, Frame: trajectory.Frame, TrajectorySHA256: "labelled-test-trajectory", Scans: []ReferenceScan{static},
	}
}

func TestLabelledPassagesThroughMovingRigBump(t *testing.T) {
	rec, traj, ref := fixture(t, -1)
	var ids [2]int64
	var checked int
	var maxSpeedError, maxPositionError float64
	err := Replay(rec, traj, ref.TrajectorySHA256, ref, config.MustLoadDefaultConfig(), func(frame Frame) error {
		if frame.Frame < 20 || frame.Frame >= rotations-1 {
			return nil
		}
		if frame.Gap != "" || frame.GapBeforeS != 0 || len(frame.Tracks) != 2 {
			return fmt.Errorf("frame %d: expected two observed vehicles, got gap %q, %d points, %d clusters and %d tracks", frame.Frame, frame.Gap, frame.Foreground, frame.Clusters, len(frame.Tracks))
		}
		for vehicle := range passSpeeds {
			x, y := position(frame.TimeS, vehicle)
			a, b := frame.Tracks[0], frame.Tracks[1]
			distance := func(tr Track) float64 { return math.Hypot(float64(tr.X)-x, float64(tr.Y)-y) }
			if distance(b) < distance(a) {
				a = b
			}
			if ids[vehicle] == 0 {
				ids[vehicle] = a.ID
			}
			maxSpeedError = math.Max(maxSpeedError, math.Abs(a.SpeedMPS-math.Abs(passSpeeds[vehicle])))
			maxPositionError = math.Max(maxPositionError, distance(a))
			if a.ID != ids[vehicle] || ids[0] == ids[1] || distance(a) > .5 || maxSpeedError > .35 {
				return fmt.Errorf("frame %d, vehicle %d: ID=%d, position error=%.3f m, speed=%.3f m/s", frame.Frame, vehicle, a.ID, distance(a), a.SpeedMPS)
			}
		}
		checked++
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if checked != rotations-21 {
		t.Fatalf("checked %d labelled rotations", checked)
	}
	t.Logf("%d labelled rotations, two continuous IDs, worst position error %.3f m, worst speed error %.3f m/s", checked, maxPositionError, maxSpeedError)
}

func TestMotionReplayRefusesUnqualifiedClockAndWrongSource(t *testing.T) {
	rec, traj, ref := fixture(t, bumpFrame)
	var atBump Frame
	var adjacentGaps int
	err := Replay(rec, traj, ref.TrajectorySHA256, ref, config.MustLoadDefaultConfig(), func(frame Frame) error {
		switch frame.Frame {
		case bumpFrame:
			atBump = frame
		case bumpFrame - 1, bumpFrame + 1:
			if frame.Gap == "pose_unavailable" && len(frame.Tracks) == 0 {
				adjacentGaps++
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if atBump.Gap != "clock_unavailable" || len(atBump.Tracks) != 0 || adjacentGaps != 2 {
		t.Fatalf("unqualified clock leaked observations: %+v, adjacent gaps %d", atBump, adjacentGaps)
	}
	traj.Source["frames_sha256"] = "another-frame-clock"
	err = Replay(rec, traj, ref.TrajectorySHA256, ref, config.MustLoadDefaultConfig(), func(frame Frame) error {
		t.Fatal("wrong source emitted a frame")
		return nil
	})
	if err == nil || !strings.Contains(err.Error(), "trajectory source does not match") {
		t.Fatalf("wrong source error: %v", err)
	}
	traj.Source["frames_sha256"] = rec.FramesSHA256
	rec.Manifest.Files[0].SHA256 = "wrong-digest"
	err = Replay(rec, traj, ref.TrajectorySHA256, ref, config.MustLoadDefaultConfig(), func(frame Frame) error {
		t.Fatal("unverified point file emitted a frame")
		return nil
	})
	if err == nil || !strings.Contains(err.Error(), "digest or size does not match") {
		t.Fatalf("wrong point-file digest error: %v", err)
	}
}
