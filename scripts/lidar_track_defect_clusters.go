//go:build ignore

// Reconstruct selected L4 observations from recorded foreground and frozen
// VRLOG parameters. Run via go run and keep the JSON output with local evidence.
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"path/filepath"
	"sort"

	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/l4perception"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints"
	"github.com/banshee-data/velocity.report/internal/lidar/l9endpoints/recorder"
)

type request struct {
	Timestamp int64      `json:"time_ns"`
	Cluster   int64      `json:"cluster_id"`
	Centre    [2]float64 `json:"measurement"`
}

type firing struct {
	Packet uint64     `json:"packet"`
	Number uint32     `json:"firing"`
	XYZ    [3]float64 `json:"xyz"`
}

type witness struct {
	Frame          uint64     `json:"rotation"`
	Timestamp      int64      `json:"time_ns"`
	Cluster        int64      `json:"cluster_id"`
	Centre         [2]float64 `json:"reconstructed_mean"`
	MeanErrorM     float64    `json:"mean_error_m"`
	PublishedCount *int       `json:"published_count,omitempty"`
	Count          int        `json:"count"`
	Matches        bool       `json:"matches_observation"`
	Reclustered    bool       `json:"reclustered,omitempty"`
	Members        []firing   `json:"members,omitempty"`
	Failure        string     `json:"failure,omitempty"`
}

func main() {
	if len(os.Args) < 2 || len(os.Args) > 3 {
		log.Fatal("usage: go run scripts/lidar_track_defect_clusters.go VRLOG [EXPERIMENT_CONFIG] < requests.json")
	}
	var experiment string
	if len(os.Args) == 3 {
		experiment = os.Args[2]
	}
	if err := run(os.Args[1], experiment, os.Stdin, os.Stdout); err != nil {
		log.Fatal(err)
	}
}

func run(directory, experiment string, input io.Reader, output io.Writer) error {
	var requests []request
	if err := json.NewDecoder(input).Decode(&requests); err != nil {
		return err
	}
	if len(requests) == 0 {
		return fmt.Errorf("no requested observations")
	}
	byTime := make(map[int64][]request)
	for _, q := range requests {
		byTime[q.Timestamp] = append(byTime[q.Timestamp], q)
	}
	times := make([]int64, 0, len(byTime))
	for t := range byTime {
		times = append(times, t)
	}
	sort.Slice(times, func(i, j int) bool { return times[i] < times[j] })

	cfg, err := loadConfig(directory, experiment)
	if err != nil {
		return err
	}
	tuning := cfg.L4.DbscanXyV1
	if tuning == nil || cfg.L4.Engine != "dbscan_xy_v1" || cfg.GetClusterCentre() != "mean" {
		return fmt.Errorf("the witness requires the recorded XY DBSCAN mean-centre configuration")
	}
	if (tuning.SurfaceGround != nil && tuning.SurfaceGround.Enabled) ||
		(tuning.FragmentJoin != nil && tuning.FragmentJoin.Enabled) {
		return fmt.Errorf("surface ground and motion-based fragment joining require replay context")
	}
	params := l4perception.DBSCANParamsFromTuning(tuning)
	band := l4perception.NewHeightBandFilter(tuning.HeightBandFloor, tuning.HeightBandCeiling)
	replay, err := recorder.NewReplayer(directory)
	if err != nil {
		return err
	}
	defer replay.Close()
	if err := replay.SeekToTimestamp(times[0]); err != nil {
		return err
	}
	encoder := json.NewEncoder(output)
	for len(byTime) > 0 {
		frame, err := replay.ReadFrame()
		if err != nil {
			if err == io.EOF {
				return fmt.Errorf("%d requested timestamps not found", len(byTime))
			}
			return err
		}
		selected := byTime[frame.TimestampNanos]
		if len(selected) == 0 || frame.FrameType == l9endpoints.FrameTypeBackground {
			continue
		}
		cloud := frame.PointCloud
		if cloud == nil || !cloud.HasReturnIdentity() ||
			len(cloud.Classification) != len(cloud.X) || len(cloud.Y) != len(cloud.X) || len(cloud.Z) != len(cloud.X) {
			return fmt.Errorf("missing complete foreground or firing identity at rotation %d", frame.FrameID)
		}
		points := make([]l4perception.WorldPoint, 0, len(cloud.X))
		for index, x := range cloud.X {
			if cloud.Classification[index] != 1 {
				continue
			}
			point := l4perception.WorldPoint{X: float64(x), Y: float64(cloud.Y[index]), Z: float64(cloud.Z[index])}
			point.SetSourceOrdinal(index)
			points = append(points, point)
		}
		if tuning.RemoveGround {
			points = band.FilterVertical(points)
		}
		clusters, trace := l4perception.DBSCANWithTrace(points, params)
		if experiment != "" {
			// Cluster IDs and centroids can change under a new configuration.
			// Export every accepted component for a packet-identity comparison.
			selected = nil
			for _, cluster := range clusters {
				selected = append(selected, request{Cluster: cluster.ClusterID})
			}
		}
		for _, q := range selected {
			result := witness{
				Frame: frame.FrameID, Timestamp: frame.TimestampNanos, Cluster: q.Cluster, Reclustered: experiment != "",
			}
			for _, cluster := range clusters {
				if cluster.ClusterID == q.Cluster {
					result.Count = cluster.PointsCount
					result.Centre = [2]float64{float64(cluster.CentroidX), float64(cluster.CentroidY)}
					break
				}
			}
			if !result.Reclustered && frame.Clusters != nil {
				for _, cluster := range frame.Clusters.Clusters {
					if cluster.ClusterID == q.Cluster {
						count := cluster.PointsCount
						result.PublishedCount = &count
						break
					}
				}
			}
			if result.Count == 0 {
				result.Failure = "the reconstructed cluster is absent"
			} else {
				if !result.Reclustered {
					result.MeanErrorM = math.Hypot(result.Centre[0]-q.Centre[0], result.Centre[1]-q.Centre[1])
					result.Matches = result.MeanErrorM <= 0.001 && (result.PublishedCount == nil || *result.PublishedCount == result.Count)
				}
				if !result.Reclustered && !result.Matches {
					result.Failure = "the cluster count or mean did not reproduce"
				} else {
					for index, point := range trace.Processed {
						if int64(trace.Labels[index]) != q.Cluster {
							continue
						}
						ordinal, ok := point.SourceOrdinal()
						if !ok {
							return fmt.Errorf("lost firing lineage at rotation %d", frame.FrameID)
						}
						ref := cloud.ReturnRefs[ordinal]
						stride := uint32(cloud.ReturnBlocks * cloud.ReturnChannels)
						if uint64(ref/stride) >= uint64(len(cloud.PacketKeys)) {
							return fmt.Errorf("invalid firing lineage at rotation %d", frame.FrameID)
						}
						result.Members = append(result.Members, firing{
							Packet: cloud.PacketKeys[ref/stride], Number: ref % stride,
							XYZ: [3]float64{point.X, point.Y, point.Z},
						})
					}
					if len(result.Members) != result.Count {
						return fmt.Errorf("cluster size and firing count disagree at rotation %d", frame.FrameID)
					}
				}
			}
			if err := encoder.Encode(result); err != nil {
				return err
			}
		}
		delete(byTime, frame.TimestampNanos)
	}
	return nil
}

func loadConfig(directory, experiment string) (*config.TuningConfig, error) {
	if experiment != "" {
		return config.LoadTuningConfig(experiment)
	}
	data, err := os.ReadFile(filepath.Join(directory, "execution_config.json"))
	if err != nil {
		return nil, err
	}
	var envelope struct {
		Params json.RawMessage `json:"params"`
	}
	if err := json.Unmarshal(data, &envelope); err != nil {
		return nil, err
	}
	return config.ParseTuningConfig(envelope.Params)
}
