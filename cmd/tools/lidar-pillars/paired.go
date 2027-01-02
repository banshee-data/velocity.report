package main

import (
	"math"
	"slices"

	"github.com/banshee-data/velocity.report/internal/lidar/perframeeval"
)

// A lower pooled step can simply mean the detector found more parked cars.
// Compare adjacent reviewed instants only when both trackers retained their
// own identity across the same transition. A missing step is not a zero.
type breakdown struct {
	Reviewed  int            `json:"reviewed"`
	Native    int            `json:"native"`
	Pillars   int            `json:"pillars"`
	Both      int            `json:"both"`
	Predicted map[string]int `json:"pillars_class"`
	Steps     int            `json:"paired_steps"`
	A         *stepStats     `json:"native_step_mps"`
	D         *stepStats     `json:"pillars_step_mps"`
	a, d      []float64
}

type stepStats struct {
	RMS float64 `json:"rms"`
	P95 float64 `json:"p95_absolute"`
}

func steps(v []float64) *stepStats {
	if len(v) == 0 {
		return nil
	}
	var ss float64
	for _, x := range v {
		ss += x * x
	}
	slices.Sort(v)
	return &stepStats{math.Sqrt(ss / float64(len(v))), v[len(v)*95/100]}
}

func paired(ref *perframeeval.Reference, a, d matched) map[string]*breakdown {
	ep := ref.Episodes[0]
	prev := map[int64]int64{}
	for i := 1; i < len(ep.Frames); i++ {
		prev[ep.Frames[i]] = ep.Frames[i-1]
	}
	result := map[string]*breakdown{}
	for _, s := range ep.Series {
		for _, p := range s.Points {
			if p.Ignore {
				continue
			}
			ns := p.TimestampNanos
			x, okA := a[ns][s.ID]
			y, okD := d[ns][s.ID]
			u, prevA := a[prev[ns]][s.ID]
			v, prevD := d[prev[ns]][s.ID]
			for _, label := range []string{"all", ref.ObjectClasses[s.ID]} {
				b := result[label]
				if b == nil {
					b = &breakdown{Predicted: map[string]int{}}
					result[label] = b
				}
				b.Reviewed++
				if okA {
					b.Native++
				}
				if okD {
					b.Pillars++
					b.Predicted[y.Class]++
				}
				if !okA || !okD {
					continue
				}
				b.Both++
				if prevA && prevD && u.Sequence == x.Sequence && v.Sequence == y.Sequence {
					b.a = append(b.a, math.Abs(float64(x.speed())-float64(u.speed())))
					b.d = append(b.d, math.Abs(float64(y.speed())-float64(v.speed())))
				}
			}
		}
	}
	for _, b := range result {
		b.Steps = len(b.a)
		b.A = steps(b.a)
		b.D = steps(b.d)
	}
	return result
}
