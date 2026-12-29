package capexport

// Interactive review is independent of the production motion pass. A traffic
// light can produce several useful sweeps without being a static survey site.

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"hash"
	"io"
	"math"
	"math/rand/v2"
	"os"
	"path/filepath"
	"slices"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
	"golang.org/x/sys/unix"
)

// ReviewFile is an indexed, probed member of one session, in capture time.
type ReviewFile struct {
	Path           string
	Port           int
	First, Last    int64
	Size, Modified int64
	Inode          uint64
	Changed        int64
}

// Activity reports a second of the packet clock. An absent match is unknown.
type Activity struct {
	Gap     bool `json:"gap,omitempty"`
	Packets int  `json:"packets"`
	Cells   int  `json:"cells"`
	Match   *int `json:"match"` // percentage matching the previous second
}

// Review holds one cheap seek table per classic capture, never the raw points.
type Review struct {
	*Timeline
	Sensor      *Timeline     `json:"sensor,omitempty"`
	Timing      *SensorTiming `json:"pandar_timing,omitempty"`
	ReceiptGaps []ReceiptGap  `json:"receipt_gaps,omitempty"`
	GapCount    int           `json:"gap_count"`
	files       []ReviewFile
}

type Timeline struct {
	Activity []Activity   `json:"activity"`
	Source   MotionSource `json:"source"`
	ID       string       `json:"source_id"`
	offsets  []map[int]int64
}

// Cloud is a bounded sensor-frame preview, without odometry corrections.
type Cloud struct {
	XYZ     []float64 `json:"xyz"`
	Returns int       `json:"returns"`
	Packets int       `json:"packets"`
}

// Keep receipt review available for other layouts. Only the December
// Ethernet format can open a second clock (see route-slam/stream.batches).
type sourceDigest struct {
	hash.Hash
	december bool
}

// walkSource reads classic PCAP or PCAPNG. Seek only to a packet boundary learned
// while reading this exact, uncompressed classic file. PCAPNG needs its headers.
func walkSource(ctx context.Context, file ReviewFile, offset, start, end int64, digest *sourceDigest, sensor *SensorTiming, visit func(int64, int64, []byte)) (err error) {
	f, err := os.Open(file.Path)
	if err != nil {
		return err
	}
	defer f.Close()
	if file.Inode != 0 {
		// Reject an in-place rewrite (including a restored mtime) or replaced
		// path between the capture index lookup and the last read.
		defer func() {
			var stat unix.Stat_t
			if unix.Fstat(int(f.Fd()), &stat) != nil || stat.Ino != file.Inode || stat.Ctim.Nano() != file.Changed {
				err = errors.New("capture changed during review")
			}
		}()
	}
	var input io.Reader = f
	if offset > 0 {
		var header [24]byte
		if _, err = io.ReadFull(f, header[:]); err != nil {
			return err
		}
		input = io.MultiReader(bytes.NewReader(header[:]), io.NewSectionReader(f, offset, file.Size-offset))
	}
	if digest != nil {
		input = io.TeeReader(input, digest)
	}
	buf := bufio.NewReaderSize(input, 256<<10)
	if digest != nil {
		header, _ := buf.Peek(24)
		digest.december = len(header) == 24 && binary.LittleEndian.Uint32(header) == 0xa1b2c3d4 && binary.LittleEndian.Uint32(header[20:]) == 1
	}
	magic, _ := buf.Peek(4)
	classic := len(magic) == 4 && (binary.LittleEndian.Uint32(magic) == 0xa1b2c3d4 || binary.LittleEndian.Uint32(magic) == 0xa1b23c4d || binary.BigEndian.Uint32(magic) == 0xa1b2c3d4 || binary.BigEndian.Uint32(magic) == 0xa1b23c4d)
	reader, _, err := openReader(buf)
	if err != nil {
		return err
	}
	pos := int64(0)
	if classic {
		pos = max(offset, 24)
	}
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		data, ci, err := reader.ReadPacketData()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return err
		}
		if digest != nil && digest.december {
			digest.december = ci.Length == 1308 && len(data) == 1308 && binary.BigEndian.Uint16(data[12:]) == 0x800 && binary.BigEndian.Uint16(data[36:]) == 2369
		}
		ts := ci.Timestamp.UnixNano()
		if sensor == nil && digest == nil && ts >= end {
			return nil
		}
		if payload, ok := udpPayload(data, reader.LinkType(), file.Port); ok {
			if _, valid := blockAzimuths(payload); valid {
				if sensor != nil {
					ts = (sensorUS(payload) - sensor.first) * 1000
					if ts >= end {
						return nil
					}
				}
				if ts >= start {
					visit(ts, pos, payload)
				}
			}
		}
		if classic {
			pos += 16 + int64(len(data))
		}
	}
}

type rangeCell struct{ sum, count uint64 }

// Accumulate the two clocks independently. No points or packet arrays survive
// the read. Only the activity and per-file seek offsets are kept for preview.
type activityBins struct {
	*Timeline
	prev, cur []rangeCell
	bin       int
}

func newBins(files, rings int) *activityBins {
	t := &Timeline{offsets: make([]map[int]int64, files)}
	for i := range t.offsets {
		t.offsets[i] = make(map[int]int64)
	}
	return &activityBins{Timeline: t, prev: make([]rangeCell, rings*900), cur: make([]rangeCell, rings*900), bin: -1}
}

func (a *activityBins) finish() {
	if a.bin < 0 {
		return
	}
	v := &a.Activity[a.bin]
	same := 0
	for i, c := range a.cur {
		if c.count == 0 {
			continue
		}
		v.Cells++
		if p := a.prev[i]; p.count > 0 && math.Abs(float64(c.sum)/float64(c.count)-float64(p.sum)/float64(p.count))*parse.DISTANCE_RESOLUTION <= .03 {
			same++
		}
	}
	if a.bin > 0 {
		p := a.Activity[a.bin-1]
		if !p.Gap && !v.Gap && v.Cells >= 300 && p.Cells >= 300 && v.Packets >= 100 && p.Packets >= 100 {
			pct := int(math.Round(100 * float64(same) / float64(max(v.Cells, p.Cells))))
			v.Match = &pct
		}
	}
	a.prev, a.cur = a.cur, a.prev
	clear(a.cur)
}

func (a *activityBins) add(i int, elapsed, pos int64, payload []byte, rings []int, gap bool) {
	b := int(elapsed / int64(time.Second))
	if b < a.bin {
		a.Activity[a.bin].Gap = true
		return
	}
	if gap && a.bin >= 0 {
		a.Activity[a.bin].Gap = true
	}
	if b != a.bin {
		a.finish()
		if b > a.bin+1 {
			clear(a.prev)
		}
		a.Activity = append(a.Activity, make([]Activity, b-a.bin)...)
		a.bin = b
	}
	if pos > 0 && a.offsets[i][b] == 0 {
		a.offsets[i][b] = pos
	}
	v := &a.Activity[b]
	v.Packets++
	v.Gap = v.Gap || gap
	for j := range blocksPerPacket {
		block := payload[j*blockSize:]
		az := int(binary.LittleEndian.Uint16(block[2:])) / 40
		if az >= 900 {
			continue
		}
		for k, ring := range rings {
			d := binary.LittleEndian.Uint16(block[4+ring*3:])
			if d > 1250 {
				cell := &a.cur[k*900+az]
				cell.sum += uint64(d)
				cell.count++
			}
		}
	}
}

// MotionReview checks exact capture bytes while indexing PCAP receipt times.
// Offer a second timeline only if the whole session passes the sensor gates.
func MotionReview(ctx context.Context, files []ReviewFile) (*Review, error) {
	if len(files) == 0 {
		return nil, errors.New("empty capture session")
	}
	start, end := files[0].First, files[len(files)-1].Last
	if start <= 0 || end <= start || end-start > int64(24*time.Hour) {
		return nil, errors.New("invalid session duration or longer than one day")
	}
	sensorConfig, err := parse.LoadPandar40PConfig()
	if err != nil {
		return nil, fmt.Errorf("load sensor calibration: %w", err)
	}
	var rings []int
	for i, a := range sensorConfig.AngleCorrections {
		if a.Elevation >= 0 {
			rings = append(rings, i)
		}
	}
	receipt, sensor := newBins(len(files), len(rings)), newBins(len(files), len(rings))
	out := &Review{files: slices.Clone(files), Timeline: receipt.Timeline}
	out.Source = MotionSource{Start: start, End: end, Clock: "pcap", Elapsed: end - start, Captures: map[string]string{}}
	valid := true
	var timing SensorTiming
	var previous int64
	for i, f := range files {
		name := filepath.Base(f.Path)
		if _, found := out.Source.Captures[name]; found {
			return nil, errors.New("ambiguous capture name")
		}
		h := &sourceDigest{Hash: sha256.New()}
		count := 0
		err := walkSource(ctx, f, 0, 0, math.MaxInt64, h, nil, func(ts, pos int64, payload []byte) {
			count++
			if ts < start || ts > end {
				valid = false
				return
			}
			if !h.december || (count == 1 && ts != f.First) || pos != 24+int64(count-1)*1324 {
				valid = false
			}
			var elapsed int64
			if valid {
				elapsed, valid = timing.next(payload)
				if elapsed > int64(24*time.Hour) {
					valid = false
				}
				if valid {
					sensor.add(i, elapsed, pos, payload, rings, false)
				}
			}
			// Delayed reads can hide inside a populated second, even at a stop.
			gap := previous != 0 && (ts < previous || ts-previous >= int64(40*time.Millisecond))
			if gap {
				out.GapCount++
				out.recordGap(ReceiptGap{(ts - start) / 1e6, elapsed / 1e6, (ts - previous) / 1000})
			}
			receipt.add(i, ts-start, pos, payload, rings, gap)
			previous = ts
		})
		if err != nil {
			return nil, fmt.Errorf("reading capture %d: %w", i+1, err)
		}
		if count == 0 || f.Size != 24+int64(count)*1324 || previous != f.Last {
			valid = false
		}
		out.Source.Size += f.Size
		out.Source.Parts = append(out.Source.Parts, name)
		out.Source.Captures[name] = fmt.Sprintf("%x", h.Sum(nil))
	}
	receipt.finish()
	if receipt.bin < 0 {
		return nil, errors.New("no Pandar40P packets on the indexed port")
	}
	out.Activity = append(out.Activity, make([]Activity, int((end-start)/1e9)+1-len(out.Activity))...)
	out.ID = out.Source.ID()
	if valid && timing.Packets > 1 {
		sensor.finish()
		sensor.Source = out.Source
		sensor.Source.Clock = "pandar"
		sensor.Source.Elapsed = (timing.previous - timing.first) * 1000
		sensor.ID = sensor.Source.ID()
		out.Sensor, out.Timing = sensor.Timeline, &timing
	}
	return out, nil
}

// Matches prevents a changed source from being read through old offsets.
func (r *Review) Matches(files []ReviewFile) bool {
	return r != nil && slices.Equal(r.files, files)
}

// Preview reads a half-open packet window. It is usable while the timeline is
// being built. The point limit applies to the whole window across all files.
func Preview(ctx context.Context, files []ReviewFile, index *Review, start, end int64) (Cloud, error) {
	return preview(ctx, files, index, start, end, false)
}

// SensorPreview takes elapsed nanoseconds, independent of PCAP file time bounds.
func (r *Review) SensorPreview(ctx context.Context, start, end int64) (Cloud, error) {
	if r.Sensor == nil {
		return Cloud{}, errors.New("unvalidated sensor clock")
	}
	return preview(ctx, r.files, r, start, end, true)
}

func preview(ctx context.Context, files []ReviewFile, index *Review, start, end int64, pandar bool) (Cloud, error) {
	const maxPoints = 90000
	out := Cloud{XYZ: []float64{}}
	sensorConfig, err := parse.LoadPandar40PConfig()
	if err != nil {
		return Cloud{}, fmt.Errorf("load sensor calibration: %w", err)
	}
	parser := parse.NewPandar40PParser(*sensorConfig)
	// A fixed stride can systematically drop whole laser rings. Reservoir
	// sampling gives each valid return the same chance on every replay.
	rng := rand.New(rand.NewPCG(1, 2))
	for i, file := range files {
		var clock *SensorTiming
		var pos int64
		if pandar {
			clock = index.Timing
			pos = index.Sensor.offsets[i][int(start/1e9)]
			if pos == 0 {
				pos = index.Sensor.offsets[i][int((end-1)/1e9)]
			}
			if pos == 0 {
				continue
			}
		} else {
			if file.First >= end || file.Last < start {
				continue
			}
			if index.Matches(files) {
				pos = index.offsets[i][int((start-files[0].First)/1e9)]
			}
		}
		err := walkSource(ctx, file, pos, start, end, nil, clock, func(ts, _ int64, payload []byte) {
			if pandar {
				ts += index.Source.Start
			}
			parser.SetPacketTime(time.Unix(0, ts))
			points, err := parser.ParsePacket(payload)
			if err != nil {
				return
			}
			out.Packets++
			for _, p := range points {
				if p.Distance < 1 || p.Distance > 100 {
					continue
				}
				out.Returns++
				j := out.Returns - 1
				if j >= maxPoints {
					j = rng.IntN(out.Returns)
					if j >= maxPoints {
						continue
					}
				} else {
					out.XYZ = append(out.XYZ, 0, 0, 0)
				}
				x, y, z := l2frames.SphericalToCartesian(p.Distance, p.Azimuth, p.Elevation)
				out.XYZ[3*j], out.XYZ[3*j+1], out.XYZ[3*j+2] = math.Round(x*100)/100, math.Round(y*100)/100, math.Round(z*100)/100
			}
		})
		if err != nil {
			return Cloud{}, err
		}
	}
	return out, nil
}
