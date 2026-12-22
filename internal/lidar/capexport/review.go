package capexport

// Interactive review is independent of the production motion pass. A traffic
// light can produce several useful sweeps without being a static survey site.

import (
	"bufio"
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"math"
	"math/rand/v2"
	"os"
	"slices"
	"time"

	"github.com/banshee-data/velocity.report/internal/lidar/l1packets/parse"
	"github.com/banshee-data/velocity.report/internal/lidar/l2frames"
)

// ReviewFile is an indexed, probed member of one session, in capture time.
type ReviewFile struct {
	Path           string
	Port           int
	First, Last    int64
	Size, Modified int64
}

// Activity reports a second of the packet clock. An absent match is unknown.
type Activity struct {
	Packets int  `json:"packets"`
	Cells   int  `json:"cells"`
	Match   *int `json:"match"` // percentage matching the previous second
}

// Review holds one cheap seek table per classic capture, never the raw points.
type Review struct {
	Activity []Activity `json:"activity"`
	files    []ReviewFile
	offsets  []map[int]int64
}

// Cloud is a bounded sensor-frame preview, without odometry corrections.
type Cloud struct {
	XYZ     []float64 `json:"xyz"`
	Returns int       `json:"returns"`
	Packets int       `json:"packets"`
}

// walk reads classic PCAP or PCAPNG. Seek only to a packet boundary learned
// while reading this exact, uncompressed classic file. PCAPNG needs its headers.
func walk(ctx context.Context, file ReviewFile, offset, start, end int64, visit func(int64, int64, []byte)) error {
	f, err := os.Open(file.Path)
	if err != nil {
		return err
	}
	defer f.Close()
	var input io.Reader = f
	if offset > 0 {
		var header [24]byte
		if _, err = io.ReadFull(f, header[:]); err != nil {
			return err
		}
		input = io.MultiReader(bytes.NewReader(header[:]), io.NewSectionReader(f, offset, file.Size-offset))
	}
	buf := bufio.NewReaderSize(input, 256<<10)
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
		if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
			return nil
		}
		if err != nil {
			return err
		}
		ts := ci.Timestamp.UnixNano()
		if ts >= end {
			return nil
		}
		if ts >= start {
			if payload, ok := udpPayload(data, reader.LinkType(), file.Port); ok {
				if _, valid := blockAzimuths(payload); valid {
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

// MotionReview compares occupied range cells, not packet rate. In each second
// average returns beyond 5 m on non-negative elevation rings in 0.4° bins.
// Missing cells count against a match. Gaps never generate a stop.
func MotionReview(ctx context.Context, files []ReviewFile) (*Review, error) {
	if len(files) == 0 {
		return nil, errors.New("empty capture session")
	}
	start, end := files[0].First, files[len(files)-1].Last
	if start <= 0 || end <= start || end-start > int64(24*time.Hour) {
		return nil, errors.New("invalid session duration or longer than one day")
	}
	cfg := parse.DefaultPandar40PConfig()
	var rings []int
	for i, a := range cfg.AngleCorrections {
		if a.Elevation >= 0 {
			rings = append(rings, i)
		}
	}
	const second = int64(time.Second)
	out := &Review{files: slices.Clone(files), offsets: make([]map[int]int64, len(files)), Activity: make([]Activity, (end-start)/second+1)}
	prev, cur := make([]rangeCell, len(rings)*900), make([]rangeCell, len(rings)*900)
	bin := -1
	finish := func() {
		if bin < 0 {
			return
		}
		v := &out.Activity[bin]
		same := 0
		for i, c := range cur {
			if c.count == 0 {
				continue
			}
			v.Cells++
			if p := prev[i]; p.count > 0 && math.Abs(float64(c.sum)/float64(c.count)-float64(p.sum)/float64(p.count))*parse.DISTANCE_RESOLUTION <= .03 {
				same++
			}
		}
		if bin > 0 && v.Cells >= 300 && out.Activity[bin-1].Cells >= 300 && v.Packets >= 100 && out.Activity[bin-1].Packets >= 100 {
			pct := int(math.Round(100 * float64(same) / float64(max(v.Cells, out.Activity[bin-1].Cells))))
			v.Match = &pct
		}
		prev, cur = cur, prev
		clear(cur)
	}
	for i, f := range files {
		offsets := make(map[int]int64)
		out.offsets[i] = offsets
		err := walk(ctx, f, 0, start, end+1, func(ts, pos int64, payload []byte) {
			b := int((ts - start) / second)
			if b < bin {
				return
			} // overlap at a file seam
			if b != bin {
				finish()
				if b > bin+1 {
					clear(prev)
				}
				bin = b
			}
			if pos > 0 && offsets[b] == 0 {
				offsets[b] = pos
			}
			out.Activity[b].Packets++
			for j := range blocksPerPacket {
				block := payload[j*blockSize:]
				az := int(binary.LittleEndian.Uint16(block[2:])) / 40
				if az >= 900 {
					continue
				}
				for k, ring := range rings {
					d := binary.LittleEndian.Uint16(block[4+ring*3:])
					if d > 1250 {
						cell := &cur[k*900+az]
						cell.sum += uint64(d)
						cell.count++
					}
				}
			}
		})
		if err != nil {
			return nil, fmt.Errorf("reading capture %d: %w", i+1, err)
		}
	}
	finish()
	if bin < 0 {
		return nil, errors.New("no Pandar40P packets on the indexed port")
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
	const maxPoints = 90000
	out := Cloud{XYZ: []float64{}}
	parser := parse.NewPandar40PParser(*parse.DefaultPandar40PConfig())
	// A fixed stride can systematically drop whole laser rings. Reservoir
	// sampling gives each valid return the same chance on every replay.
	rng := rand.New(rand.NewPCG(1, 2))
	for i, file := range files {
		if file.First >= end || file.Last < start {
			continue
		}
		var pos int64
		if index.Matches(files) {
			b := int((start - files[0].First) / int64(time.Second))
			pos = index.offsets[i][b]
		}
		err := walk(ctx, file, pos, start, end, func(ts, _ int64, payload []byte) {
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
