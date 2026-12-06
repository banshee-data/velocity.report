package parse

import (
	"encoding/binary"
	"testing"
	"time"
)

func TestInspectPacket(t *testing.T) {
	p := make([]byte, PACKET_SIZE_SEQUENCE)
	for i := range [BLOCKS_PER_PACKET]struct{}{} {
		p[i*BLOCK_SIZE], p[i*BLOCK_SIZE+1] = 0xff, 0xee
		binary.LittleEndian.PutUint16(p[i*BLOCK_SIZE+2:], uint16(35000+20*i))
	}
	binary.LittleEndian.PutUint16(p[TAIL_START+8:], 600)
	binary.LittleEndian.PutUint32(p[TAIL_START+10:], 123456)
	p[TAIL_START+14] = 0x38
	copy(p[TAIL_START+16:], []byte{26, 12, 3, 15, 30, 1})
	binary.LittleEndian.PutUint32(p[PACKET_SIZE_STANDARD:], 42)
	m, err := InspectPacket(p)
	if err != nil || m.Sequence != 42 || !m.HasSequence || m.MotorRPM != 600 || m.ReturnMode != 0x38 ||
		m.Azimuths[9] != 35180 || m.SensorTime != time.Date(2026, 12, 3, 15, 30, 1, 123456000, time.UTC) {
		t.Fatalf("metadata = %+v, error = %v", m, err)
	}
	p[TAIL_START+17] = 13
	m, err = InspectPacket(p[:PACKET_SIZE_STANDARD])
	if err != nil || m.HasSequence || !m.SensorTime.IsZero() {
		t.Fatalf("unnumbered packet with invalid clock = %+v, error = %v", m, err)
	}
	if _, err := InspectPacket(p[:3]); err == nil {
		t.Fatal("accepted a short payload")
	}
	p[0] = 0
	if _, err := InspectPacket(p); err == nil {
		t.Fatal("accepted a broken preamble")
	}
	p[0] = 0xff
	binary.LittleEndian.PutUint16(p[2:], 36000)
	if _, err := InspectPacket(p); err == nil {
		t.Fatal("accepted an out-of-range azimuth")
	}
}
