package motionexport

import (
	"bufio"
	"crypto/sha256"
	"encoding/binary"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"time"
)

// Recording is the source-bound motion export consumed by offline tracking.
// Its digests identify the same evidence used by Gerardus's trajectory.
type Recording struct {
	Manifest     Manifest
	RunSHA256    string
	FramesSHA256 string
	Epoch        time.Time
	frames       []FrameRecord
	dir          string
}

// Frame returns the clock record named by a trajectory sample.
func (r *Recording) Frame(index int) (FrameRecord, bool) {
	if index < 0 || index >= len(r.frames) {
		return FrameRecord{}, false
	}
	return r.frames[index], true
}

// OpenRecording reads the stable motion-export manifest and frame clock.
func OpenRecording(dir string) (*Recording, error) {
	result := &Recording{dir: dir}
	raw, err := os.ReadFile(filepath.Join(dir, "run.json"))
	if err != nil {
		return nil, fmt.Errorf("read motion manifest: %w", err)
	}
	result.RunSHA256 = fmt.Sprintf("%x", sha256.Sum256(raw))
	if err := json.Unmarshal(raw, &result.Manifest); err != nil {
		return nil, fmt.Errorf("decode motion manifest: %w", err)
	}
	m := result.Manifest
	if m.Schema != ManifestSchema || m.Time.Source != TimeAzimuthClock || m.Coordinates["frame"] != "sensor, before any motion correction" {
		return nil, fmt.Errorf("motion replay needs %s with a sensor frame and %s point times", ManifestSchema, TimeAzimuthClock)
	}
	if len(m.Files) == 0 || m.Frames.Exported <= 0 || m.Sensor["sensor_id"] == "" {
		return nil, fmt.Errorf("motion manifest is missing files, frames or sensor identity")
	}
	result.Epoch, err = time.Parse(time.RFC3339Nano, m.Time.EpochUTC)
	if err != nil {
		return nil, fmt.Errorf("motion epoch: %w", err)
	}
	clock, err := os.Open(filepath.Join(dir, "frames.csv"))
	if err != nil {
		return nil, fmt.Errorf("open motion frame clock: %w", err)
	}
	defer clock.Close()
	hash := sha256.New()
	result.frames, err = readFrameRecords(csv.NewReader(io.TeeReader(clock, hash)))
	if err != nil {
		return nil, fmt.Errorf("read motion frame clock: %w", err)
	}
	result.FramesSHA256 = hex.EncodeToString(hash.Sum(nil))
	if len(result.frames) != m.Frames.Exported {
		return nil, fmt.Errorf("motion frame clock has %d records, manifest says %d", len(result.frames), m.Frames.Exported)
	}
	return result, nil
}

func readFrameRecords(r *csv.Reader) ([]FrameRecord, error) {
	head, err := r.Read()
	if err != nil {
		return nil, err
	}
	fields := [...]string{"frame", "rotation", "start_s", "points", "complete", "packet_gaps", "clock_ok", "period_s", "rms_resid_us", "max_resid_us"}
	columns := [len(fields)]int{}
	for i, name := range fields {
		for j, column := range head {
			if column == name {
				if columns[i] != 0 {
					return nil, fmt.Errorf("duplicate %s column", name)
				}
				columns[i] = j + 1
			}
		}
		if columns[i] == 0 {
			return nil, fmt.Errorf("missing %s column", name)
		}
	}
	var out []FrameRecord
	for {
		row, err := r.Read()
		if err == io.EOF {
			return out, nil
		}
		if err != nil {
			return nil, err
		}
		value := func(k int) string { return row[columns[k]-1] }
		frame, e1 := strconv.ParseUint(value(0), 10, 32)
		rotation, e2 := strconv.Atoi(value(1))
		start, e3 := strconv.ParseFloat(value(2), 64)
		points, e4 := strconv.Atoi(value(3))
		complete, e5 := strconv.ParseBool(value(4))
		gaps, e6 := strconv.Atoi(value(5))
		clockOK, e7 := strconv.ParseBool(value(6))
		period, e8 := strconv.ParseFloat(value(7), 64)
		rms, e9 := strconv.ParseFloat(value(8), 64)
		maxResidual, e10 := strconv.ParseFloat(value(9), 64)
		if e1 != nil || e2 != nil || e3 != nil || e4 != nil || e5 != nil || e6 != nil || e7 != nil || e8 != nil || e9 != nil || e10 != nil ||
			frame != uint64(len(out)) || rotation < 0 || points < 0 || gaps < 0 ||
			!finiteRecordingValue(start) || !finiteRecordingValue(period) || !finiteRecordingValue(rms) || !finiteRecordingValue(maxResidual) ||
			period < 0 || rms < 0 || maxResidual < rms || (clockOK && period <= 0) {
			return nil, fmt.Errorf("invalid frame clock row %d", len(out)+2)
		}
		if i := len(out) - 1; i >= 0 && (start <= out[i].StartS || rotation <= out[i].Rotation) {
			return nil, fmt.Errorf("non-increasing frame clock at row %d", len(out)+2)
		}
		out = append(out, FrameRecord{
			Frame: uint32(frame), Rotation: rotation, StartS: start, Points: points, Complete: complete, PacketGaps: gaps,
			Clock: ClockFit{OK: clockOK, PeriodS: period, RMSResidUS: rms, MaxResidUS: maxResidual},
		})
	}
}

// Replay visits each recorded rotation once. Its point slice is valid only
// for the duration of the callback. LAS files can split between rotations.
func (r *Recording) Replay(visit func(FrameRecord, []LASPoint) error) error {
	var points []LASPoint
	frame := 0
	flush := func() error {
		if err := visit(r.frames[frame], points); err != nil {
			return err
		}
		points = points[:0]
		frame++
		return nil
	}
	seen := map[string]bool{}
	for _, file := range r.Manifest.Files {
		if seen[file.Path] {
			return fmt.Errorf("repeated motion file %q", file.Path)
		}
		seen[file.Path] = true
		if err := r.pointsIn(file, func(point LASPoint) error {
			for frame < len(r.frames) && len(points) == r.frames[frame].Points {
				if err := flush(); err != nil {
					return err
				}
			}
			if frame == len(r.frames) || point.Frame != uint32(frame) {
				return fmt.Errorf("unexpected point for frame %d, expected %d", point.Frame, frame)
			}
			points = append(points, point)
			return nil
		}); err != nil {
			return fmt.Errorf("motion file %q: %w", file.Path, err)
		}
	}
	for frame < len(r.frames) && len(points) == r.frames[frame].Points {
		if err := flush(); err != nil {
			return err
		}
	}
	if frame != len(r.frames) {
		return fmt.Errorf("motion files ended at frame %d of %d", frame, len(r.frames))
	}
	return nil
}

func (r *Recording) pointsIn(file PointFile, visit func(LASPoint) error) error {
	if filepath.Base(file.Path) != file.Path || filepath.Ext(file.Path) != ".las" {
		return fmt.Errorf("expected a motion LAS basename")
	}
	f, err := os.Open(filepath.Join(r.dir, file.Path))
	if err != nil {
		return err
	}
	defer f.Close()
	h := sha256.New()
	n, err := io.Copy(h, f)
	if err != nil {
		return err
	}
	if n != file.Bytes || hex.EncodeToString(h.Sum(nil)) != file.SHA256 {
		return fmt.Errorf("digest or size does not match run.json")
	}
	const pointOffset = lasHeaderSize + vlrHeaderSize + 3*extraDescSize
	var header [pointOffset]byte
	if _, err := f.ReadAt(header[:], 0); err != nil {
		return err
	}
	le := binary.LittleEndian
	if n < pointOffset || (n-pointOffset)%lasRecordLength != 0 || uint64((n-pointOffset)/lasRecordLength) != file.Points ||
		string(header[:4]) != "LASF" || header[24] != 1 || header[25] != 4 || header[104] != 6 ||
		le.Uint32(header[96:]) != pointOffset || le.Uint16(header[105:]) != lasRecordLength || le.Uint64(header[247:]) != file.Points {
		return fmt.Errorf("unexpected LAS layout or point count")
	}
	for i := 0; i < 3; i++ {
		if le.Uint64(header[131+i*8:]) != math.Float64bits(lasScale) || le.Uint64(header[155+i*8:]) != 0 {
			return fmt.Errorf("unexpected LAS axes or offset")
		}
	}
	for i, name := range []string{"ring", "azimuth_deg", "frame"} {
		start := lasHeaderSize + vlrHeaderSize + i*extraDescSize
		if string(header[start+4:start+4+len(name)]) != name || header[start+4+len(name)] != 0 || header[start+2] != [...]byte{1, 9, 5}[i] {
			return fmt.Errorf("unexpected LAS field %s", name)
		}
	}
	if _, err := f.Seek(pointOffset, io.SeekStart); err != nil {
		return err
	}
	reader := bufio.NewReaderSize(f, 256<<10)
	var b [lasRecordLength]byte
	for i := uint64(0); i < file.Points; i++ {
		if _, err := io.ReadFull(reader, b[:]); err != nil {
			return err
		}
		p := LASPoint{
			X: float64(int32(le.Uint32(b[0:]))) * lasScale, Y: float64(int32(le.Uint32(b[4:]))) * lasScale,
			Z: float64(int32(le.Uint32(b[8:]))) * lasScale, Intensity: b[12], TimeS: math.Float64frombits(le.Uint64(b[22:])),
			Ring: b[30], AzimuthDeg: math.Float32frombits(le.Uint32(b[31:])), Frame: le.Uint32(b[35:]),
		}
		if !finiteRecordingValue(p.TimeS) || p.Ring == 0 || p.Frame < file.FirstFrame || p.Frame > file.LastFrame ||
			(i == 0 && p.Frame != file.FirstFrame) || (i == file.Points-1 && p.Frame != file.LastFrame) {
			return fmt.Errorf("invalid point %d", i)
		}
		if err := visit(p); err != nil {
			return err
		}
	}
	return nil
}

func finiteRecordingValue(value float64) bool {
	return !math.IsNaN(value) && !math.IsInf(value, 0)
}
