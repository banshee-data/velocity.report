package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l8analytics"
	"github.com/banshee-data/velocity.report/internal/lidar/lanefieldrun"
	sqlite "github.com/banshee-data/velocity.report/internal/lidar/storage/sqlite"
)

// resolveRunVRLOG holds a run's stored recording path to the VRLOG directory,
// as replay and the scene export do, and requires the recording's header.
func (ws *Server) resolveRunVRLOG(stored string) (string, error) {
	path, err := ws.checkVRLogPath(stored)
	if err != nil {
		diagf("lane field: recording %s refused: %v", stored, err)
		return "", err
	}
	if _, err := os.Stat(filepath.Join(path, "header.json")); err != nil {
		diagf("lane field: recording %s has no header.json: %v", path, err)
		return "", fmt.Errorf("the recording %s has no header.json", path)
	}
	return path, nil
}

// handleRunLaneField serves GET /api/lidar/runs/{run_id}/lane-field?part=…:
// one part of the run's lane field (docs/plans/lidar-lane-proposals-from-tracks-plan.md
// §1), from its stored observations or else its recording, in the JSON `gerardus upload-lane-field` reads, byte for byte what
// `velocity lidar lane-field` writes. k is always five and cannot be asked
// for: no path serves a thinner field than Gerardus receives (ADR-0011).
func (ws *Server) handleRunLaneField(w http.ResponseWriter, r *http.Request, runID string) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		ws.writeJSONError(w, http.StatusMethodNotAllowed, "this endpoint only accepts GET and HEAD requests")
		return
	}
	q := r.URL.Query()
	if q.Has("k") {
		ws.writeJSONError(w, http.StatusBadRequest, fmt.Sprintf("k is fixed at %d and cannot be changed", l8analytics.LaneFieldK))
		return
	}
	part, err := l8analytics.ParseLaneFieldPart(q.Get("part"))
	if err != nil {
		ws.writeJSONError(w, http.StatusBadRequest, err.Error())
		return
	}
	build := func(ctx context.Context) laneFieldResponse {
		return ws.buildLaneFieldResponse(ctx, runID, part)
	}
	if r.Method == http.MethodGet && q.Get("progress") == "1" {
		if flusher, ok := w.(http.Flusher); ok {
			ws.writeLaneFieldWithProgress(w, flusher, r.Context(), 10*time.Second, build)
			return
		}
	}
	ws.writeLaneFieldResponse(w, r.Method, build(r.Context()))
}

type laneFieldResponse struct {
	status  int
	body    []byte
	message string
}

func (ws *Server) buildLaneFieldResponse(ctx context.Context, runID string, part l8analytics.LaneFieldPart) laneFieldResponse {
	field, _, err := lanefieldrun.BuildContext(ctx, sqlite.NewRunStore(ws.db), runID, part, ws.resolveRunVRLOG)
	if errors.Is(err, sqlite.ErrNotFound) {
		return laneFieldResponse{status: http.StatusNotFound, message: "run not found"}
	}
	var pathErr *vrlogPathError
	if errors.As(err, &pathErr) {
		return laneFieldResponse{status: pathErr.Status, message: err.Error()}
	}
	if errors.Is(err, lanefieldrun.ErrNoRecording) {
		return laneFieldResponse{status: http.StatusNotFound, message: err.Error()}
	}
	if err != nil {
		return laneFieldResponse{status: http.StatusInternalServerError, message: fmt.Sprintf("could not build the lane field: %v", err)}
	}
	body, err := field.JSON()
	if err != nil {
		return laneFieldResponse{status: http.StatusInternalServerError, message: fmt.Sprintf("could not encode the lane field: %v", err)}
	}
	return laneFieldResponse{status: http.StatusOK, body: body}
}

func (ws *Server) writeLaneFieldResponse(w http.ResponseWriter, method string, response laneFieldResponse) {
	if response.status != http.StatusOK {
		ws.writeJSONError(w, response.status, response.message)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if method == http.MethodHead {
		w.Header().Set("Content-Length", strconv.Itoa(len(response.body)))
		return
	}
	_, _ = w.Write(response.body)
}

// The opt-in GET flushes JSON whitespace while reading the recording. A
// completed field still decodes as the usual JSON. After the first flush the
// HTTP status is committed, so a later error carries its status in the body.
func (ws *Server) writeLaneFieldWithProgress(w http.ResponseWriter, flusher http.Flusher, ctx context.Context, interval time.Duration, build func(context.Context) laneFieldResponse) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	result := make(chan laneFieldResponse, 1)
	go func() { result <- build(ctx) }()
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	flushed := false
	for {
		select {
		case <-ctx.Done():
			return
		case response := <-result:
			if flushed && response.status != http.StatusOK {
				_ = json.NewEncoder(w).Encode(struct {
					Status int    `json:"status"`
					Error  string `json:"error"`
				}{Status: response.status, Error: response.message})
				return
			}
			ws.writeLaneFieldResponse(w, http.MethodGet, response)
			return
		case <-ticker.C:
			if !flushed {
				w.Header().Set("Content-Type", "application/json")
				w.Header().Set("Cache-Control", "no-store")
			}
			if _, err := w.Write([]byte("\n")); err != nil {
				return
			}
			flusher.Flush()
			flushed = true
		}
	}
}
