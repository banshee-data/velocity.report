package parse

import (
	"embed"
	"encoding/csv"
	"fmt"
	"math"
	"os"
	"strconv"
	"strings"
)

// ElevationsFromConfig extracts per-channel elevation angles (degrees) from a
// Pandar40PConfig. Returns nil if config is nil. Length equals CHANNELS_PER_BLOCK.
func ElevationsFromConfig(cfg *Pandar40PConfig) []float64 {
	if cfg == nil {
		return nil
	}
	elev := make([]float64, len(cfg.AngleCorrections))
	for i := range cfg.AngleCorrections {
		elev[i] = cfg.AngleCorrections[i].Elevation
	}
	return elev
}

//go:embed sensor_configs/*.csv
var embeddedConfigs embed.FS

// LoadPandar40PConfig loads configuration from embedded CSV files
func LoadPandar40PConfig() (*Pandar40PConfig, error) {
	return LoadEmbeddedPandar40PConfig()
}

// LoadEmbeddedPandar40PConfig loads configuration from embedded CSV files only
func LoadEmbeddedPandar40PConfig() (*Pandar40PConfig, error) {
	config := &Pandar40PConfig{}

	// Load embedded angle corrections
	err := loadEmbeddedAngleCorrections(config)
	if err != nil {
		return nil, fmt.Errorf("failed to load embedded angle corrections: %v", err)
	}

	// Load embedded firetime corrections
	err = loadEmbeddedFiretimeCorrections(config)
	if err != nil {
		return nil, fmt.Errorf("failed to load embedded firetime corrections: %v", err)
	}

	if err := config.Validate(); err != nil {
		return nil, fmt.Errorf("invalid embedded Pandar40P config: %w", err)
	}
	return config, nil
}

// loadEmbeddedAngleCorrections loads angle correction data from embedded CSV
func loadEmbeddedAngleCorrections(config *Pandar40PConfig) error {
	file, err := embeddedConfigs.Open("sensor_configs/Pandar40P_Angle Correction File.csv")
	if err != nil {
		return fmt.Errorf("failed to open embedded angle correction file: %v", err)
	}
	defer file.Close()

	reader := csv.NewReader(file)
	records, err := reader.ReadAll()
	if err != nil {
		return fmt.Errorf("failed to read embedded CSV: %v", err)
	}

	return parseAngleCorrections(records, config)
}

// parseAngleCorrections parses angle correction records (shared by file and embedded loading)
func parseAngleCorrections(records [][]string, config *Pandar40PConfig) error {
	// Skip header row
	if len(records) < 2 {
		return fmt.Errorf("insufficient data in angle correction file")
	}

	// Validate header
	header := records[0]
	if len(header) != 3 ||
		strings.ToLower(header[0]) != "channel" ||
		strings.ToLower(header[1]) != "elevation" ||
		strings.ToLower(header[2]) != "azimuth" {
		return fmt.Errorf("invalid header in angle correction file, expected: Channel,Elevation,Azimuth")
	}

	var seen [CHANNELS_PER_BLOCK]bool
	// Parse data rows
	for i, record := range records[1:] {
		if len(record) != 3 {
			return fmt.Errorf("invalid record at line %d: expected 3 fields", i+2)
		}

		channel, err := strconv.Atoi(record[0])
		if err != nil {
			return fmt.Errorf("invalid channel number at line %d: %v", i+2, err)
		}

		elevation, err := strconv.ParseFloat(record[1], 64)
		if err != nil {
			return fmt.Errorf("invalid elevation at line %d: %v", i+2, err)
		}

		azimuth, err := strconv.ParseFloat(record[2], 64)
		if err != nil {
			return fmt.Errorf("invalid azimuth at line %d: %v", i+2, err)
		}

		// Validate channel range (1-40)
		if channel < 1 || channel > CHANNELS_PER_BLOCK {
			return fmt.Errorf("channel number %d out of range (1-%d) at line %d", channel, CHANNELS_PER_BLOCK, i+2)
		}

		if seen[channel-1] {
			return fmt.Errorf("duplicate angle correction for channel %d", channel)
		}
		seen[channel-1] = true
		if !validElevation(elevation) || !finiteCorrection(azimuth) {
			return fmt.Errorf("invalid angle correction at line %d", i+2)
		}

		// Store in zero-based array
		config.AngleCorrections[channel-1] = AngleCorrection{
			Channel:   channel,
			Elevation: elevation,
			Azimuth:   azimuth,
		}
	}

	for i, present := range seen {
		if !present {
			return fmt.Errorf("missing angle correction for channel %d", i+1)
		}
	}
	return nil
}

// loadEmbeddedFiretimeCorrections loads firetime correction data from embedded CSV
func loadEmbeddedFiretimeCorrections(config *Pandar40PConfig) error {
	file, err := embeddedConfigs.Open("sensor_configs/Pandar40P_Firetime Correction File.csv")
	if err != nil {
		return fmt.Errorf("failed to open embedded firetime correction file: %v", err)
	}
	defer file.Close()

	reader := csv.NewReader(file)
	records, err := reader.ReadAll()
	if err != nil {
		return fmt.Errorf("failed to read embedded CSV: %v", err)
	}

	return parseFiretimeCorrections(records, config)
}

// parseFiretimeCorrections parses firetime correction records (shared by file and embedded loading)
func parseFiretimeCorrections(records [][]string, config *Pandar40PConfig) error {
	// Skip header row
	if len(records) < 2 {
		return fmt.Errorf("insufficient data in firetime correction file")
	}

	// Validate header
	header := records[0]
	if len(header) != 2 ||
		strings.ToLower(header[0]) != "channel" ||
		!strings.Contains(strings.ToLower(header[1]), "fire time") {
		return fmt.Errorf("invalid header in firetime correction file, expected: Channel,fire time(μs)")
	}

	var seen [CHANNELS_PER_BLOCK]bool
	// Parse data rows
	for i, record := range records[1:] {
		if len(record) != 2 {
			return fmt.Errorf("invalid record at line %d: expected 2 fields", i+2)
		}

		channel, err := strconv.Atoi(record[0])
		if err != nil {
			return fmt.Errorf("invalid channel number at line %d: %v", i+2, err)
		}

		fireTime, err := strconv.ParseFloat(record[1], 64)
		if err != nil {
			return fmt.Errorf("invalid fire time at line %d: %v", i+2, err)
		}

		// Validate channel range (1-40)
		if channel < 1 || channel > CHANNELS_PER_BLOCK {
			return fmt.Errorf("channel number %d out of range (1-%d) at line %d", channel, CHANNELS_PER_BLOCK, i+2)
		}

		if seen[channel-1] {
			return fmt.Errorf("duplicate firetime correction for channel %d", channel)
		}
		seen[channel-1] = true
		if !finiteCorrection(fireTime) {
			return fmt.Errorf("invalid firetime correction at line %d", i+2)
		}

		// Store in zero-based array
		config.FiretimeCorrections[channel-1] = FiretimeCorrection{
			Channel:  channel,
			FireTime: fireTime,
		}
	}

	for i, present := range seen {
		if !present {
			return fmt.Errorf("missing firetime correction for channel %d", i+1)
		}
	}
	return nil
}

// DefaultPandar40PConfig returns a default configuration using embedded CSV files
func DefaultPandar40PConfig() *Pandar40PConfig {
	config, err := LoadEmbeddedPandar40PConfig()
	if err != nil {
		// Return empty config if embedded loading fails (shouldn't happen in normal operation)
		return &Pandar40PConfig{}
	}
	return config
}

// Validate checks completeness, channel identity and finite correction values.
// This is structural validation; it cannot establish the physical accuracy
// of the table for a particular unit or capture.
func (config *Pandar40PConfig) Validate() error {
	if config == nil {
		return fmt.Errorf("nil Pandar40P config")
	}
	for i := 0; i < CHANNELS_PER_BLOCK; i++ {
		a, f := config.AngleCorrections[i], config.FiretimeCorrections[i]
		if a.Channel != i+1 {
			return fmt.Errorf("missing or mismatched angle correction for channel %d", i+1)
		}
		if f.Channel != i+1 {
			return fmt.Errorf("missing or mismatched firetime correction for channel %d", i+1)
		}
		if !validElevation(a.Elevation) || !finiteCorrection(a.Azimuth) {
			return fmt.Errorf("invalid angle correction for channel %d", i+1)
		}
		if !finiteCorrection(f.FireTime) {
			return fmt.Errorf("invalid firetime correction for channel %d", i+1)
		}
	}
	return nil
}

func finiteCorrection(value float64) bool {
	return !math.IsNaN(value) && !math.IsInf(value, 0)
}

func validElevation(value float64) bool {
	return finiteCorrection(value) && value >= -90 && value <= 90
}

// ConfigureTimestampMode configures the parser's timestamp mode based on environment variable
// LIDAR_TIMESTAMP_MODE. Valid values are: "system", "gps", "internal", "lidar".
// If not set or invalid, defaults to "system" mode.
func ConfigureTimestampMode(parser *Pandar40PParser) {
	timestampMode := os.Getenv("LIDAR_TIMESTAMP_MODE")
	switch timestampMode {
	case "system":
		parser.SetTimestampMode(TimestampModeSystemTime)
		diagf("LiDAR timestamp mode: System time")
	case "gps":
		parser.SetTimestampMode(TimestampModeGPS)
		diagf("LiDAR timestamp mode: GPS (sensor UTC time with static detection fallback)")
	case "internal":
		parser.SetTimestampMode(TimestampModeInternal)
		diagf("LiDAR timestamp mode: Internal (sensor UTC time)")
	case "lidar":
		parser.SetTimestampMode(TimestampModeLiDAR)
		diagf("LiDAR timestamp mode: LiDAR native (DateTime + Timestamp fields)")
	default:
		// Default to SystemTime for stability until PTP hardware is available
		parser.SetTimestampMode(TimestampModeSystemTime)
		diagf("LiDAR timestamp mode: System time (default - stable until PTP hardware available)")
	}
}
