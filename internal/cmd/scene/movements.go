package scene

import (
	"compress/gzip"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l8analytics"
	sceneexport "github.com/banshee-data/velocity.report/internal/scene"
)

func movementsMain(args []string, out io.Writer) int {
	fs := flag.NewFlagSet("velocity scene movements", flag.ContinueOnError)
	var j l8analytics.Intersection
	fs.Float64Var(&j.X, "x", math.NaN(), "Junction centre X in sensor metres")
	fs.Float64Var(&j.Y, "y", math.NaN(), "Junction centre Y in sensor metres")
	fs.Float64Var(&j.Radius, "radius", 13, "Junction core radius in metres")
	if err := fs.Parse(args); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 2
	}
	if fs.NArg() != 1 || !(j.Radius > 0) || math.IsNaN(j.X+j.Y+j.Radius) || math.IsInf(j.X+j.Y+j.Radius, 0) {
		fs.Usage()
		return 2
	}
	if err := movementReport(fs.Arg(0), j, out); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}

func movementReport(dir string, j l8analytics.Intersection, out io.Writer) error {
	var h sceneexport.Header
	var index sceneexport.ChunkIndex
	for name, dst := range map[string]any{"header.json": &h, "index.json": &index} {
		data, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return err
		}
		if err = json.Unmarshal(data, dst); err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
	}
	if h.Export != sceneexport.KindTracks || h.FrameCount <= 0 || h.ChunkEncoding != "gzip" || h.Units.Length != "m" || h.Version != sceneexport.FormatVersion || index.Version != sceneexport.FormatVersion {
		return fmt.Errorf("expected a metric gzip tracks part")
	}
	tracks, err := movementTracks(dir, h, index)
	if err != nil {
		return err
	}
	return json.NewEncoder(out).Encode(struct {
		Version  string                   `json:"method"`
		Header   sceneexport.Header       `json:"header"`
		Junction l8analytics.Intersection `json:"intersection"`
		l8analytics.MovementAudit
	}{"intersection_v1", h, j, j.Audit(tracks)})
}

func movementTracks(dir string, h sceneexport.Header, index sceneexport.ChunkIndex) ([]l5tracks.PassageFragment, error) {
	var tracks []l5tracks.PassageFragment
	byID := map[string]int{}
	last, count := int64(-1), 0
	for i, c := range index.Chunks {
		if c.ID != i || c.Frames <= 0 {
			return nil, fmt.Errorf("invalid chunk %d", i)
		}
		path := filepath.Join(dir, "frames", fmt.Sprintf("chunk_%04d.ndjson.gz", i))
		err := readMovementChunk(path, func(f sceneexport.Frame, n int) error {
			if f.TimeUs <= last || n > c.Frames || (n == 1 && f.TimeUs != c.StartUs) || (n == c.Frames && f.TimeUs != c.EndUs) {
				return fmt.Errorf("invalid frame %d", n)
			}
			last = f.TimeUs
			count++
			t := float64(last) / 1e6
			for _, r := range f.Tracks {
				k, ok := byID[r.ID]
				if r.ID == "" || (ok && tracks[k].End >= t) {
					return fmt.Errorf("missing or duplicate track ID at %d", last)
				}
				if !ok {
					k = len(tracks)
					byID[r.ID] = k
					tracks = append(tracks, l5tracks.PassageFragment{ID: r.ID})
				}
				tracks[k].End = t
				if !r.Coasted {
					tracks[k].Observed = append(tracks[k].Observed, l5tracks.PassagePoint{T: t, X: r.X, Y: r.Y, VX: r.VX, VY: r.VY, Length: r.Length, Width: r.Width, Height: r.Height, Class: r.Class})
				}
			}
			return nil
		}, c.Frames)
		if err != nil {
			return nil, fmt.Errorf("chunk %d: %w", i, err)
		}
	}
	if count != h.FrameCount {
		return nil, fmt.Errorf("read %d frames, expected %d", count, h.FrameCount)
	}
	return tracks, nil
}

func readMovementChunk(path string, visit func(sceneexport.Frame, int) error, expected int) error {
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	gz, err := gzip.NewReader(f)
	if err != nil {
		return err
	}
	defer gz.Close()
	d := json.NewDecoder(gz)
	for n := 1; ; n++ {
		var frame sceneexport.Frame
		if err := d.Decode(&frame); err != nil {
			if err == io.EOF && n == expected+1 {
				return nil
			}
			return err
		}
		if err := visit(frame, n); err != nil {
			return err
		}
	}
}
