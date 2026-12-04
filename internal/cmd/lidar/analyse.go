//go:build pcap

package lidar

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"

	radarassets "github.com/banshee-data/velocity.report"
	"github.com/banshee-data/velocity.report/internal/config"
	"github.com/banshee-data/velocity.report/internal/lidar/lidarbench"
	"github.com/banshee-data/velocity.report/internal/lidar/pcapanalyse"
)

type analysisReport struct {
	pcapanalyse.Report
	Pipeline *lidarbench.BenchmarkResult `json:"pipeline,omitempty"`
}

// AnalyseMain runs the capture-health scan used by both CLI entry points.
func AnalyseMain(args []string) int {
	return analyse(args, os.Stdout, os.Stderr)
}

func analyse(args []string, out, stderr io.Writer) int {
	flags := flag.NewFlagSet("pcap-analyse", flag.ContinueOnError)
	flags.SetOutput(stderr)
	var captures multiFlag
	flags.Var(&captures, "pcap", "Input PCAP or PCAPNG (repeat for independent captures)")
	reference := flags.String("reference", "", "Reference PCAP or PCAPNG to report first")
	port := flags.Int("port", 0, "UDP destination port (0 detects a port per file)")
	jsonOutput := flags.Bool("json", false, "Write the reports as a JSON array")
	flags.Bool("stats", false, "Show capture health (default, retained for the Make target)")
	buckets := flags.Bool("stats-10s", false, "Show azimuth wraps in 10-second capture-clock intervals")
	pipeline := flags.Bool("pipeline", false, "Run the LiDAR benchmark pipeline on a single UDP flow per file")
	tuningFile := flags.String("config", config.DefaultConfigPath, "Tuning config for --pipeline")
	if err := flags.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if (len(captures) == 0 && *reference == "") || *port < 0 || *port > 65535 || flags.NArg() > 0 {
		fmt.Fprintln(stderr, "usage: pcap-analyse --pcap FILE [--pcap FILE] [--reference FILE] [--port 2369] [--json]")
		return 2
	}
	if *reference != "" {
		captures = append(multiFlag{*reference}, captures...)
	}
	var tuning *config.TuningConfig
	if *pipeline {
		var err error
		tuning, err = config.LoadTuningConfigOrEmbedded(*tuningFile, radarassets.TuningDefaults)
		if err != nil {
			fmt.Fprintf(stderr, "pcap-analyse: load tuning: %v\n", err)
			return 1
		}
	}
	reports := make([]analysisReport, 0, len(captures))
	for i, file := range captures {
		report, err := pcapanalyse.Scan(file, *port, *buckets)
		if err != nil {
			fmt.Fprintf(stderr, "pcap-analyse: %s: %v\n", file, err)
			return 1
		}
		report.Reference = i == 0 && *reference != ""
		entry := analysisReport{Report: report}
		if *pipeline {
			if len(report.Streams) != 1 {
				fmt.Fprintf(stderr, "pcap-analyse: pipeline: %s: destination port %d has %d UDP flows; replay requires one flow per file\n", file, report.Port, len(report.Streams))
				return 1
			}
			if report.Streams[0].Valid == 0 {
				fmt.Fprintf(stderr, "pcap-analyse: pipeline: %s: no valid Pandar40P packets on destination port %d\n", file, report.Port)
				return 1
			}
			bench, err := lidarbench.MeasureCapture(lidarbench.Config{
				PCAPFile: file, UDPPort: report.Port, Tuning: tuning, SensorID: tuning.GetSensor(), Quiet: true,
			})
			if err != nil {
				fmt.Fprintf(stderr, "pcap-analyse: pipeline: %s: %v\n", file, err)
				return 1
			}
			entry.Pipeline = &bench
		}
		reports = append(reports, entry)
	}
	if *jsonOutput {
		if err := json.NewEncoder(out).Encode(reports); err != nil {
			fmt.Fprintf(stderr, "pcap-analyse: %v\n", err)
			return 1
		}
		return 0
	}
	for _, r := range reports {
		if *buckets {
			for _, bucket := range r.Buckets {
				fmt.Fprintf(out, "[%s] (%03d:%02d) frame_rate: %.2f Hz (%s → %s)\n",
					filepath.Base(r.File), bucket.OffsetSeconds/60, bucket.OffsetSeconds%60, bucket.Hz, bucket.Source, bucket.Destination)
			}
		} else {
			printCaptureHealth(out, r.Report)
		}
		if p := r.Pipeline; p != nil {
			w := p.Metrics.Work
			fmt.Fprintf(out, "  Pipeline %s (%s): %d frames, %d clusters, %d distinct confirmed tracks, %d ms wall time\n",
				p.Profile, p.TuningFingerprint, w.Frames, w.Clusters, w.DistinctConfirmedTracks, p.Metrics.WallClockMs)
		}
	}
	return 0
}

func printCaptureHealth(out io.Writer, r pcapanalyse.Report) {
	if r.Reference {
		fmt.Fprint(out, "Reference ")
	}
	fmt.Fprintf(out, "%s (UDP destination %d)\n", r.File, r.Port)
	for _, s := range r.Streams {
		fmt.Fprintf(out, "  %s → %s: %d valid, %d invalid, %.3f s\n", s.Source, s.Destination, s.Valid, s.Invalid, s.CaptureSeconds)
		if s.Expected != nil {
			fmt.Fprintf(out, "  Sequence span: %d expected, %d missing (%d gaps, largest %d), %d duplicates, %d reordered\n",
				*s.Expected, *s.Missing, s.SequenceGaps, s.LargestSequenceGap, s.Duplicates, s.Reordered)
		} else {
			fmt.Fprintf(out, "  Sequence span unavailable (%d of %d packets numbered)\n", s.Numbered, s.Valid)
		}
		fmt.Fprintf(out, "  %d complete wraps, mean %.2f RPM, max azimuth step %.2f°, %d forward steps over 1°, %d backwards\n",
			s.CompleteRotations, s.RPM.Mean, s.LargestAzimuthStepDeg, s.AzimuthStepsOverOneDeg, s.AzimuthBackwards)
		fmt.Fprintf(out, "  Capture clock: %.3f ms max packet interval, %d gaps ≥10 ms, %.3f ms max rotation interval\n",
			s.CapturePacketMS.Max, s.CaptureGaps10MS, s.CaptureRotationMS.Max)
		if s.SensorRotationMS.Samples > 0 {
			fmt.Fprintf(out, "  Sensor clock: rotation interval %.3f–%.3f ms, mean %.3f ms\n",
				s.SensorRotationMS.Min, s.SensorRotationMS.Max, s.SensorRotationMS.Mean)
		} else {
			fmt.Fprintln(out, "  Sensor clock: rotation intervals unavailable")
		}
	}
}
