package scene

import (
	"bufio"
	"bytes"
	"compress/gzip"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"slices"
	"strconv"

	"github.com/banshee-data/velocity.report/internal/lidar/l5tracks"
	"github.com/banshee-data/velocity.report/internal/lidar/l8analytics"
	sceneexport "github.com/banshee-data/velocity.report/internal/scene"
)

func movementsMain(args []string, out io.Writer) int {
	fs := flag.NewFlagSet("velocity scene movements", flag.ContinueOnError)
	shadow := fs.String("shadow-splits", "", "VV case NDJSON for offline shadow diagnostics only")
	study := fs.String("passage-study", "", "offline passage study policy JSON")
	members := fs.String("surface-witness", "", "Full matched L4 witnesses for the surface arm")
	arm := fs.String("arm", "", "study arm: baseline, recovery_competitor, body, curve, face, partial, delayed or surface")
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
	var policy l5tracks.TurnPolicy
	if *study != "" || *arm != "" {
		config, err := loadPassageStudy(*study)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			return 1
		}
		if !slices.Contains(config.Arms, *arm) || (*arm == "baseline") != (*shadow == "") {
			fs.Usage()
			return 2
		}
		policy = config.TurnPolicy
	}
	if (*arm == "surface") != (*members != "") {
		fs.Usage()
		return 2
	}
	if err := movementReport(fs.Arg(0), j, out, *shadow, *arm, policy, *members); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}

func movementReport(dir string, j l8analytics.Intersection, out io.Writer, shadow, arm string, policy l5tracks.TurnPolicy, members string) error {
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
	var windows map[[2]string][10]int
	if shadow != "" {
		f, err := os.Open(shadow)
		if err != nil {
			return err
		}
		defer f.Close()
		var index surfaceIndex
		if members != "" {
			index, err = readSurfaceIndex(members)
			if err != nil {
				return err
			}
		}
		windows, err = readPassageWindows(f, h, tracks, policy.Partial, index)
		if err != nil {
			return err
		}
	}
	if arm == "" && shadow != "" {
		// Preserve the original audit schema for callers outside the study.
		return json.NewEncoder(out).Encode(movementEnvelope{"intersection_v1", "", h, j, j.ShadowAudit(tracks, windows)})
	}
	return json.NewEncoder(out).Encode(movementEnvelope{"intersection_v1", arm, h, j, projectArm(j, tracks, windows, arm, policy)})
}

type movementEnvelope struct {
	Version  string                   `json:"method"`
	Arm      string                   `json:"arm,omitempty"`
	Header   sceneexport.Header       `json:"header"`
	Junction l8analytics.Intersection `json:"intersection"`
	l8analytics.MovementAudit
}

type passageStudy struct {
	l5tracks.TurnPolicy
	WitnessSHA  string            `json:"witness_sha256,omitempty"`
	MaskReturns int               `json:"mask_returns,omitempty"`
	NegativeSHA map[string]string `json:"negative_sha256,omitempty"`
	Arms        []string          `json:"arms"`
	Sites       []struct {
		Name           string
		SHA256         string
		Junction       [3]float64
		NoTurnControls bool `json:"no_turn_controls,omitempty"`
	}
}

func loadPassageStudy(path string) (passageStudy, error) {
	var study passageStudy
	data, err := os.ReadFile(path)
	if err != nil {
		return study, err
	}
	d := json.NewDecoder(bytes.NewReader(data))
	d.DisallowUnknownFields()
	if err = d.Decode(&study); err != nil {
		return study, err
	}
	arms := []string{"baseline", "recovery_competitor", "body", "curve"}
	if f := study.Face; f != nil {
		if f.MaxGap <= 0 || f.MaxGap > study.MaxGap || f.MinAlignment <= .8 || f.MinAlignment > 1 || f.MaxDrift <= 0 || f.MaxDrift > study.MaxError {
			return study, fmt.Errorf("invalid face policy")
		}
		arms = append(arms, "face")
	}
	if v := study.Partial; v != nil {
		if study.Face == nil || v.MinLoss <= 0 || v.MinLoss >= 1 || v.MinGrowth <= 0 || v.Clearance <= 0 {
			return study, fmt.Errorf("invalid partial visibility policy")
		}
		arms = append(arms, "partial")
	}
	if v := study.Delayed; v != nil {
		if study.Partial == nil || v.MaxWait < 1 || v.MaxWait > 2 {
			return study, fmt.Errorf("invalid delayed visibility policy")
		}
		arms = append(arms, "delayed")
	}
	if v := study.Surface; v != nil {
		if study.Delayed == nil || v.Band <= 0 || v.MinPoints < 3 || v.Width <= 0 || v.Height <= 0 || v.Incidence <= 0 || v.Incidence > 1 || study.MaskReturns < 20 || len(study.WitnessSHA) != 64 {
			return study, fmt.Errorf("invalid surface policy")
		}
		arms = append(arms, "surface")
	}
	if d.Decode(new(any)) != io.EOF || !slices.Equal(study.Arms, arms) || len(study.Sites) == 0 || study.MaxGap <= 0 || study.MaxGap > .8 || study.MaxError <= 0 || study.MinRadius <= 0 || study.MaxBend <= 15 || study.MaxBend >= 180 {
		return study, fmt.Errorf("invalid passage study")
	}
	return study, nil
}

func projectArm(j l8analytics.Intersection, tracks []l5tracks.PassageFragment, windows map[[2]string][10]int, arm string, policy l5tracks.TurnPolicy) l8analytics.MovementAudit {
	if arm != "surface" {
		policy.Surface = nil
	}
	if policy.Surface == nil && arm != "delayed" {
		policy.Delayed = nil
	}
	if arm != "partial" && policy.Delayed == nil {
		policy.Partial = nil
	}
	switch arm {
	case "recovery_competitor":
		return j.ShadowAudit(tracks, windows)
	case "face", "partial", "delayed", "surface":
		return j.TurnAudit(tracks, windows, policy, true)
	case "body", "curve":
		policy.Face = nil
		return j.TurnAudit(tracks, windows, policy, arm == "curve")
	default:
		return j.Audit(tracks)
	}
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
					var box *l5tracks.PassageBox
					if r.BoxX != nil && r.BoxY != nil {
						box = &l5tracks.PassageBox{X: *r.BoxX, Y: *r.BoxY, Yaw: r.BoxYaw}
					}
					tracks[k].Observed = append(tracks[k].Observed, l5tracks.PassagePoint{Box: box, T: t, X: r.X, Y: r.Y, VX: r.VX, VY: r.VY, Length: r.Length, Width: r.Width, Height: r.Height, Class: r.Class})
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

// readSplitWindows consumes the native VV case export. Bind every count to
// the matching source and measured scene state before it can support a link.
func readSplitWindows(input io.Reader, h sceneexport.Header, tracks []l5tracks.PassageFragment) (map[[2]string][10]int, error) {
	return readPassageWindows(input, h, tracks, nil, nil)
}

func readPassageWindows(input io.Reader, h sceneexport.Header, tracks []l5tracks.PassageFragment, partial *l5tracks.PartialPolicy, index surfaceIndex) (map[[2]string][10]int, error) {
	if partial != nil {
		partial.Windows = make(map[[2]string][10]l5tracks.VisibleSpan)
	}
	start, err := strconv.ParseInt(h.StartNs, 10, 64)
	if err != nil || start < 0 || len(h.SourceVRLOGSHA256) != 64 || h.FrameStride != 1 || h.TrailEstimator != "cv_kf_v1/online" {
		return nil, fmt.Errorf("split shadow requires a fingerprinted full-rate online part")
	}
	byID := map[string][]l5tracks.PassagePoint{}
	for _, t := range tracks {
		byID[t.ID] = t.Observed
	}
	windows := map[[2]string][10]int{}
	scan := bufio.NewScanner(input)
	for scan.Scan() {
		var row struct {
			Recording, From, To, Decision string
			Evidence                      struct {
				Boundary int
				Samples  []struct {
					Source        string
					Cluster       *int64
					Rotation      *uint64
					Time          int64
					X, Y          *float64
					Returns       int
					Reconstructed bool
					Support       *struct{ Rear, Front, Side *float64 }
				}
			}
		}
		if err := json.Unmarshal(scan.Bytes(), &row); err != nil {
			return nil, err
		}
		if row.Recording != h.SourceVRLOGSHA256 {
			return nil, fmt.Errorf("VV split recording mismatch")
		}
		isTurn := partial != nil && (row.Decision == "weak_body" || row.Decision == "different_body" || row.Decision == "direction")
		if row.Decision != "too_far" && !isTurn {
			continue
		}
		key := [2]string{row.From, row.To}
		p, q := byID[row.From], byID[row.To]
		samples := row.Evidence.Samples
		if isTurn {
			if _, exists := partial.Windows[key]; exists {
				return nil, fmt.Errorf("duplicate visibility window %v", key)
			}
		}
		if _, dup := windows[key]; dup || len(p) < 4 || len(q) < 6 || row.Evidence.Boundary != 4 || len(samples) != 10 {
			return nil, fmt.Errorf("invalid or repeated VV split %v", key)
		}
		var counts [10]int
		var spans [10]l5tracks.VisibleSpan
		for i, s := range samples {
			var point l5tracks.PassagePoint
			if i < 4 {
				point = p[len(p)-4+i]
			} else {
				point = q[i-4]
			}
			sameTime := s.Time >= start && (s.Time-start)/1000 == int64(math.Round(point.T*1e6))
			samePosition := s.X != nil && s.Y != nil && math.Hypot(*s.X-point.X, *s.Y-point.Y) <= .01
			sameLeg := s.Source != "" && (s.Source == samples[0].Source) == (i < 4) &&
				(i < 4 || s.Source == samples[4].Source)
			if !sameTime || !samePosition || !sameLeg {
				return nil, fmt.Errorf("VV split %v sample %d does not match the scene", key, i)
			}
			if s.Reconstructed {
				counts[i] = s.Returns
				if v := s.Support; isTurn && v != nil && v.Front != nil && v.Rear != nil && v.Side != nil {
					spans[i] = l5tracks.VisibleSpan{Rear: *v.Rear, Front: *v.Front, Side: *v.Side, Count: s.Returns}
					if index != nil && s.Cluster != nil && s.Rotation != nil {
						members, ok := index[memberKey{s.Time, *s.Cluster}]
						if ok && members.rotation == *s.Rotation && len(members.points) == s.Returns {
							spans[i].Centre = &[2]float64{*s.X, *s.Y}
							spans[i].Points = members.points
						}
					}
				}
			}
		}
		if isTurn {
			partial.Windows[key] = spans
		} else {
			windows[key] = counts
		}
	}
	return windows, scan.Err()
}
