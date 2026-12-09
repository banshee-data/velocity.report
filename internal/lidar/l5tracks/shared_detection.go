package l5tracks

import (
	"math"

	"github.com/banshee-data/velocity.report/internal/config"
)

// SharedDetectionEvent records a baseline association the shadow guard would
// withhold. The peer may have another assignment in the same frame.
type SharedDetectionEvent struct {
	ClusterID           int64   `json:"cluster_id"`
	AssignedTrackID     string  `json:"assigned_track_id"`
	PeerTrackID         string  `json:"peer_track_id"`
	PeerClusterID       *int64  `json:"peer_cluster_id,omitempty"`
	ReturnCount         int     `json:"return_count"`
	AssignedOnlyReturns int     `json:"assigned_only_returns"`
	PeerOnlyReturns     int     `json:"peer_only_returns"`
	LengthMetres        float64 `json:"length_metres"`
	WidthMetres         float64 `json:"width_metres"`
	PriorLengthMetres   float64 `json:"prior_length_metres"`
	PriorWidthMetres    float64 `json:"prior_width_metres"`
}

// Keep an independent pose and velocity in the diagnostic. Using the baseline
// owner's next box after a flag would teach the shadow guard the joined shape.
type sharedDetectionPrior struct {
	box    drawnRect
	vx, vy float64
	nanos  int64
}

func (p sharedDetectionPrior) fresh(now int64, limit float64) bool {
	return now >= p.nanos && float64(now-p.nanos)/1e9 <= limit
}

type sharedFootprint struct {
	drawnRect
	sin, cos float64
}

func (p sharedDetectionPrior) at(now int64) sharedFootprint {
	box := p.box
	seconds := float64(now-p.nanos) / 1e9
	box.x += p.vx * seconds
	box.y += p.vy * seconds
	sin, cos := math.Sincos(box.psi)
	return sharedFootprint{box, sin, cos}
}

func (f sharedFootprint) project(x, y float64) (along, across float64) {
	dx, dy := x-f.x, y-f.y
	return dx*f.cos + dy*f.sin, -dx*f.sin + dy*f.cos
}

func (f sharedFootprint) contains(x, y, margin float64) bool {
	along, across := f.project(x, y)
	return math.Abs(along) <= f.length/2+margin && math.Abs(across) <= f.wd/2+margin
}

type sharedDetectionSpan struct {
	minAlong, maxAlong, minAcross, maxAcross float64
}

func sharedSpan(cluster *WorldCluster, owner sharedFootprint) sharedDetectionSpan {
	span := sharedDetectionSpan{math.Inf(1), math.Inf(-1), math.Inf(1), math.Inf(-1)}
	for _, p := range cluster.Members {
		a, n := owner.project(p.X, p.Y)
		span.minAlong, span.maxAlong = math.Min(span.minAlong, a), math.Max(span.maxAlong, a)
		span.minAcross, span.maxAcross = math.Min(span.minAcross, n), math.Max(span.maxAcross, n)
	}
	return span
}

func (s sharedDetectionSpan) reaches(owner, peer sharedFootprint, margin float64) bool {
	a, n := owner.project(peer.x, peer.y)
	radius := math.Hypot(peer.length/2+margin, peer.wd/2+margin)
	return a+radius >= s.minAlong && a-radius <= s.maxAlong &&
		n+radius >= s.minAcross && n-radius <= s.maxAcross
}

// Record flags from the baseline assignment and independent pre-update shapes.
// The common centroid can fall outside the peer's own association gate.
func (t *Tracker) observeSharedDetections(clusters []WorldCluster, assignments []string, now int64) []SharedDetectionEvent {
	cfg, recorder := t.Config.SharedDetectionShadow, t.filterSteps
	if recorder == nil || cfg.MaxPriorAgeSeconds == 0 || len(recorder.sharedPriors) < 2 {
		return nil
	}
	peers := make(map[string]sharedFootprint)
	order := t.sortedActiveTrackIDs()
	for _, id := range order {
		if p, ok := recorder.sharedPriors[id]; ok && p.fresh(now, cfg.MaxPriorAgeSeconds) && t.Tracks[id].TrackState == TrackConfirmed {
			peers[id] = p.at(now)
		}
	}
	assigned := make(map[string]int64)
	for i, id := range assignments {
		if id != "" {
			assigned[id] = clusters[i].ClusterID
		}
	}
	var flags []SharedDetectionEvent
	for i, id := range assignments {
		owner, ok := peers[id]
		if !ok {
			continue
		}
		flags = append(flags, sharedDetectionFlags(&clusters[i], owner, order, peers, assigned, cfg)...)
	}
	return flags
}

func sharedDetectionFlags(cluster *WorldCluster, owner sharedFootprint, order []string, peers map[string]sharedFootprint, assigned map[string]int64, cfg config.L5SharedDetectionShadow) []SharedDetectionEvent {
	count := len(cluster.Members)
	minimum := max(cfg.MinExclusiveReturns, int(math.Ceil(float64(count)*cfg.MinExclusiveFraction)))
	if count/2 < minimum {
		return nil
	}
	span := sharedSpan(cluster, owner)
	length, width := span.maxAlong-span.minAlong, span.maxAcross-span.minAcross
	if length < owner.length+cfg.MinSpanGrowthMetres && width < owner.wd+cfg.MinSpanGrowthMetres {
		return nil
	}
	var flags []SharedDetectionEvent
	for _, id := range order {
		peer, ok := peers[id]
		if !ok || id == owner.id || !span.reaches(owner, peer, cfg.FootprintMarginMetres) {
			continue
		}
		var ownerOnly, peerOnly int
		for _, point := range cluster.Members {
			inOwner := owner.contains(point.X, point.Y, cfg.FootprintMarginMetres)
			inPeer := peer.contains(point.X, point.Y, cfg.FootprintMarginMetres)
			switch {
			case inOwner && !inPeer:
				ownerOnly++
			case inPeer && !inOwner:
				peerOnly++
			}
		}
		if ownerOnly < minimum || peerOnly < minimum {
			continue
		}
		flag := SharedDetectionEvent{
			ClusterID: cluster.ClusterID, AssignedTrackID: owner.id, PeerTrackID: id,
			ReturnCount: count, AssignedOnlyReturns: ownerOnly, PeerOnlyReturns: peerOnly,
			LengthMetres: length, WidthMetres: width, PriorLengthMetres: owner.length, PriorWidthMetres: owner.wd,
		}
		if alternative, ok := assigned[id]; ok {
			flag.PeerClusterID = &alternative
		}
		flags = append(flags, flag)
	}
	return flags
}

func (t *Tracker) refreshSharedDetectionPriors(matched map[string]bool, flags []SharedDetectionEvent, now int64) {
	limit, recorder := t.Config.SharedDetectionShadow.MaxPriorAgeSeconds, t.filterSteps
	if recorder == nil || limit == 0 {
		return
	}
	if recorder.sharedPriors == nil {
		recorder.sharedPriors = make(map[string]sharedDetectionPrior)
	}
	for id, p := range recorder.sharedPriors {
		if track := t.Tracks[id]; track == nil || track.TrackState != TrackConfirmed || !p.fresh(now, limit) {
			delete(recorder.sharedPriors, id)
		}
	}
	flagged := make(map[string]bool)
	for _, flag := range flags {
		flagged[flag.AssignedTrackID] = true
	}
	for id := range matched {
		track := t.Tracks[id]
		if flagged[id] || track.TrackState != TrackConfirmed || !track.LastResidual.Valid || track.LastResidual.Disposition != "" {
			continue
		}
		box, ok := drawnBoxOf(track)
		vx, vy := float64(track.VX), float64(track.VY)
		if ok && finite64([]float64{box.x, box.y, box.psi, box.length, box.wd, vx, vy}) {
			recorder.sharedPriors[id] = sharedDetectionPrior{box, vx, vy, now}
		}
	}
}
