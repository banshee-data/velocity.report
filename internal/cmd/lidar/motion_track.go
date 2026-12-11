//go:build pcap

package lidar

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	radarassets "github.com/banshee-data/velocity.report"
	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/egotrack"
	"github.com/banshee-data/velocity.report/internal/lidar/motionexport"
	"github.com/banshee-data/velocity.report/internal/lidar/motiontrack"
	"github.com/banshee-data/velocity.report/internal/version"
)

// MotionTrackMain runs world-frame tracking against previously recorded data.
func MotionTrackMain(args []string) int {
	fs := flag.NewFlagSet("velocity lidar motion-track", flag.ContinueOnError)
	motion := fs.String("motion-export", "", "directory from lidar-motion-export")
	trajectory := fs.String("trajectory", "", "source-bound Gerardus ego-trajectory/v0 JSON")
	reference := fs.String("reference", "", "reviewed static reference in the trajectory frame")
	out := fs.String("out", "", "new NDJSON file for offline review")
	tuning := fs.String("config", config.DefaultConfigPath, "tracking tuning JSON")
	if err := fs.Parse(args); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 2
	}
	if *motion == "" || *trajectory == "" || *reference == "" || *out == "" || fs.NArg() != 0 {
		fs.Usage()
		return 2
	}
	if err := writeMotionTracks(*motion, *trajectory, *reference, *tuning, *out); err != nil {
		fmt.Fprintln(os.Stderr, "motion-track:", err)
		return 1
	}
	return 0
}

func writeMotionTracks(motionDir, path, referencePath, tuningPath, output string) error {
	recording, err := motionexport.OpenRecording(motionDir)
	if err != nil {
		return err
	}
	trajectoryBytes, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	trajectory, err := egotrack.Read(bytes.NewReader(trajectoryBytes))
	if err != nil {
		return err
	}
	trajectoryHash := fmt.Sprintf("%x", sha256.Sum256(trajectoryBytes))
	referenceBytes, err := os.ReadFile(referencePath)
	if err != nil {
		return err
	}
	var reference motiontrack.Reference
	if err := json.Unmarshal(referenceBytes, &reference); err != nil {
		return fmt.Errorf("decode reference: %w", err)
	}
	tuning, err := config.LoadTuningConfigOrEmbedded(tuningPath, radarassets.TuningDefaults)
	if err != nil {
		return err
	}
	if err := tuning.ValidateImplementedEngines(); err != nil {
		return err
	}
	tuningBytes, err := json.Marshal(tuning)
	if err != nil {
		return err
	}
	// Install the output only after every input file and frame has verified.
	f, err := os.CreateTemp(filepath.Dir(output), ".motion-track-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	defer f.Close()
	enc := json.NewEncoder(f)
	if err := enc.Encode(map[string]any{
		"schema": "velocity.report/motion-track-replay/v1", "review_only": true,
		"frame": trajectory.Frame, "epoch_utc": recording.Epoch, "build_git_sha": version.GitSHA,
		"run_sha256": recording.RunSHA256, "frames_sha256": recording.FramesSHA256,
		"trajectory_sha256": trajectoryHash, "reference_sha256": fmt.Sprintf("%x", sha256.Sum256(referenceBytes)),
		"tuning_sha256": fmt.Sprintf("%x", sha256.Sum256(tuningBytes)),
	}); err != nil {
		return err
	}
	if err := motiontrack.Replay(recording, trajectory, trajectoryHash, reference, tuning, func(frame motiontrack.Frame) error {
		return enc.Encode(frame)
	}); err != nil {
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	return os.Link(f.Name(), output)
}
