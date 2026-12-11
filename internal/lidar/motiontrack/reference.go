// Package motiontrack replays motion exports in a pose-fixed frame for review.
package motiontrack

import (
	"fmt"
	"math"
)

const ReferenceSchema = "velocity.report/motion-track-reference/v1"

// Reference supplies independently reviewed static returns in the trajectory
// frame. The exact pose file is bound because a local frame has no other ID.
type Reference struct {
	Schema           string          `json:"schema"`
	Frame            string          `json:"frame"`
	TrajectorySHA256 string          `json:"trajectory_sha256"`
	Scans            []ReferenceScan `json:"scans"`
}

type ReferenceScan struct {
	Origin [3]float64   `json:"origin_m"`
	Points [][3]float64 `json:"points_m"`
}

// A cell is known free if a reference ray passed through it and no reference
// return ended in it. Unknown and near-surface cells are not foreground.
const cellMetres = 0.25

type cell [3]int

type background struct {
	free     map[cell]struct{}
	occupied map[cell]struct{}
}

func worldCell(point [3]float64) cell {
	return cell{int(math.Floor(point[0] / cellMetres)), int(math.Floor(point[1] / cellMetres)), int(math.Floor(point[2] / cellMetres))}
}

func newBackground(reference Reference) (background, error) {
	b := background{free: make(map[cell]struct{}), occupied: make(map[cell]struct{})}
	for _, scan := range reference.Scans {
		if !validPoint(scan.Origin) {
			return background{}, fmt.Errorf("invalid reference origin")
		}
		for _, hit := range scan.Points {
			if !validPoint(hit) {
				return background{}, fmt.Errorf("invalid reference return")
			}
			if math.Hypot(math.Hypot(hit[0]-scan.Origin[0], hit[1]-scan.Origin[1]), hit[2]-scan.Origin[2]) > 300 {
				return background{}, fmt.Errorf("reference return exceeds the 300 m ray budget")
			}
			b.insertRay(scan.Origin, hit)
		}
	}
	if len(b.free) == 0 {
		return background{}, fmt.Errorf("reference supplies no free-space evidence")
	}
	return b, nil
}

// Traverse the cells crossed by the ray, without marking its endpoint free.
func (b background) insertRay(origin, hit [3]float64) {
	at, end := worldCell(origin), worldCell(hit)
	b.occupied[end] = struct{}{}
	var step cell
	var next, interval [3]float64
	for i, x := range origin {
		next[i] = math.Inf(1)
		d := hit[i] - x
		switch {
		case d > 0:
			step[i] = 1
			next[i] = (float64(at[i]+1)*cellMetres - x) / d
		case d < 0:
			step[i] = -1
			next[i] = (float64(at[i])*cellMetres - x) / d
		}
		interval[i] = cellMetres / math.Abs(d)
	}
	for at != end {
		b.free[at] = struct{}{}
		// An axis that already reached the endpoint cell needs no more steps.
		// Cross tied axes together so a ray touching a corner does not mark
		// the cells beside it as observed free.
		crossing := math.Inf(1)
		for axis := range next {
			if at[axis] != end[axis] {
				crossing = math.Min(crossing, next[axis])
			}
		}
		for axis := range next {
			if at[axis] != end[axis] && next[axis] <= crossing+1e-12 {
				at[axis] += step[axis]
				next[axis] += interval[axis]
			}
		}
	}
}

func (b background) isForeground(p [3]float64) bool {
	c := worldCell(p)
	if _, free := b.free[c]; !free {
		return false
	}
	// Keep a voxel of tolerance around measured static surfaces.
	for x := -1; x <= 1; x++ {
		for y := -1; y <= 1; y++ {
			for z := -1; z <= 1; z++ {
				if _, occupied := b.occupied[cell{c[0] + x, c[1] + y, c[2] + z}]; occupied {
					return false
				}
			}
		}
	}
	return true
}

func validPoint(p [3]float64) bool {
	for _, v := range p {
		if !finite(v) || math.Abs(v) > 1e7 {
			return false
		}
	}
	return true
}

func finite(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }
