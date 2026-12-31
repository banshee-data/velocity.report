// Package scene provides the `velocity scene` command surface.
package scene

import (
	"flag"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	sqlite "github.com/banshee-data/velocity.report/internal/lidar/storage/sqlite"
	sceneexport "github.com/banshee-data/velocity.report/internal/scene"
)

const usage = `Usage:
  velocity scene export   --vrlog DIR --out DIR [options]
  velocity scene movements --x X --y Y [--radius M] PART
  velocity scene vantages FILE

export   Write a static, browser-servable JSON view of a recorded VRLOG. The
         recorded VRLOG remains the source of truth; an export is a derived
         view of it.

movements  Audit raw and linked intersection passages in a tracks part.

vantages Check a scene's vantages.json before publishing it. Vantages live in
         that one file at the scene root, beside manifest.json — an export
         neither reads nor writes them.

Export options:
`

// Main routes the `scene` subcommands. args is everything after the command word.
func Main(args []string) int {
	if len(args) == 0 {
		fmt.Fprint(os.Stderr, usage)
		return 2
	}
	switch args[0] {
	case "movements":
		return movementsMain(args[1:], os.Stdout)
	case "export":
		return exportMain(args[1:])
	case "vantages":
		return vantagesMain(args[1:])
	case "help", "--help", "-h":
		fmt.Print(usage)
		return 0
	default:
		fmt.Fprintf(os.Stderr, "unknown scene command: %q\n\n%s", args[0], usage)
		return 2
	}
}

func exportMain(args []string) int {
	var opts sceneexport.Options
	var kind string

	fs := flag.NewFlagSet("velocity-scene-export", flag.ContinueOnError)
	fs.StringVar(&opts.VRLOGPath, "vrlog", "", "Recorded VRLOG directory to read (required)")
	fs.StringVar(&opts.OutDir, "out", "", "Export directory to write (required)")
	fs.StringVar(&kind, "export", "tracks", "What to export: tracks, clip, or background")
	fs.IntVar(&opts.Stride, "stride", 1, "Retain every Nth rotation (a retention interval, not a frame rate)")
	fs.IntVar(&opts.StartFrame, "start-frame", 0, "First rotation to export; background snapshots are not counted")
	fs.Func("whole-tracks-before-ns", "Tracks only: require complete IDs before this exact withheld rotation (absolute ns, needs the matching filter record)", func(value string) error {
		end, err := strconv.ParseInt(value, 10, 64)
		if err != nil || end <= 0 {
			return fmt.Errorf("want a positive decimal timestamp in nanoseconds")
		}
		opts.WholeTracksBeforeNS = end
		return nil
	})
	fs.IntVar(&opts.FrameCount, "frame-count", 0, "Rotations to export from the start (0 = to the end)")
	fs.Float64Var(&opts.ChunkSeconds, "chunk-seconds", sceneexport.DefaultChunkSeconds, "Target span of one chunk file in seconds")
	fs.StringVar(&opts.Site, "site", "", "Site identifier recorded in the export header")
	fs.StringVar(&opts.Title, "title", "", "Human-readable scene title")
	fs.IntVar(&opts.MaxPointsPerFrame, "max-points", 0, "Cap foreground points per frame in a clip export (0 = uncapped)")
	fs.Float64Var(&opts.VoxelMetres, "voxel", sceneexport.DefaultBackgroundVoxel, "Downsampling grid for a background export, in metres")
	fs.Float64Var(&opts.BucketSeconds, "bucket-seconds", sceneexport.DefaultBucketSeconds, "Timeline summary resolution in seconds")
	lanesDB := fs.String("lanes-db", "", "Database holding the site's lane snapshots: the vehicle summary's directions are read through its lanes (read only)")
	lanesSite := fs.String("lanes-site", "", "The site's L16 token in --lanes-db")
	lanesSensor := fs.String("lanes-sensor", "", "The sensor in --lanes-db (default every sensor at the site)")
	sensorBearing := fs.Float64("sensor-y-bearing", math.NaN(), "Bearing of the sensor's +Y from true north (the accepted pose), naming the heading fallback's directions by compass")
	fs.BoolVar(&opts.SmoothedTrail, "smoothed-trail", false, "Write each track's x, y, vx, vy as the whole-track RTS smoother's estimate rather than the filter's online posterior; needs the recording's filter record, which a replay writes beside its chunks")
	fs.Usage = func() {
		fmt.Fprint(os.Stderr, usage)
		fs.PrintDefaults()
		fmt.Fprintf(os.Stderr, "\nExamples:\n")
		fmt.Fprintf(os.Stderr, "  velocity scene export --vrlog run.vrlog --out web/part-000 --stride 2\n")
		fmt.Fprintf(os.Stderr, "  velocity scene export --vrlog run.vrlog --out web/clip-0 --export clip --frame-count 300\n")
		fmt.Fprintf(os.Stderr, "  velocity scene export --vrlog run.vrlog --out web/part-000 --stride 2 --smoothed-trail\n")
	}

	if err := fs.Parse(args); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 2
	}
	if opts.VRLOGPath == "" || opts.OutDir == "" {
		fmt.Fprintln(os.Stderr, "error: --vrlog and --out are both required")
		fs.Usage()
		return 2
	}

	switch sceneexport.Kind(kind) {
	case sceneexport.KindTracks, sceneexport.KindClip, sceneexport.KindBackground:
		opts.Kind = sceneexport.Kind(kind)
	default:
		fmt.Fprintf(os.Stderr, "error: unknown --export %q (want tracks, clip, or background)\n", kind)
		return 2
	}
	if opts.SmoothedTrail && opts.Kind == sceneexport.KindBackground {
		fmt.Fprintln(os.Stderr, "error: --smoothed-trail applies to tracks and clip exports; a background export has no trail")
		return 2
	}

	if !math.IsNaN(*sensorBearing) {
		b := *sensorBearing
		opts.SensorYBearingDeg = &b
	}
	if *lanesDB != "" {
		if *lanesSite == "" {
			fmt.Fprintln(os.Stderr, "error: --lanes-db needs --lanes-site")
			return 2
		}
		db, err := sqlite.OpenReadOnly(*lanesDB)
		if err != nil {
			fmt.Fprintf(os.Stderr, "error: open %s: %v\n", *lanesDB, err)
			return 1
		}
		history, err := sqlite.NewLaneSnapshotStore(db).History(*lanesSite, *lanesSensor)
		db.Close()
		if err != nil {
			fmt.Fprintf(os.Stderr, "error: lane snapshots: %v\n", err)
			return 1
		}
		if history.Empty() {
			fmt.Fprintf(os.Stderr, "note: no lane snapshot for %s; directions come from the heading fallback\n", *lanesSite)
		}
		opts.Lanes = history
	}

	export := sceneexport.Export
	if opts.Kind == sceneexport.KindBackground {
		export = sceneexport.ExportBackground
	}
	res, err := export(opts)
	if err != nil {
		fmt.Fprintf(os.Stderr, "scene export failed: %v\n", err)
		return 1
	}

	fmt.Printf("wrote %s\n", filepath.Clean(opts.OutDir))
	fmt.Printf("  export        %s\n", res.Header.Export)

	// A background export is a single snapshot: frame counts, stride and
	// duration describe nothing about it.
	if res.Header.Export != sceneexport.KindBackground {
		fmt.Printf("  frames        %d retained from %d source (stride %d)\n",
			res.Header.FrameCount, res.SourceFrames, res.Header.FrameStride)
		fmt.Printf("  duration      %.1f s\n", res.Header.DurationSec)
	}
	if res.DroppedNonMonotonic > 0 {
		fmt.Printf("  dropped       %d frame(s) with non-monotonic timestamps\n", res.DroppedNonMonotonic)
	}
	if res.Header.TrailEstimator != "" {
		fmt.Printf("  trail         %s\n", res.Header.TrailEstimator)
	}
	if s := res.Header.TrailSmoothing; s != nil {
		fmt.Printf("  smoothed      %d states final, %d fixed_lag; %d track frames revised, %d left online\n",
			s.Final, s.FixedLag, s.Substituted, s.OnlineFallback)
	}
	if res.PointCount > 0 {
		fmt.Printf("  points        %d\n", res.PointCount)
	}
	if res.Header.Export != sceneexport.KindBackground {
		fmt.Printf("  chunks        %d\n", res.Chunks)
	}
	fmt.Printf("  bytes on disk %d (%.1f KB)\n", res.BytesOnDisk, float64(res.BytesOnDisk)/1024)
	if res.Header.Export != sceneexport.KindBackground && res.Header.DurationSec > 0 {
		fmt.Printf("  per minute    %.1f KB\n",
			float64(res.BytesOnDisk)/1024/(res.Header.DurationSec/60))
	}
	return 0
}

// vantagesMain checks a scene's vantages.json.
//
// Vantages are hand-edited between exports, so the failure this guards against
// is a typo published to a live scene: the viewer would quietly fall back to
// compass bearings and label an intersection wrongly rather than say anything.
func vantagesMain(args []string) int {
	if len(args) != 1 || strings.HasPrefix(args[0], "-") {
		fmt.Fprintf(os.Stderr, "Usage: velocity scene vantages FILE\n\n"+
			"FILE is a scene's %s, at the scene root beside manifest.json.\n",
			sceneexport.VantagesFile)
		return 2
	}

	list, err := sceneexport.LoadVantages(args[0])
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		return 1
	}

	fmt.Printf("%s: %d vantage(s)\n", filepath.Clean(args[0]), len(list))
	flight := make([]sceneexport.Vantage, 0, len(list))
	for _, v := range list {
		fmt.Printf("  %-14s %s  bearing %g deg, angle %g deg, zoom %g",
			v.ID, v.Label, v.AzimuthDeg, v.PolarDeg, v.Zoom)
		if v.OffsetX != 0 || v.OffsetY != 0 {
			fmt.Printf(", offset %g/%g m", v.OffsetX, v.OffsetY)
		}
		if !v.InFlight() {
			fmt.Print("  [not flown]")
		} else {
			flight = append(flight, v)
		}
		fmt.Println()
	}

	// The viewer fits one circle to the eligible vantages and sweeps it at a
	// constant rate. Printing the fit is the only way to see what the drone
	// will actually do without watching it for forty seconds — in particular
	// how far it passes from each vantage, which is where a mismatched
	// elevation or zoom shows up.
	sort.Slice(flight, func(i, j int) bool { return flight[i].AzimuthDeg < flight[j].AzimuthDeg })
	if len(flight) < 2 {
		fmt.Printf("\nflyby: none; %d vantage(s) eligible, and a circuit needs two\n", len(flight))
		return 0
	}

	var polar, zoom, offX, offY float64
	for _, v := range flight {
		polar += v.PolarDeg
		zoom += v.Zoom
		offX += v.OffsetX
		offY += v.OffsetY
	}
	n := float64(len(flight))
	polar, zoom, offX, offY = polar/n, zoom/n, offX/n, offY/n

	names := make([]string, 0, len(flight))
	for _, v := range flight {
		names = append(names, v.Label)
	}
	fmt.Printf("\nflyby: one circle through %s, and round again\n", strings.Join(names, ", "))
	fmt.Printf("  orbit         angle %.4g deg, zoom %.4g, offset %.4g/%.4g m\n", polar, zoom, offX, offY)

	var worst float64
	var worstID string
	for _, v := range flight {
		// How far the fitted circle passes from this vantage. Bearing is not
		// counted: the sweep hits every bearing exactly.
		d := math.Abs(v.PolarDeg-polar) + math.Abs(v.OffsetX-offX) + math.Abs(v.OffsetY-offY)
		if d > worst {
			worst, worstID = d, v.ID
		}
	}
	if worst < 1e-9 {
		fmt.Println("  fit           exact: every flown vantage sits on the circle")
	} else {
		fmt.Printf("  fit           %s is furthest off the circle\n", worstID)
	}
	return 0
}
