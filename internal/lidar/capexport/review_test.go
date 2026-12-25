package capexport

import (
	"context"
	"encoding/binary"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

func reviewCapture(t *testing.T, name string, write func(*testing.T, string, []synthPacket), packets []synthPacket) ReviewFile {
	t.Helper()
	path := filepath.Join(t.TempDir(), name)
	write(t, path, packets)
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	return ReviewFile{Path: path, First: packets[0].ts.UnixNano(), Last: packets[len(packets)-1].ts.UnixNano(), Port: lidarPort, Size: info.Size(), Modified: info.ModTime().UnixNano()}
}

func TestMotionReviewAndSeek(t *testing.T) {
	ctx := context.Background()
	origin := time.Unix(1800000000, 0)
	sec := int64(time.Second)
	var packets []synthPacket
	for _, second := range []int{0, 1, 2, 4, 5} {
		for i := range 250 {
			if second == 5 && i > 0 {
				break
			}
			payload := hesaiPayload(i * 40)
			distance := uint16(2000)
			if second >= 2 {
				distance = 2100
			}
			for j := range blocksPerPacket {
				for k := range 40 {
					binary.LittleEndian.PutUint16(payload[j*blockSize+4+k*3:], distance)
				}
			}
			if i == 1 {
				binary.LittleEndian.PutUint16(payload[2:], 36000)
			}
			if i == 2 {
				binary.LittleEndian.PutUint16(payload[4:], 0)
			}
			ts := origin.Add(time.Duration(second)*time.Second + time.Duration(4*i)*time.Millisecond)
			packets = append(packets, synthPacket{ts: ts, data: udpFrame(t, lidarPort, payload), lidar: true})
		}
	}
	for _, write := range []func(*testing.T, string, []synthPacket){writeClassic, writeNg} {
		files := []ReviewFile{reviewCapture(t, "a.pcap", write, packets[:375]), reviewCapture(t, "b.pcap", write, packets[375:])}
		idx, err := MotionReview(ctx, files)
		if err != nil {
			t.Fatal(err)
		}
		a := idx.Activity
		if len(a) != 6 || a[0].Match != nil || a[1].Packets != 250 || a[1].Match == nil || *a[1].Match != 100 || a[2].Match != nil || !a[2].Gap || !a[4].Gap || a[3].Packets != 0 || a[4].Match != nil || a[5].Match != nil {
			t.Fatalf("unexpected activity: %+v", a)
		}
		start := origin.UnixNano() + sec
		for _, width := range []int64{sec, sec / 10} {
			cold, err := Preview(ctx, files, nil, start, start+width)
			if err != nil {
				t.Fatal(err)
			}
			warm, err := Preview(ctx, files, idx, start, start+width)
			if err != nil || warm.Packets != int(width/4000000) || warm.Returns < 9500 || len(warm.XYZ) != min(90000, warm.Returns)*3 || !slices.Equal(cold.XYZ, warm.XYZ) {
				t.Fatalf("bad preview: %d packets %d returns %d components, %v", warm.Packets, warm.Returns, len(warm.XYZ), err)
			}
		}
		empty, err := Preview(ctx, files, idx, start+2*sec, start+3*sec)
		if err != nil || empty.Packets != 0 || empty.XYZ == nil {
			t.Fatal("gap", empty, err)
		}
		files[0].Modified++
		if idx.Matches(files) {
			t.Fatal("reused stale offsets")
		}
	}
}

func TestMotionReviewErrors(t *testing.T) {
	ctx := context.Background()
	for _, files := range [][]ReviewFile{nil, {{First: 1, Last: 1}}, {{First: 1, Last: 2}}, {{First: 1, Last: int64(25 * time.Hour)}}} {
		if _, err := MotionReview(ctx, files); err == nil {
			t.Fatal("accepted invalid session")
		}
	}
	file := reviewCapture(t, "bad.pcap", writeClassic, []synthPacket{{ts: time.Unix(1, 0), data: udpFrame(t, lidarPort, []byte{1})}, {ts: time.Unix(2, 0), data: udpFrame(t, gpsPort, hesaiPayload(0))}})
	if _, err := MotionReview(ctx, []ReviewFile{file}); err == nil {
		t.Fatal("accepted empty input")
	}
	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := Preview(cancelled, []ReviewFile{file}, nil, file.First, file.Last); !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
	if err := os.WriteFile(file.Path, []byte("junk"), 0600); err != nil {
		t.Fatal(err)
	}
	for _, offset := range []int64{0, 24} {
		if err := walkSource(ctx, file, offset, file.First, file.Last, nil, nil, nil); err == nil {
			t.Fatal("accepted malformed input")
		}
	}
}

func TestMotionReviewOverlapAndBrokenRecord(t *testing.T) {
	packet := func(second int64) synthPacket {
		return synthPacket{ts: time.Unix(second, 0), data: udpFrame(t, lidarPort, hesaiPayload(0))}
	}
	file := reviewCapture(t, "disordered.pcap", writeClassic, []synthPacket{packet(10), packet(12), packet(11), packet(13)})
	idx, err := MotionReview(context.Background(), []ReviewFile{file})
	if err != nil || idx.Activity[1].Packets != 0 || !idx.Activity[2].Gap {
		t.Fatal("unexpected backward time", err)
	}
	data, err := os.ReadFile(file.Path)
	if err != nil {
		t.Fatal(err)
	}
	binary.LittleEndian.PutUint32(data[32:36], 1000000)
	if err := os.WriteFile(file.Path, data, 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := MotionReview(context.Background(), []ReviewFile{file}); err == nil {
		t.Fatal("invalid packet size")
	}
}
