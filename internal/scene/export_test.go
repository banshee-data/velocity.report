package scene

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints/recorder"
	"github.com/banshee-data/velocity.report/internal/version"
)

const baseNs = int64(1765057342040018330)

// writeVRLOG records a VRLOG whose frames carry the given timestamps, three
// tracks each, and returns its path.
func writeVRLOG(t *testing.T, timestamps []int64) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "src.vrlog")
	rec, err := recorder.NewRecorder(dir, "hesai-pandar40p")
	if err != nil {
		t.Fatalf("NewRecorder: %v", err)
	}
	for i, ts := range timestamps {
		set := &l9endpoints.TrackSet{FrameID: uint64(i), TimestampNanos: ts}
		for k := 0; k < 3; k++ {
			set.Tracks = append(set.Tracks, l9endpoints.Track{
				TrackID:  fmt.Sprintf("source-track-%d", k),
				SensorID: "hesai-pandar40p",
				State:    l9endpoints.TrackStateConfirmed,
				Misses:   k,
				// 1.23456 exercises rounding; 0.8 must survive exactly.
				X: 1.23456, Y: -2.98765, Z: 0.8,
				VX: 11.111, VY: -0.555,
				SpeedMps: 12.3456, HeadingRad: 0.123456,
				BBoxLength: 4.4444, BBoxWidth: 1.8888, BBoxHeight: 1.5555,
				BBoxHeadingRad:  0.987654,
				ObjectClass:     "car",
				ClassConfidence: 0.87654,
				Covariance4x4:   []float32{1, 2, 3, 4},
			})
		}
		if err := rec.Record(&l9endpoints.FrameBundle{
			FrameID: uint64(i), TimestampNanos: ts, SensorID: "hesai-pandar40p",
			FrameType: l9endpoints.FrameTypeForeground, Tracks: set,
		}); err != nil {
			t.Fatalf("Record %d: %v", i, err)
		}
	}
	if err := rec.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
	return dir
}

func evenTimestamps(n int) []int64 {
	ts := make([]int64, n)
	for i := range ts {
		ts[i] = baseNs + int64(i)*100_000_000
	}
	return ts
}

// readFrames decodes every NDJSON line an export wrote, in chunk order.
func readFrames(t *testing.T, outDir string) []Frame {
	t.Helper()
	paths, err := filepath.Glob(filepath.Join(outDir, "frames", "*.ndjson.gz"))
	if err != nil || len(paths) == 0 {
		t.Fatalf("no chunk files in %s (err %v)", outDir, err)
	}
	var out []Frame
	for _, p := range paths {
		f, err := os.Open(p)
		if err != nil {
			t.Fatalf("open %s: %v", p, err)
		}
		gz, err := gzip.NewReader(f)
		if err != nil {
			t.Fatalf("gzip %s: %v", p, err)
		}
		dec := json.NewDecoder(gz)
		for dec.More() {
			var fr Frame
			if err := dec.Decode(&fr); err != nil {
				t.Fatalf("decode %s: %v", p, err)
			}
			out = append(out, fr)
		}
		_ = gz.Close()
		_ = f.Close()
	}
	return out
}

func readHeader(t *testing.T, outDir string) Header {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(outDir, "header.json"))
	if err != nil {
		t.Fatalf("read header: %v", err)
	}
	var h Header
	if err := json.Unmarshal(b, &h); err != nil {
		t.Fatalf("unmarshal header: %v", err)
	}
	return h
}

func TestExportStrideRetainsEveryNthFrame(t *testing.T) {
	src := writeVRLOG(t, evenTimestamps(20))
	for _, stride := range []int{1, 2, 5} {
		out := filepath.Join(t.TempDir(), "out")
		res, err := Export(Options{VRLOGPath: src, OutDir: out, Stride: stride})
		if err != nil {
			t.Fatalf("stride %d: %v", stride, err)
		}
		want := 20 / stride
		if res.Header.FrameCount != want {
			t.Errorf("stride %d: retained %d frames, want %d", stride, res.Header.FrameCount, want)
		}
		frames := readFrames(t, out)
		for i, f := range frames {
			wantUs := int64(i*stride) * 100_000
			if f.TimeUs != wantUs {
				t.Errorf("stride %d frame %d: t %d us, want %d", stride, i, f.TimeUs, wantUs)
			}
		}
	}
}

func TestExportPreservesTimestampsExactly(t *testing.T) {
	// Deliberately uneven, as real rotations are: 198, 203, 201 ms.
	ts := []int64{baseNs, baseNs + 198_000_000, baseNs + 401_000_000, baseNs + 602_000_000}
	src := writeVRLOG(t, ts)
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: src, OutDir: out}); err != nil {
		t.Fatalf("Export: %v", err)
	}
	frames := readFrames(t, out)
	if len(frames) != len(ts) {
		t.Fatalf("got %d frames, want %d", len(frames), len(ts))
	}
	// Relative microseconds must reproduce the uneven source intervals exactly.
	for i, f := range frames {
		wantUs := (ts[i] - ts[0]) / 1000
		if f.TimeUs != wantUs {
			t.Errorf("frame %d: t %d us, want %d (intervals must survive intact)", i, f.TimeUs, wantUs)
		}
	}
}

func TestExportRoundsGeometryButNotTime(t *testing.T) {
	src := writeVRLOG(t, evenTimestamps(2))
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: src, OutDir: out}); err != nil {
		t.Fatalf("Export: %v", err)
	}
	tracks := readFrames(t, out)[0].Tracks
	if tracks[0].Coasted || !tracks[1].Coasted {
		t.Fatal("track projection lost recorded observation support")
	}
	tr := tracks[0]
	for _, c := range []struct {
		name string
		got  float64
		want float64
	}{
		{"x", tr.X, 1.23},
		{"y", tr.Y, -2.99},
		{"z", tr.Z, 0.8},
		{"speed", tr.Speed, 12.35},
		{"length", tr.Length, 4.44},
		{"heading", tr.Heading, 0.123},
		{"box yaw", tr.BoxYaw, 0.988},
	} {
		if c.got != c.want {
			t.Errorf("%s = %v, want %v", c.name, c.got, c.want)
		}
	}
}

func TestExportDropsUnneededTrackFields(t *testing.T) {
	src := writeVRLOG(t, evenTimestamps(2))
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: src, OutDir: out}); err != nil {
		t.Fatalf("Export: %v", err)
	}
	b, err := os.ReadFile(filepath.Join(out, "frames", "chunk_0000.ndjson.gz"))
	if err != nil {
		t.Fatalf("read chunk: %v", err)
	}
	_ = b
	frames := readFrames(t, out)
	raw, err := json.Marshal(frames[0])
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	for _, banned := range []string{"covariance", "Covariance", "hits", "misses", "sensor_id"} {
		if strings.Contains(string(raw), banned) {
			t.Errorf("exported frame carries %q; the viewer does not need it", banned)
		}
	}
}

func TestExportRekeysTrackIDsLocally(t *testing.T) {
	src := writeVRLOG(t, evenTimestamps(4))
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: src, OutDir: out}); err != nil {
		t.Fatalf("Export: %v", err)
	}
	frames := readFrames(t, out)
	first := frames[0].Tracks[0].ID
	if strings.Contains(first, "source-track") {
		t.Errorf("track ID %q leaks the source identifier", first)
	}
	// Stable within the part, so trails stay continuous.
	if got := frames[3].Tracks[0].ID; got != first {
		t.Errorf("track ID changed across frames: %q then %q", first, got)
	}
}

func TestExportKeepsTrackIDsForADeviceView(t *testing.T) {
	// The operator's Tracks page matches a clicked box to the run's tracks by
	// identifier, so an export that stays on the device keeps the tracker's.
	src := writeVRLOG(t, evenTimestamps(4))
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: src, OutDir: out, KeepTrackIDs: true}); err != nil {
		t.Fatalf("Export: %v", err)
	}
	frames := readFrames(t, out)
	if got := frames[0].Tracks[0].ID; !strings.Contains(got, "source-track") {
		t.Errorf("track ID = %q, want the source identifier", got)
	}
}

func TestExportChunkRollover(t *testing.T) {
	src := writeVRLOG(t, evenTimestamps(25))
	out := filepath.Join(t.TempDir(), "out")
	// Frames are 100 ms apart, so a 1 s target closes a chunk every 11 frames
	// (the first frame past the span closes it).
	res, err := Export(Options{VRLOGPath: src, OutDir: out, ChunkSeconds: 1.0})
	if err != nil {
		t.Fatalf("Export: %v", err)
	}
	if res.Chunks < 2 {
		t.Errorf("got %d chunks, want several for 25 frames at a 1 s target", res.Chunks)
	}
	var idx ChunkIndex
	b, err := os.ReadFile(filepath.Join(out, "index.json"))
	if err != nil {
		t.Fatalf("read index: %v", err)
	}
	if err := json.Unmarshal(b, &idx); err != nil {
		t.Fatalf("unmarshal index: %v", err)
	}
	if len(idx.Chunks) != res.Chunks {
		t.Fatalf("index lists %d chunks, result reported %d", len(idx.Chunks), res.Chunks)
	}
	total := 0
	for _, c := range idx.Chunks {
		total += c.Frames
	}
	if total != res.Header.FrameCount {
		t.Errorf("index accounts for %d frames, header says %d", total, res.Header.FrameCount)
	}
	// Every chunk but the last should cover about the target span.
	for i, c := range idx.Chunks[:len(idx.Chunks)-1] {
		span := float64(c.EndUs-c.StartUs) / 1e6
		if span < 0.8 || span > 1.3 {
			t.Errorf("chunk %d spans %.2f s, want about the 1 s target", i, span)
		}
	}
	// Index timestamps must bracket their chunk and advance across chunks.
	for i, c := range idx.Chunks {
		if c.StartUs > c.EndUs {
			t.Errorf("chunk %d: start %d after end %d", i, c.StartUs, c.EndUs)
		}
		if i > 0 && c.StartUs <= idx.Chunks[i-1].EndUs {
			t.Errorf("chunk %d does not advance past chunk %d", i, i-1)
		}
	}
}

func TestExportDropsLeadingNonMonotonicFrame(t *testing.T) {
	// The documented artefact: frame 0 carries a wall-clock stamp from the end
	// of the recording, every later frame carries capture time.
	ts := evenTimestamps(10)
	ts[0] = baseNs + 999_000_000_000
	src := writeVRLOG(t, ts)

	out := filepath.Join(t.TempDir(), "out")
	res, err := Export(Options{VRLOGPath: src, OutDir: out})
	if err != nil {
		t.Fatalf("Export: %v", err)
	}
	if res.DroppedNonMonotonic != 1 {
		t.Errorf("dropped %d frames, want exactly 1", res.DroppedNonMonotonic)
	}
	if res.Header.FrameCount != 9 {
		t.Errorf("retained %d frames, want 9", res.Header.FrameCount)
	}
	if res.Header.DurationSec <= 0 {
		t.Errorf("duration %.3f s; dropping the bad frame should give a positive span",
			res.Header.DurationSec)
	}
	frames := readFrames(t, out)
	for i := 1; i < len(frames); i++ {
		if frames[i].TimeUs <= frames[i-1].TimeUs {
			t.Fatalf("frame %d does not advance: %d then %d", i, frames[i-1].TimeUs, frames[i].TimeUs)
		}
	}
}

func TestExportRefusesThoroughlyMixedTimeDomains(t *testing.T) {
	// Alternating domains: not one bad frame, a broken recording.
	ts := make([]int64, 40)
	for i := range ts {
		if i%2 == 0 {
			ts[i] = baseNs + int64(i)*100_000_000
		} else {
			ts[i] = baseNs + 999_000_000_000 + int64(i)*100_000_000
		}
	}
	src := writeVRLOG(t, ts)
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: src, OutDir: out}); err == nil {
		t.Fatal("expected an error for a recording with mixed time domains")
	} else if !strings.Contains(err.Error(), "non-monotonic") {
		t.Errorf("error %q does not explain the time-domain problem", err)
	}
}

func TestExportHeaderMetadata(t *testing.T) {
	oldVersion, oldSHA := version.Version, version.GitSHA
	version.Version, version.GitSHA = "0.5.1-vrlog-generator-test", "abc1234"
	t.Cleanup(func() { version.Version, version.GitSHA = oldVersion, oldSHA })
	src := writeVRLOG(t, evenTimestamps(12))
	// Exporting with a different binary must not rewrite recording provenance.
	version.Version, version.GitSHA = "0.5.1-scene-exporter-test", "def5678"
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{
		VRLOGPath: src, OutDir: out, Stride: 2, Site: "soma1", Title: "SoMa 1",
	}); err != nil {
		t.Fatalf("Export: %v", err)
	}
	h := readHeader(t, out)
	if h.Version != FormatVersion {
		t.Errorf("version %d, want %d", h.Version, FormatVersion)
	}
	if h.Export != KindTracks {
		t.Errorf("export kind %q, want %q", h.Export, KindTracks)
	}
	if h.FrameStride != 2 {
		t.Errorf("frame_stride %d, want 2", h.FrameStride)
	}
	if h.ChunkEncoding != "gzip" {
		t.Errorf("chunk_encoding %q, want gzip", h.ChunkEncoding)
	}
	if h.Site != "soma1" || h.Title != "SoMa 1" {
		t.Errorf("site/title = %q/%q", h.Site, h.Title)
	}
	if h.SourceVRLOGSHA256 == "" {
		t.Error("source_vrlog_sha256 missing; an export must name the run it came from")
	}
	if h.BuildVersion != "0.5.1-vrlog-generator-test" {
		t.Errorf("build_version %q, want the binary that generated the VRLOG", h.BuildVersion)
	}
	if h.BuildGitSHA != "abc1234" {
		t.Errorf("build_git_sha %q, want the commit that generated the VRLOG", h.BuildGitSHA)
	}
	// The header states its own units, rounding and evidence, so a copied
	// part can be read without this package.
	if h.Units != (Units{Length: "m", Speed: "m/s", Angle: "rad"}) {
		t.Errorf("units %+v, want metres, metres per second and radians", h.Units)
	}
	if h.CoordinateRoundingM != 0.01 {
		t.Errorf("coordinate_rounding_m %v, want 0.01", h.CoordinateRoundingM)
	}
	if h.Evidence != (Evidence{Tracks: EvidenceInferred}) {
		t.Errorf("evidence %+v, want tracks inferred and no point layer", h.Evidence)
	}
	if h.DurationSec <= 0 {
		t.Errorf("duration_sec %.3f, want positive", h.DurationSec)
	}
}

func TestExportRejectsMissingAndEmptySources(t *testing.T) {
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: filepath.Join(t.TempDir(), "nope.vrlog"), OutDir: out}); err == nil {
		t.Error("expected an error for a source that does not exist")
	}

	src := writeVRLOG(t, evenTimestamps(4))
	if _, err := Export(Options{VRLOGPath: src, OutDir: out, StartFrame: 99}); err == nil {
		t.Error("expected an error when the start frame is past the end of the recording")
	}
}

func TestExportFrameRangeBounds(t *testing.T) {
	src := writeVRLOG(t, evenTimestamps(30))
	out := filepath.Join(t.TempDir(), "out")
	res, err := Export(Options{VRLOGPath: src, OutDir: out, StartFrame: 5, FrameCount: 10})
	if err != nil {
		t.Fatalf("Export: %v", err)
	}
	if res.Header.FrameCount != 10 {
		t.Fatalf("retained %d frames, want 10", res.Header.FrameCount)
	}
	frames := readFrames(t, out)
	// The window is rebased, so its own first frame is offset zero.
	if frames[0].TimeUs != 0 {
		t.Errorf("first frame t %d us, want 0 (window is rebased to its own start)", frames[0].TimeUs)
	}
	if h := readHeader(t, out); h.StartNs != "1765057342540018330" {
		t.Errorf("start_ns %q, want the absolute time of source frame 5", h.StartNs)
	}
}

func TestEncodeBase36(t *testing.T) {
	for _, c := range []struct {
		in   int
		want string
	}{{0, "0"}, {9, "9"}, {10, "a"}, {35, "z"}, {36, "10"}, {1295, "zz"}} {
		if got := encodeBase36(c.in); got != c.want {
			t.Errorf("encodeBase36(%d) = %q, want %q", c.in, got, c.want)
		}
	}
}

// A recording interleaves background snapshots with sensor rotations. Stride
// counts rotations, because that is what a frame rate is about; letting
// snapshot placement decide which rotations survive would make the retained
// interval depend on when the background model happened to fire.
func TestExportStrideCountsRotationsNotRecords(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "mixed.vrlog")
	rec, err := recorder.NewRecorder(dir, "hesai-pandar40p")
	if err != nil {
		t.Fatalf("NewRecorder: %v", err)
	}

	// 10 rotations with a snapshot injected after every third one.
	var wantTimes []int64
	rotation := 0
	for i := 0; i < 10; i++ {
		ts := baseNs + int64(i)*100_000_000
		if i > 0 && i%3 == 0 {
			if err := rec.Record(&l9endpoints.FrameBundle{
				FrameID: uint64(1000 + i), TimestampNanos: ts - 1,
				SensorID: "hesai-pandar40p", FrameType: l9endpoints.FrameTypeBackground,
			}); err != nil {
				t.Fatalf("record background: %v", err)
			}
		}
		if err := rec.Record(&l9endpoints.FrameBundle{
			FrameID: uint64(i), TimestampNanos: ts, SensorID: "hesai-pandar40p",
			FrameType: l9endpoints.FrameTypeForeground,
			Tracks: &l9endpoints.TrackSet{Tracks: []l9endpoints.Track{{
				TrackID: "t0", State: l9endpoints.TrackStateConfirmed, X: 1, Y: 2, Z: 0.8,
			}}},
		}); err != nil {
			t.Fatalf("record rotation: %v", err)
		}
		if rotation%2 == 0 {
			wantTimes = append(wantTimes, ts)
		}
		rotation++
	}
	if err := rec.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	out := filepath.Join(t.TempDir(), "out")
	res, err := Export(Options{VRLOGPath: dir, OutDir: out, Stride: 2})
	if err != nil {
		t.Fatalf("Export: %v", err)
	}
	if res.Header.FrameCount != 5 {
		t.Errorf("retained %d frames, want 5 (10 rotations at stride 2)", res.Header.FrameCount)
	}

	frames := readFrames(t, out)
	for i, f := range frames {
		wantUs := (wantTimes[i] - wantTimes[0]) / 1000
		if f.TimeUs != wantUs {
			t.Errorf("frame %d: t %d us, want %d (every second rotation)", i, f.TimeUs, wantUs)
		}
	}
}

// Background snapshots are pipeline state, not observations, and carry an
// inherited timestamp that can sit outside the rotations around them.
func TestExportOmitsBackgroundSnapshots(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "bg.vrlog")
	rec, err := recorder.NewRecorder(dir, "hesai-pandar40p")
	if err != nil {
		t.Fatalf("NewRecorder: %v", err)
	}
	// A recording opens with a snapshot stamped from the end of the capture,
	// which is what the settle-before-recording flow produces.
	if err := rec.Record(&l9endpoints.FrameBundle{
		FrameID: 9999, TimestampNanos: baseNs + 900_000_000_000,
		SensorID: "hesai-pandar40p", FrameType: l9endpoints.FrameTypeBackground,
	}); err != nil {
		t.Fatalf("record background: %v", err)
	}
	for i := 0; i < 6; i++ {
		if err := rec.Record(&l9endpoints.FrameBundle{
			FrameID: uint64(i), TimestampNanos: baseNs + int64(i)*100_000_000,
			SensorID: "hesai-pandar40p", FrameType: l9endpoints.FrameTypeForeground,
		}); err != nil {
			t.Fatalf("record rotation: %v", err)
		}
	}
	if err := rec.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	out := filepath.Join(t.TempDir(), "out")
	res, err := Export(Options{VRLOGPath: dir, OutDir: out})
	if err != nil {
		t.Fatalf("Export: %v", err)
	}
	if res.Header.FrameCount != 6 {
		t.Errorf("retained %d frames, want 6 rotations with the snapshot omitted", res.Header.FrameCount)
	}
	// The leading snapshot must not register as a timestamp problem; it is
	// simply not an observation.
	if res.DroppedNonMonotonic != 0 {
		t.Errorf("dropped %d frames as non-monotonic; a snapshot should be omitted, not fought",
			res.DroppedNonMonotonic)
	}
	if res.Header.DurationSec <= 0 {
		t.Errorf("duration %.3f s, want positive", res.Header.DurationSec)
	}
	frames := readFrames(t, out)
	if frames[0].TimeUs != 0 {
		t.Errorf("first frame t %d us, want 0", frames[0].TimeUs)
	}
}

// Chunks are cut by duration so a boundary means the same thing at any stride.
// A fixed frame count would make a chunk half as long when the stride halves.
func TestChunkSpanIsIndependentOfStride(t *testing.T) {
	src := writeVRLOG(t, evenTimestamps(200)) // 100 ms apart => 20 s of frames

	spans := map[int]float64{}
	for _, stride := range []int{1, 2, 4} {
		out := filepath.Join(t.TempDir(), "out")
		res, err := Export(Options{
			VRLOGPath: src, OutDir: out, Stride: stride, ChunkSeconds: 5.0,
		})
		if err != nil {
			t.Fatalf("stride %d: %v", stride, err)
		}
		var idx ChunkIndex
		b, err := os.ReadFile(filepath.Join(out, "index.json"))
		if err != nil {
			t.Fatalf("read index: %v", err)
		}
		if err := json.Unmarshal(b, &idx); err != nil {
			t.Fatalf("unmarshal index: %v", err)
		}
		first := idx.Chunks[0]
		spans[stride] = float64(first.EndUs-first.StartUs) / 1e6
		if res.Header.ChunkSeconds != 5.0 {
			t.Errorf("stride %d: header chunk_seconds = %v, want 5", stride, res.Header.ChunkSeconds)
		}
	}
	for stride, span := range spans {
		if span < 4.5 || span > 5.5 {
			t.Errorf("stride %d: first chunk spans %.2f s, want about 5 s regardless of stride",
				stride, span)
		}
	}
}

func TestExportCarriesThePublishedBoxCentre(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "src.vrlog")
	rec, err := recorder.NewRecorder(dir, "hesai-pandar40p")
	if err != nil {
		t.Fatalf("NewRecorder: %v", err)
	}
	for i, ts := range evenTimestamps(2) {
		set := &l9endpoints.TrackSet{FrameID: uint64(i), TimestampNanos: ts, Tracks: []l9endpoints.Track{
			{TrackID: "boxed", SensorID: "hesai-pandar40p", State: l9endpoints.TrackStateConfirmed,
				X: 1, Y: 2, BBoxLength: 4.5, BBoxWidth: 1.8, BBoxHeadingRad: 0.5,
				BBoxCenterX: 2.34567, BBoxCenterY: 1.23456, BBoxCenterValid: true},
			{TrackID: "legacy", SensorID: "hesai-pandar40p", State: l9endpoints.TrackStateConfirmed,
				X: 5, Y: 6, BBoxLength: 1, BBoxWidth: 1},
		}}
		if err := rec.Record(&l9endpoints.FrameBundle{FrameID: uint64(i), TimestampNanos: ts,
			SensorID: "hesai-pandar40p", FrameType: l9endpoints.FrameTypeForeground, Tracks: set}); err != nil {
			t.Fatalf("Record %d: %v", i, err)
		}
	}
	if err := rec.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
	out := filepath.Join(t.TempDir(), "out")
	if _, err := Export(Options{VRLOGPath: dir, OutDir: out}); err != nil {
		t.Fatalf("Export: %v", err)
	}
	for _, tr := range readFrames(t, out)[0].Tracks {
		switch {
		case tr.BoxX == nil && tr.BoxY == nil && tr.X == 5:
			// The legacy box has no centre of its own and is drawn at (x, y).
		case tr.BoxX != nil && tr.BoxY != nil && *tr.BoxX == 2.35 && *tr.BoxY == 1.23 && tr.X == 1:
		default:
			t.Errorf("track %+v: want the box model's centre rounded beside the tracked position, and none for the legacy box", tr)
		}
	}
}

// writeRotationsWithSnapshots records the same rotations every time, with a
// background snapshot after each rotation whose index is in snapshotsAfter.
// It stands for one capture replayed at two speeds: the rotations are the
// replay's, the snapshots the publisher's, and their number varies with speed.
func writeRotationsWithSnapshots(t *testing.T, rotations int, snapshotsAfter map[int]bool) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "speed.vrlog")
	rec, err := recorder.NewRecorder(dir, "hesai-pandar40p")
	if err != nil {
		t.Fatalf("NewRecorder: %v", err)
	}
	for i := 0; i < rotations; i++ {
		ts := baseNs + int64(i)*100_000_000
		if err := rec.Record(&l9endpoints.FrameBundle{
			FrameID: uint64(i), TimestampNanos: ts, SensorID: "hesai-pandar40p",
			FrameType: l9endpoints.FrameTypeForeground,
			Tracks: &l9endpoints.TrackSet{Tracks: []l9endpoints.Track{{
				TrackID: "t0", State: l9endpoints.TrackStateConfirmed, X: float32(i), Y: 2, Z: 0.8,
			}}},
		}); err != nil {
			t.Fatalf("record rotation: %v", err)
		}
		if snapshotsAfter[i] {
			if err := rec.Record(&l9endpoints.FrameBundle{
				FrameID: uint64(10_000 + i), TimestampNanos: ts,
				SensorID: "hesai-pandar40p", FrameType: l9endpoints.FrameTypeBackground,
			}); err != nil {
				t.Fatalf("record background: %v", err)
			}
		}
	}
	if err := rec.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
	return dir
}

// The published scenes are cut with --start-frame to drop the opening
// transient. Counted in records, the cut moved with the snapshots before it:
// columbus-broadway, recorded identically at analysis, 1x and 0.5x, exported
// from three rotations 100 ms apart, and at stride 2 an odd offset leaves two
// exports with no instant in common. Counted in rotations, both cut alike.
func TestExportStartFrameCountsRotationsNotRecords(t *testing.T) {
	fast := writeRotationsWithSnapshots(t, 20, map[int]bool{0: true})
	slow := writeRotationsWithSnapshots(t, 20, map[int]bool{0: true, 1: true, 2: true, 4: true, 8: true})

	export := func(vrlog string) ([]Frame, *Result) {
		out := filepath.Join(t.TempDir(), "out")
		res, err := Export(Options{VRLOGPath: vrlog, OutDir: out, Stride: 2, StartFrame: 5})
		if err != nil {
			t.Fatalf("Export(%s): %v", vrlog, err)
		}
		return readFrames(t, out), res
	}
	fastFrames, fastRes := export(fast)
	slowFrames, slowRes := export(slow)

	if fastRes.Header.StartNs != slowRes.Header.StartNs {
		t.Errorf("start %s against %s: the cut depends on the snapshots before it",
			fastRes.Header.StartNs, slowRes.Header.StartNs)
	}
	if want := strconv.FormatInt(baseNs+5*100_000_000, 10); fastRes.Header.StartNs != want {
		t.Errorf("start %s, want rotation 5 at %s", fastRes.Header.StartNs, want)
	}
	// Rotations 5 to 19 at stride 2: 5, 7, ... 19.
	if len(fastFrames) != 8 || len(slowFrames) != 8 {
		t.Fatalf("retained %d and %d frames, want 8 each", len(fastFrames), len(slowFrames))
	}
	for i := range fastFrames {
		a, b := fastFrames[i], slowFrames[i]
		if a.TimeUs != b.TimeUs || len(a.Tracks) != 1 || len(b.Tracks) != 1 || a.Tracks[0].X != b.Tracks[0].X {
			t.Errorf("frame %d differs: %+v against %+v", i, a, b)
		}
	}
}

// FrameCount bounds the export in rotations too, so the snapshots inside the
// window do not shorten it.
func TestExportFrameCountCountsRotations(t *testing.T) {
	vrlog := writeRotationsWithSnapshots(t, 20, map[int]bool{3: true, 4: true, 5: true, 6: true})
	out := filepath.Join(t.TempDir(), "out")
	res, err := Export(Options{VRLOGPath: vrlog, OutDir: out, StartFrame: 2, FrameCount: 6})
	if err != nil {
		t.Fatalf("Export: %v", err)
	}
	frames := readFrames(t, out)
	if res.Header.FrameCount != 6 || len(frames) != 6 {
		t.Fatalf("retained %d (%d read), want rotations 2 to 7", res.Header.FrameCount, len(frames))
	}
	if frames[0].Tracks[0].X != 2 || frames[5].Tracks[0].X != 7 {
		t.Errorf("window ran from rotation %v to %v, want 2 to 7", frames[0].Tracks[0].X, frames[5].Tracks[0].X)
	}
}

// A start past the last rotation is refused, measured in rotations: a
// recording with more records than rotations must not accept a start that
// lies among its snapshots.
func TestExportStartFrameBeyondTheRotationsIsRefused(t *testing.T) {
	vrlog := writeRotationsWithSnapshots(t, 4, map[int]bool{0: true, 1: true, 2: true, 3: true})
	_, err := Export(Options{VRLOGPath: vrlog, OutDir: filepath.Join(t.TempDir(), "out"), StartFrame: 5})
	if err == nil {
		t.Fatal("Export accepted a start beyond the recording's 4 rotations (8 records)")
	}
}

// A full-frames recording's background points stay out of a clip scene: it
// publishes what a foreground-only recording of the same replay would.
func TestClipSceneLeavesOutBackgroundPoints(t *testing.T) {
	fb := &l9endpoints.FrameBundle{
		FrameID: 7, TimestampNanos: 1_000, FrameType: l9endpoints.FrameTypeFull,
		PointCloud: &l9endpoints.PointCloudFrame{
			X: []float32{1, 2, 3, 4}, Y: []float32{1, 2, 3, 4}, Z: []float32{0, 0, 0, 0},
			Intensity: []uint8{9, 9, 9, 9}, Classification: []uint8{0, 1, 0, 1}, PointCount: 4,
		},
	}
	out, ok := projectFrame(fb, Options{Kind: KindClip}, newTrackKeyer(), nil)
	if !ok {
		t.Fatal("frame not projected")
	}
	if len(out.Points) != 2 || out.Points[0][0] != 2 || out.Points[1][0] != 4 {
		t.Fatalf("points %v, want the two foreground ones", out.Points)
	}
}

func TestExportBumperMotionUsesNativeObservedPeak(t *testing.T) {
	root := t.TempDir()
	src, out := filepath.Join(root, "test.vrlog"), filepath.Join(root, "export")
	rec, err := recorder.NewRecorder(src, "sensor")
	if err != nil {
		t.Fatal(err)
	}
	bumper := l9endpoints.Track{
		TrackID: "bumper", State: l9endpoints.TrackStateConfirmed,
		ObjectClass: "car", SpeedMps: 16, X: 10, Y: 4,
	}
	fallback := l9endpoints.Track{
		TrackID: "fallback", State: l9endpoints.TrackStateConfirmed,
		ObjectClass: "car", SpeedMps: 10, BumperMotion: &l9endpoints.BumperMotion{},
	}
	legacy := l9endpoints.Track{
		TrackID: "legacy", State: l9endpoints.TrackStateConfirmed,
		ObjectClass: "car", SpeedMps: 1,
	}
	for i, ns := range evenTimestamps(5) {
		row, other := bumper, fallback
		switch i {
		case 0:
			row.BumperMotion = &l9endpoints.BumperMotion{Supported: true, Stopped: true, BodyX: 12, BodyY: 5}
		case 1:
			row.BumperMotion = &l9endpoints.BumperMotion{Supported: true, SpeedMps: 12, RangeRateMps: -7}
			other.SpeedMps = 11
		case 2:
			// This rotation's time regresses below the skipped native frame
			// above. Its speed must not replace the accepted native peak.
			ns -= 150_000_000
			row.BumperMotion = &l9endpoints.BumperMotion{Supported: true, SpeedMps: 65, RangeRateMps: -1}
		case 3:
			row.BumperMotion = &l9endpoints.BumperMotion{Supported: true, SpeedMps: 70}
			row.Misses, other.Misses = 1, 1
			other.SpeedMps = 60
		case 4:
			row.BumperMotion = &l9endpoints.BumperMotion{}
		}
		if err := rec.Record(&l9endpoints.FrameBundle{
			FrameID: uint64(i), TimestampNanos: ns, SensorID: "sensor",
			FrameType: l9endpoints.FrameTypeForeground,
			Tracks:    &l9endpoints.TrackSet{Tracks: []l9endpoints.Track{row, other, legacy}},
		}); err != nil {
			t.Fatal(err)
		}
	}
	if err := rec.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := Export(Options{VRLOGPath: src, OutDir: out, Stride: 2, KeepTrackIDs: true}); err != nil {
		t.Fatal(err)
	}
	frames := readFrames(t, out)
	if first := frames[0].Tracks[0]; first.X != 10 || first.BoxX == nil || *first.BoxX != 12 ||
		first.SpeedSource != "bumper" || first.Speed != 0 || first.RangeRateMps == nil || *first.RangeRateMps != 0 {
		t.Fatalf("stopped position or speed was not projected separately: %+v", first)
	}
	if row := frames[2].Tracks[0]; row.SpeedSource != "tracker_fallback" || row.RangeRateMps != nil {
		t.Fatalf("fallback advertised unsupported bumper speed: %+v", row)
	}
	if tracks := frames[1].Tracks; len(tracks) != 1 || tracks[0].ID != "legacy" || tracks[0].Speed != 1 {
		t.Fatalf("native-clock rejection should keep only unchanged legacy observations: %+v", tracks)
	}
	data, err := os.ReadFile(filepath.Join(out, "timeline.json"))
	if err != nil {
		t.Fatal(err)
	}
	var timeline TimelineSummary
	if err := json.Unmarshal(data, &timeline); err != nil {
		t.Fatal(err)
	}
	if timeline.MaxSpeed != 16 || timeline.Buckets[0].MaxSpeed != 16 {
		t.Fatalf("unaccepted bumper sample leaked into timeline extrema: %g / %+v", timeline.MaxSpeed, timeline.Buckets)
	}
	if timeline.ReplayVehiclePeaksMPS["bumper"] != 12 || timeline.ReplayVehiclePeakSources["bumper"] != "bumper" ||
		timeline.ReplayVehiclePeaksMPS["fallback"] != 11 || timeline.ReplayVehiclePeakSources["fallback"] != "tracker_fallback" {
		t.Fatalf("stride or coast changed the peaks: %+v / %+v", timeline.ReplayVehiclePeaksMPS, timeline.ReplayVehiclePeakSources)
	}
}

func TestExportBumperFallbackKeepsSampledZero(t *testing.T) {
	caseRows := []struct {
		name       string
		speed      float32
		peak       float32
		misses     int
		wantSource string
		sampled    bool
	}{
		{name: "pass-by fallback", speed: 7.84, peak: 9.25, wantSource: "tracker_fallback"},
		{name: "observed slow-down", speed: 0.003, peak: 9.25, wantSource: "tracker_fallback", sampled: true},
		{name: "observed zero after motion", peak: 9.25, wantSource: "tracker_fallback", sampled: true},
		{name: "uninitialised velocity", wantSource: "tracker_fallback"},
		{name: "coast at same speed", speed: 0.003, peak: 9.25, misses: 1, wantSource: "coasted"},
	}
	for _, tc := range caseRows {
		t.Run(tc.name, func(t *testing.T) {
			frame, ok := projectFrame(&l9endpoints.FrameBundle{
				FrameID: 12491, TimestampNanos: 1788368651526667330, SensorID: "sensor",
				FrameType: l9endpoints.FrameTypeForeground,
				Tracks: &l9endpoints.TrackSet{Tracks: []l9endpoints.Track{{
					TrackID: "car", State: l9endpoints.TrackStateConfirmed, ObjectClass: "car",
					SpeedMps: tc.speed, MaxSpeedMps: tc.peak, Misses: tc.misses,
					BumperMotion: &l9endpoints.BumperMotion{},
				}}},
			}, Options{Kind: KindTracks}, newTrackKeyer(), nil)
			if !ok || len(frame.Tracks) != 1 {
				t.Fatalf("missing projected track: %+v", frame)
			}
			row := frame.Tracks[0]
			if row.SpeedSource != tc.wantSource || row.RangeRateMps != nil || row.MaxSpeed != 0 || row.Speed != round2(tc.speed) {
				t.Fatalf("fallback leaked a bumper value or changed tracker speed: %+v", row)
			}
			payload, err := json.Marshal(row)
			if err != nil {
				t.Fatal(err)
			}
			if sampled := bytes.Contains(payload, []byte(`"speed_sampled":true`)); sampled != tc.sampled {
				t.Fatalf("expected sampled-zero marker %v in %s", tc.sampled, payload)
			}
		})
	}
}
