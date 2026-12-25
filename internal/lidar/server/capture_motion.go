package server

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/capexport"
	sqlite "github.com/banshee-data/velocity.report/internal/lidar/storage/sqlite"
	"golang.org/x/sys/unix"
)

// Cache only the last session's activity and seek offsets. The cloud request
// can start immediately, even when the longer timeline read is still running.
type motionReviewCache struct {
	mu      sync.Mutex
	latest  *capexport.Review
	running chan struct{}
}

func (c *motionReviewCache) get(ctx context.Context, files []capexport.ReviewFile, build bool) (*capexport.Review, error) {
	for {
		c.mu.Lock()
		if c.latest.Matches(files) {
			v := c.latest
			c.mu.Unlock()
			return v, nil
		}
		if !build {
			c.mu.Unlock()
			return nil, nil
		}
		if busy := c.running; busy != nil {
			c.mu.Unlock()
			select {
			case <-busy:
				continue
			case <-ctx.Done():
				return nil, ctx.Err()
			}
		}
		c.running = make(chan struct{})
		c.mu.Unlock()
		v, err := capexport.MotionReview(ctx, files)
		c.mu.Lock()
		if err == nil {
			c.latest = v
		}
		close(c.running)
		c.running = nil
		c.mu.Unlock()
		return v, err
	}
}

func (ws *Server) reviewSources(store *sqlite.CaptureStore, rows []sqlite.CaptureFile) ([]capexport.ReviewFile, error) {
	root, err := store.GetRoot(rows[0].RootID)
	if err != nil || !root.Enabled || !slices.Contains(ws.captureRoots, root.Path) {
		return nil, errors.New("capture volume is not configured")
	}
	files := make([]capexport.ReviewFile, 0, len(rows))
	for _, row := range rows {
		if row.RootID != root.RootID || !row.Present || row.FirstPacketNs == nil || row.LastPacketNs == nil || *row.FirstPacketNs > *row.LastPacketNs {
			return nil, errors.New("session needs a fresh capture scan")
		}
		path, err := safeCaptureJoin(root.Path, row.RelPath)
		if err != nil {
			return nil, err
		}
		// The capture index skips symbolic links. Reject replacements after the scan.
		real, err := filepath.EvalSymlinks(path)
		base, baseErr := filepath.EvalSymlinks(root.Path)
		if err != nil || baseErr != nil || real != filepath.Join(base, row.RelPath) {
			return nil, errors.New("capture path changed or missing")
		}
		var stat unix.Stat_t
		if err := unix.Stat(real, &stat); err != nil {
			return nil, err
		}
		if stat.Mode&unix.S_IFMT != unix.S_IFREG || stat.Size != row.SizeBytes || stat.Mtim.Nano() != row.ModifiedAtNs {
			return nil, errors.New("capture changed since indexing, scan the volume again")
		}
		files = append(files, capexport.ReviewFile{Path: real, Port: sessionUDPPort([]sqlite.CaptureFile{row}, ws.udpPort), First: *row.FirstPacketNs, Last: *row.LastPacketNs, Size: row.SizeBytes, Modified: row.ModifiedAtNs, Inode: stat.Ino, Changed: stat.Ctim.Nano()})
	}
	return files, nil
}

// Only the old grid-85 export predates explicit time axes. It can never
// describe sensor elapsed time, even when every recording byte matches.
const receiptRecipe = "4af7e708a1ce38d82fee4fc90fb46be7d24070f894b39f9c6368f7044ed2b3a0"
const sensorRecipe = "5038ec0e2dac3fc95c1cb821b5e2cd78e783122d2d349cb1eb2dda4cadbd8ff6"

type motionExport struct {
	capexport.MotionSource
	Format string                  `json:"format"`
	Recipe string                  `json:"config_sha256"`
	Timing *capexport.SensorTiming `json:"pandar_timing"`
}

func (v motionExport) matches(s capexport.MotionSource, timing *capexport.SensorTiming) bool {
	if v.Start != s.Start || v.End != s.End || v.Size != s.Size || !maps.Equal(v.Captures, s.Captures) {
		return false
	}
	if s.Clock == "pcap" {
		if v.Timing != nil || v.Recipe != receiptRecipe {
			return false
		}
		if v.Format == "motion-odometry-v1" {
			return v.Clock == "" && v.Elapsed == 0 && v.Parts == nil && slices.IsSorted(s.Parts)
		}
	} else if v.Recipe != sensorRecipe || v.Timing == nil || timing == nil || v.Timing.Packets != timing.Packets || v.Timing.MinUS != timing.MinUS || v.Timing.MaxUS != timing.MaxUS {
		return false
	}
	return v.Format == "motion-odometry-v2" && v.Clock == s.Clock && v.Elapsed == s.Elapsed && slices.Equal(v.Parts, s.Parts)
}

// No client-supplied paths. A sensor review and an older receipt review
// can coexist without either taking the other's place.
func (ws *Server) serveOdometry(w http.ResponseWriter, path string, source capexport.MotionSource, timing *capexport.SensorTiming) {
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() || info.Size() > 16<<20 {
		ws.writeJSONError(w, 409, "The configured motion review file is unavailable or larger than 16 MiB.")
		return
	}
	data, err := os.ReadFile(path)
	var src motionExport
	if err != nil || json.Unmarshal(data, &src) != nil || src.Format == "" {
		ws.writeJSONError(w, 409, "Invalid motion review file.")
		return
	}
	if src.Start != source.Start || src.End != source.End {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if !src.matches(source, timing) {
		ws.writeJSONError(w, 409, "Motion review hashes, recording order or time axis differ.")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(data)
}

// GET /api/lidar/capture/motion?session_id=… returns activity per second.
// Supplying from_ms and to_ms instead returns a preview of at most one second.
// Both offsets are relative to the session's first packet, across file seams.
func (ws *Server) handleCaptureMotion(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	id := q.Get("session_id")
	if id == "" {
		ws.writeJSONError(w, 400, "session_id is required")
		return
	}
	store, err := ws.captureStore()
	if err != nil {
		ws.writeJSONError(w, 503, err.Error())
		return
	}
	rows, err := store.SessionFiles(id)
	if err != nil {
		ws.writeJSONError(w, 500, err.Error())
		return
	}
	if len(rows) == 0 {
		ws.writeJSONError(w, 404, "unknown capture session")
		return
	}
	files, err := ws.reviewSources(store, rows)
	if err != nil {
		ws.writeJSONError(w, 409, err.Error())
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	cloud := q.Has("from_ms") || q.Has("to_ms")
	clock := q.Get("clock")
	if len(q["source_id"]) > 1 {
		ws.writeJSONError(w, 400, "Only one capture identity is allowed.")
		return
	}
	if len(q["clock"]) > 1 || (q.Has("clock") && clock != "pcap" && clock != "pandar") {
		ws.writeJSONError(w, 400, "Choose clock=pcap or clock=pandar.")
		return
	}
	pandar := clock == "pandar"
	path := os.Getenv("VELOCITY_MOTION_REVIEW")
	if pandar {
		path = os.Getenv("VELOCITY_PANDAR_MOTION_REVIEW")
	}
	if q.Has("odometry") {
		if cloud || q.Get("odometry") != "1" {
			ws.writeJSONError(w, 400, "Use odometry=1 without a preview window.")
			return
		}
		if path == "" {
			w.WriteHeader(http.StatusNoContent)
			return
		}
	}
	index, err := ws.motionReview.get(r.Context(), files, !cloud || pandar || q.Has("source_id"))
	if err != nil {
		ws.writeJSONError(w, 422, "Could not read motion activity. Check the indexed sensor port, capture files and 24-hour session limit.")
		return
	}
	var timeline *capexport.Timeline
	if index != nil {
		timeline = index.Timeline
		if pandar {
			timeline = index.Sensor
			if timeline == nil {
				ws.writeJSONError(w, 409, "No continuous validated Pandar clock for this recording.")
				return
			}
		}
		if q.Has("source_id") && q.Get("source_id") != timeline.ID {
			ws.writeJSONError(w, 409, "Capture or clock changed. Reopen the recording.")
			return
		}
	}
	if q.Has("odometry") {
		ws.serveOdometry(w, path, timeline.Source, index.Timing)
		return
	}
	if !cloud {
		if pandar {
			writeCaptureJSON(w, timeline)
		} else {
			writeCaptureJSON(w, index)
		}
		return
	}
	a, e1 := strconv.ParseInt(q.Get("from_ms"), 10, 32)
	b, e2 := strconv.ParseInt(q.Get("to_ms"), 10, 32)
	start := files[0].First
	duration := (files[len(files)-1].Last - start) / int64(time.Millisecond)
	if pandar {
		duration = timeline.Source.Elapsed / int64(time.Millisecond)
	}
	if e1 != nil || e2 != nil || a < 0 || b <= a || b-a > 1000 || b > duration+1 {
		ws.writeJSONError(w, 400, "expected a session window of 1–1000 ms")
		return
	}
	var points capexport.Cloud
	if pandar {
		points, err = index.SensorPreview(r.Context(), a*int64(time.Millisecond), b*int64(time.Millisecond))
	} else {
		points, err = capexport.Preview(r.Context(), files, index, start+a*int64(time.Millisecond), start+b*int64(time.Millisecond))
	}
	if err != nil {
		ws.writeJSONError(w, 422, "could not read the selected sweep")
		return
	}
	writeCaptureJSON(w, points)
}
