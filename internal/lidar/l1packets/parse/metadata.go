package parse

import (
	"encoding/binary"
	"fmt"
	"time"
)

// PacketMetadata is the uncalibrated header data used to audit a capture.
// Azimuths are in hundredths of a degree. SensorTime is zero for an invalid clock.
type PacketMetadata struct {
	Azimuths    [BLOCKS_PER_PACKET]uint16
	MotorRPM    uint16
	ReturnMode  uint8
	Sequence    uint32
	HasSequence bool
	SensorTime  time.Time
}

// InspectPacket reads Pandar40P packet metadata without constructing point returns.
func InspectPacket(payload []byte) (PacketMetadata, error) {
	var m PacketMetadata
	if len(payload) != PACKET_SIZE_STANDARD && len(payload) != PACKET_SIZE_SEQUENCE {
		return m, fmt.Errorf("invalid Pandar40P payload length %d", len(payload))
	}
	for i := range m.Azimuths {
		block := payload[i*BLOCK_SIZE:]
		if block[0] != 0xff || block[1] != 0xee {
			return m, fmt.Errorf("invalid Pandar40P preamble at block %d", i)
		}
		m.Azimuths[i] = binary.LittleEndian.Uint16(block[BLOCK_PREAMBLE_SIZE:])
		if m.Azimuths[i] >= ROTATION_MAX_UNITS {
			return m, fmt.Errorf("invalid Pandar40P azimuth at block %d", i)
		}
	}
	m.Sequence, m.HasSequence = PacketSequence(payload)
	tail := decodePacketTail(payload[TAIL_START:PACKET_SIZE_STANDARD], m.Sequence)
	m.MotorRPM, m.ReturnMode = tail.MotorSpeed, tail.ReturnMode
	t := tail.CombinedTimestamp
	day, clock := tail.DateTime, tail.Timestamp
	if clock < 1_000_000 && t.Year() == int(day[0])+2000 && int(t.Month()) == int(day[1]) &&
		t.Day() == int(day[2]) && t.Hour() == int(day[3]) && t.Minute() == int(day[4]) && t.Second() == int(day[5]) {
		m.SensorTime = t
	}
	return m, nil
}
