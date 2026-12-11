//go:build pcap
// +build pcap

// Package lidar implements the `velocity lidar` namespace: offline LiDAR
// capture diagnostics that require libpcap. It is compiled into the velocity
// binary via the `pcap` build tag (always set for velocity); a !pcap stub
// keeps the default toolchain building.
package lidar

import (
	"fmt"
	"os"
)

const namespaceUsage = `velocity lidar — LiDAR capture diagnostics

Usage:
  velocity lidar <command> [flags]

Commands:
  pcap-analyse    Audit Pandar40P packet continuity, rotation and capture timing
  pcap-split      Scan a PCAP for capture/motion stats and segment it into
                  non-overlapping motion and static periods
  settling-eval   Evaluate background settling convergence; recommend warmup frames
  pcap-replay     Replay a PCAP through the full perception pipeline and record
                  a VRLOG, with no server, database, or listening port. Use this
                  to measure a change to clustering, tracking, or classification
  motion-track    Replay time-qualified motion exports with Gerardus poses and
                  a reviewed static reference to produce local world-frame tracks
  annotation-export
                  Cut a frozen excerpt of a VRLOG into an annotation pack: an
                  immutable point domain that reviewed masks reference, so a
                  reference identity is not itself a tracker output
  annotation-reference
                  Import or validate an annotation pack's physical references:
                  body dimensions, keyframe poses and following gaps with
                  bounds, evidence status and their own review
  segments        Rank candidate annotation windows from an evidence DB or run
  following       Analyse paired following evidence across explicit recording IDs
  annotation-clip Replay one capture window and cut its annotation pack
  annotation-split
                  Freeze a reviewed, object-disjoint split over annotation
                  packs with digests, or verify a frozen one against its packs
  labels          Capture-bound label sets: create and attach, bind capture
                  files, verify, project, publish, and census packet keys
  observations    Verify, inspect or compare VRLOG 1.x observation containers
                  (written by pcap-replay --observations)
  lane-field      Write a stored run's lane field (counts per 0.25 m cell, no
                  cell under five tracks) as the JSON gerardus upload-lane-field
                  reads
  lanes           The lane snapshot: pull a site's street use from Gerardus
                  into an append-only snapshot placed by its accepted pose

Run 'velocity lidar <command> -h' for command flags.`

// Main routes the `velocity lidar` namespace to its subcommands. args is the
// argument slice after the `lidar` namespace word. It returns the process exit
// code.
func Main(args []string) int {
	if len(args) == 0 {
		fmt.Println(namespaceUsage)
		return 0
	}
	switch args[0] {
	case "pcap-analyse":
		return AnalyseMain(args[1:])
	case "pcap-split":
		return SplitMain(args[1:])
	case "settling-eval":
		return SettlingEvalMain(args[1:])
	case "pcap-replay":
		return ReplayEvalMain(args[1:])
	case "motion-track":
		return MotionTrackMain(args[1:])
	case "annotation-export":
		return AnnotationExportMain(args[1:])
	case "annotation-reference":
		return AnnotationReferenceMain(args[1:])
	case "segments":
		return SegmentsMain(args[1:])
	case "following":
		return FollowingMain(args[1:])
	case "annotation-clip":
		return AnnotationClipMain(args[1:])
	case "annotation-split":
		return AnnotationSplitMain(args[1:])
	case "observations":
		return ObservationsMain(args[1:])
	case "labels":
		return LabelsMain(args[1:])
	case "lane-field":
		return LaneFieldMain(args[1:])
	case "lanes":
		return LanesMain(args[1:])
	case "help", "-h", "--help":
		fmt.Println(namespaceUsage)
		return 0
	default:
		fmt.Fprintf(os.Stderr, "unknown lidar command: %q\n\n%s\n", args[0], namespaceUsage)
		return 2
	}
}
