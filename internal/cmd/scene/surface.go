package scene

import (
	"encoding/json"
	"fmt"
	"io"
	"math"
	"os"
)

type memberKey struct{ Time, Cluster int64 }
type memberSet struct {
	rotation uint64
	points   [][3]float64
}
type surfaceIndex map[memberKey]memberSet

// The VV file already binds the cluster to an observed state. Require
// exactly one matching member list, with complete, distinct firing IDs.
func readSurfaceIndex(path string) (surfaceIndex, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	decoder := json.NewDecoder(f)
	index := surfaceIndex{}
	for {
		var row struct {
			Time     int64 `json:"time_ns"`
			Cluster  int64 `json:"cluster_id"`
			Rotation uint64
			Count    int
			Matched  bool `json:"matches_observation"`
			Members  []struct {
				Packet *uint64
				Firing *uint32
				XYZ    []*float64
			}
		}
		if err := decoder.Decode(&row); err == io.EOF {
			break
		} else if err != nil {
			return nil, err
		}
		key := memberKey{row.Time, row.Cluster}
		if _, ok := index[key]; ok {
			return nil, fmt.Errorf("duplicate cluster %v", key)
		}
		index[key] = memberSet{rotation: row.Rotation}
		if !row.Matched {
			continue
		}
		if row.Count <= 0 || len(row.Members) != row.Count {
			return nil, fmt.Errorf("incomplete cluster %v", key)
		}
		seen := map[[2]uint64]bool{}
		points := make([][3]float64, row.Count)
		for i, m := range row.Members {
			if m.Packet == nil || m.Firing == nil || len(m.XYZ) != 3 || m.XYZ[0] == nil || m.XYZ[1] == nil || m.XYZ[2] == nil {
				return nil, fmt.Errorf("missing return data %v", key)
			}
			id := [2]uint64{*m.Packet, uint64(*m.Firing)}
			if seen[id] {
				return nil, fmt.Errorf("duplicate firing %v", key)
			}
			seen[id] = true
			for j, value := range m.XYZ {
				if math.Abs(*value) > 1e5 {
					return nil, fmt.Errorf("out of range return %v", key)
				}
				points[i][j] = *value
			}
		}
		index[key] = memberSet{row.Rotation, points}
	}
	return index, nil
}
