package server

import (
	"context"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/capexport"
	sqlite "github.com/banshee-data/velocity.report/internal/lidar/storage/sqlite"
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
		info, err := os.Stat(real)
		if err != nil || !info.Mode().IsRegular() || info.Size() != row.SizeBytes || info.ModTime().UnixNano() != row.ModifiedAtNs {
			return nil, errors.New("capture changed since indexing, scan the volume again")
		}
		files = append(files, capexport.ReviewFile{Path: real, Port: sessionUDPPort([]sqlite.CaptureFile{row}, ws.udpPort), First: *row.FirstPacketNs, Last: *row.LastPacketNs, Size: row.SizeBytes, Modified: row.ModifiedAtNs})
	}
	return files, nil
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
	index, err := ws.motionReview.get(r.Context(), files, !cloud)
	if err != nil {
		ws.writeJSONError(w, 422, "Could not read motion activity. Check the indexed sensor port, capture files and 24-hour session limit.")
		return
	}
	if !cloud {
		writeCaptureJSON(w, index)
		return
	}
	a, e1 := strconv.ParseInt(q.Get("from_ms"), 10, 32)
	b, e2 := strconv.ParseInt(q.Get("to_ms"), 10, 32)
	start := files[0].First
	duration := (files[len(files)-1].Last - start) / int64(time.Millisecond)
	if e1 != nil || e2 != nil || a < 0 || b <= a || b-a > 1000 || b > duration+1 {
		ws.writeJSONError(w, 400, "expected a session window of 1–1000 ms")
		return
	}
	points, err := capexport.Preview(r.Context(), files, index, start+a*int64(time.Millisecond), start+b*int64(time.Millisecond))
	if err != nil {
		ws.writeJSONError(w, 422, "could not read the selected sweep")
		return
	}
	writeCaptureJSON(w, points)
}
