// Command lidar-pillars compares an offline KITTI detector with the native
// pipeline. It writes local evidence only. See pointpillars-traffic-trials.md.
package main

import (
	"bufio"
	"bytes"
	"cmp"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"path/filepath"
	"slices"

	"github.com/banshee-data/velocity.report/internal/lidar/eligibility"
	"github.com/banshee-data/velocity.report/internal/lidar/eligibility/eligibilitycli"
	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/replayeval"
	"github.com/banshee-data/velocity.report/internal/version"
)

type recipe struct {
	Capture   string   `json:"capture_sha256"`
	Tuning    string   `json:"tuning"`
	TuningSHA string   `json:"tuning_sha256"`
	Sensor    string   `json:"sensor"`
	Port      int      `json:"port"`
	Warmup    float64  `json:"warmup_seconds"`
	Rotations int      `json:"rotations"`
	First     int      `json:"first_scored"`
	Split     string   `json:"split"`
	SplitSHA  string   `json:"split_sha256"`
	Ignore    []string `json:"ignore_objects"`
	Detector  struct {
		Weights    string  `json:"weights_sha256"`
		Score      float64 `json:"score_min"`
		MaxBoxes   int     `json:"max_boxes"`
		NMS        float64 `json:"nms_iou"`
		MaxPillars int     `json:"max_pillars"`
		Capacity   int     `json:"points_per_pillar"`
		Threads    int     `json:"threads"`
	} `json:"detector"`
	Digest string `json:"-"`
}

type key struct {
	Index int    `json:"index"`
	NS    int64  `json:"ns"`
	SHA   string `json:"xyzi_sha256"`
}

type sample struct {
	Sequence     int64
	X, Y, VX, VY float32
	Class        string `json:",omitempty"`
}

type frame struct {
	key
	Count  int      `json:"count"`
	Scored bool     `json:"scored"`
	Native []sample `json:"native"`
}

func observations(tracks []*l5tracks.TrackedObject, classes map[string]string) []sample {
	// The same support rule as tracking_pipeline's online state estimates.
	var rows []sample
	for _, t := range tracks {
		if t.TrackState == l5tracks.TrackConfirmed && t.Misses == 0 && t.LastResidual.Valid {
			rows = append(rows, sample{Sequence: t.CreationSequence, X: t.X, Y: t.Y, VX: t.VX, VY: t.VY, Class: classes[t.TrackID]})
		}
	}
	slices.SortFunc(rows, func(a, b sample) int { return cmp.Compare(a.Sequence, b.Sequence) })
	return rows
}

func digest(b []byte) string { return fmt.Sprintf("sha256:%x", sha256.Sum256(b)) }

func checkFile(path, want string) error {
	got, err := eligibility.FileSHA256(path)
	if err != nil {
		return err
	}
	if got != want {
		return fmt.Errorf("unexpected digest of %s: %s", path, got)
	}
	return nil
}

func parseRecipe(raw []byte) (recipe, error) {
	var r recipe
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&r); err != nil {
		return r, err
	}
	d := r.Detector
	if dec.Decode(new(any)) != io.EOF || r.Rotations <= r.First || r.First < 0 || r.Warmup < 0 || r.Sensor == "" ||
		r.Port < 1 || r.Port > 65535 || d.Score <= 0 || d.Score >= 1 || d.NMS <= 0 || d.NMS >= 1 ||
		d.MaxBoxes <= 0 || d.Capacity <= 0 || d.MaxPillars <= 0 || d.Threads <= 0 || d.Weights == "" {
		return r, fmt.Errorf("invalid experiment recipe")
	}
	r.Digest = digest(raw)
	return r, nil
}

func main() {
	path := flag.String("recipe", "config/experiments/pointpillars/kirk0.json", "offline experiment recipe")
	pcap := flag.String("pcap", "", "source capture (required for both phases)")
	dir := flag.String("run", "", "new export directory, or existing directory to score")
	pack := flag.String("pack", "", "reviewed annotation pack for scoring")
	split := flag.String("split", "", "split manifest for scoring")
	guard := eligibilitycli.RegisterFlags(flag.CommandLine)
	flag.Parse()
	if flag.NArg() != 1 || *dir == "" || *pcap == "" {
		log.Fatal("supply -pcap, -run and export or score")
	}
	b, err := os.ReadFile(*path)
	if err != nil {
		log.Fatal(err)
	}
	r, err := parseRecipe(b)
	if err != nil {
		log.Fatal(err)
	}
	if version.GitSHA == "" || version.GitSHA == "unknown" {
		log.Fatal("build with make build-lidar-pillars")
	}
	id, err := eligibility.NewHasher().Capture(*pcap)
	if err != nil {
		log.Fatal(err)
	}
	if id.SHA256 != r.Capture {
		log.Fatal("capture differs from recipe")
	}
	if err = checkFile(r.Tuning, r.TuningSHA); err != nil {
		log.Fatal(err)
	}
	request := eligibility.Request{
		Purpose: eligibility.PurposeDevelopmentEvaluation, Experiment: "l4clus0014",
		ConfigDigest: r.Digest, Inputs: []eligibility.Input{{Identity: id}},
		BuildVersion: version.Version, BuildGitSHA: version.GitSHA,
	}
	if _, err = guard.Authorize("lidar-pillars", request); err != nil {
		log.Fatal(err)
	}
	switch flag.Arg(0) {
	case "export":
		err = export(r, *pcap, *dir)
	case "score":
		err = score(r, *dir, *pack, *split)
	default:
		err = fmt.Errorf("expected export or score")
	}
	if err != nil {
		log.Fatal(err)
	}
}

// xyzi writes the unmasked L2 view in native order. Keep intensity in
// sensor units until the detector maps each half into its KITTI input.
func xyzi(buf []byte, pts []l2frames.Point) []byte {
	buf = buf[:0]
	for _, p := range pts {
		for _, v := range []float32{float32(p.X), float32(p.Y), float32(p.Z), float32(p.Intensity)} {
			buf = binary.LittleEndian.AppendUint32(buf, math.Float32bits(v))
		}
	}
	return buf
}

func export(r recipe, path, dir string) error {
	if err := os.Mkdir(dir, 0700); err != nil {
		return err
	}
	raw, err := os.Create(filepath.Join(dir, "rotations.bin"))
	if err != nil {
		return err
	}
	defer raw.Close()
	meta, err := os.Create(filepath.Join(dir, "frames.jsonl"))
	if err != nil {
		return err
	}
	defer meta.Close()
	enc := json.NewEncoder(meta)
	if err = enc.Encode(map[string]string{"recipe": r.Digest, "git": version.GitSHA}); err != nil {
		return err
	}
	w := bufio.NewWriterSize(raw, 1024*1024)
	var count int
	var last int64
	var tapErr error
	var buf []byte
	tap := func(f replayeval.FrameTapFrame) {
		if tapErr != nil {
			return
		}
		pts := f.Frame.Points
		if len(pts) != len(f.Frame.PolarPoints) || len(pts) == 0 || f.At.UnixNano() <= last || f.Scored != (count >= r.First) {
			tapErr = fmt.Errorf("rotation %d: invalid time, scoring boundary or Cartesian count (%d vs %d)", count, len(pts), len(f.Frame.PolarPoints))
			return
		}
		buf = xyzi(buf, pts)
		last = f.At.UnixNano()
		if _, tapErr = w.Write(buf); tapErr == nil {
			tapErr = enc.Encode(frame{key{count, last, digest(buf)}, len(pts), f.Scored, observations(f.Tracks, nil)})
		}
		count++
	}
	_, err = replayeval.Run(replayeval.Config{
		PCAPFile: path, OutDir: filepath.Join(dir, "native"), TuningFile: r.Tuning,
		SensorID: r.Sensor, UDPPort: r.Port, StartSeconds: r.Warmup, WarmupSeconds: r.Warmup,
		MeasurementSourceMode: l5tracks.MeasurementMedoidV0, FrameTap: tap, ProgressEvery: 100,
	})
	if err != nil {
		return err
	}
	if tapErr != nil {
		return tapErr
	}
	if count != r.Rotations {
		return fmt.Errorf("got %d rotations, expected %d", count, r.Rotations)
	}
	if err = w.Flush(); err != nil {
		return err
	}
	if err = raw.Close(); err != nil {
		return err
	}
	return meta.Close()
}
