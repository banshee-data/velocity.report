package radarfusion

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/url"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

const applicationID = 0x56524655 // VRFU

//go:embed migrations/000001_survey.up.sql
var migrateUp string

//go:embed migrations/000002_lidar_declarations.up.sql
var migrateUpV2 string

type DB struct{ *sql.DB }

// Open creates a disposable survey database or reopens one created by the tool.
func Open(ctx context.Context, path string) (*DB, error) {
	if path == "" {
		return nil, errors.New("survey database path is required")
	}
	path, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	if file, statErr := os.Lstat(path); statErr == nil && !file.Mode().IsRegular() {
		return nil, errors.New("survey database must be a regular file")
	} else if statErr != nil && !errors.Is(statErr, os.ErrNotExist) {
		return nil, statErr
	}
	dsn := url.URL{Scheme: "file", Path: path, RawQuery: "_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)&_txlock=immediate"}
	conn, err := sql.Open("sqlite", dsn.String())
	if err != nil {
		return nil, err
	}
	db := &DB{conn}
	db.SetMaxOpenConns(1)
	if err := db.migrate(ctx, migrateUp); err != nil {
		_ = db.Close()
		return nil, err
	}
	return db, nil
}

func (db *DB) migrate(ctx context.Context, schema string) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var owner, version, objects int
	if err := tx.QueryRowContext(ctx, `SELECT application_id, user_version,
		(SELECT count(*) FROM sqlite_schema)
		FROM pragma_application_id(), pragma_user_version()`).Scan(&owner, &version, &objects); err != nil {
		return err
	}
	if owner == applicationID && version == 2 {
		return tx.Commit()
	}
	if owner == 0 && version == 0 && objects == 0 {
		migration := schema + fmt.Sprintf("\nPRAGMA application_id=%d; PRAGMA user_version=1", applicationID)
		if _, err := tx.ExecContext(ctx, migration); err != nil {
			return err
		}
	} else if owner != applicationID || version != 1 {
		return errors.New("refusing to use an existing non-survey database")
	}
	// Earlier pilot runs have unknown declarations; do not fabricate them
	// from a later manifest. A fresh v2 import records its own evidence.
	if _, err := tx.ExecContext(ctx, migrateUpV2+"\nPRAGMA user_version=2"); err != nil {
		return err
	}
	return tx.Commit()
}

type Residuals struct {
	Mean float64 `json:"mean"`
	RMS  float64 `json:"rms"`
	SD   float64 `json:"population_sd"`
}

type Summary struct {
	RunID              string         `json:"run_id"`
	Paired             int            `json:"paired"`
	Ambiguous          int            `json:"ambiguous"`
	Unmatched          int            `json:"unmatched"`
	Unsupported        int            `json:"unsupported"`
	LidarTotal         int            `json:"lidar_total"`
	LidarUnpaired      int            `json:"lidar_unpaired"`
	SpeedComparisons   int            `json:"speed_comparisons"`
	RadialComparisons  int            `json:"radial_comparisons"`
	TimingNS           *Residuals     `json:"timing_residual_ns,omitempty"`
	RadarMinusLidarMPS *Residuals     `json:"radar_minus_lidar_mps,omitempty"`
	RadialResidualMPS  *Residuals     `json:"radial_residual_mps,omitempty"`
	CorrectionMethods  map[string]int `json:"correction_methods"`
}

type runningResiduals struct {
	n                         int
	mean, sumSquaredDev, norm float64
}

func (r *runningResiduals) add(value float64) {
	r.n++
	delta := value - r.mean
	r.mean += delta / float64(r.n)
	r.sumSquaredDev += delta * (value - r.mean)
	r.norm = math.Hypot(r.norm, value)
}

func (r runningResiduals) result() *Residuals {
	if r.n == 0 {
		return nil
	}
	return &Residuals{r.mean, r.norm / math.Sqrt(float64(r.n)), math.Sqrt(r.sumSquaredDev / float64(r.n))}
}

// Import records immutable inputs and one deterministic offline pairing run.
// A reused source key with different bytes or time rolls back the whole import.
func (db *DB) Import(ctx context.Context, input Survey, build string) (Summary, error) {
	s := input.normalise()
	if build == "" {
		return Summary{}, errors.New("build identity is required")
	}
	runID, err := digest(struct {
		Survey
		Model, Build string
	}{s, ModelVersion, build})
	if err != nil {
		return Summary{}, err
	}
	if err := s.validate(); err != nil {
		return Summary{}, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Summary{}, err
	}
	defer tx.Rollback()
	w := surveyWriter{ctx: ctx, tx: tx}
	if err := w.storeRun(s, runID, build); err != nil {
		return Summary{}, err
	}
	decisions := s.pair()
	summary := Summary{RunID: runID, LidarTotal: len(s.Lidar), CorrectionMethods: make(map[string]int)}
	var timing, speeds, radialResiduals runningResiduals
	for _, d := range decisions {
		radarID := radarKey(s.RadarSource.Source, d.radar.Key)
		var lidarID any
		switch d.status {
		case "paired":
			c := d.candidates[0]
			lidarID = s.LidarSource.key(observationRef{c.reading.FrameNS, c.reading.ClusterID})
			summary.Paired++
			timing.add(float64(c.residual))
		case "ambiguous":
			summary.Ambiguous++
		case "unmatched":
			summary.Unmatched++
		case "unsupported":
			summary.Unsupported++
		}
		if err := w.exec(`INSERT INTO pair_decision VALUES (?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT (run_id, radar_id) DO NOTHING`,
			runID, radarID, lidarID, d.alignedNS, d.uncertainty, d.status, d.reason); err != nil {
			return Summary{}, err
		}
		for _, c := range d.candidates {
			key := s.LidarSource.key(observationRef{c.reading.FrameNS, c.reading.ClusterID})
			if err := w.exec(`INSERT INTO pair_candidate VALUES (?, ?, ?, ?, ?, ?, NULLIF(?, ''))
				ON CONFLICT (run_id, radar_id, lidar_id) DO NOTHING`,
				runID, radarID, key, c.residual, c.target.Membership, c.target.Direction, c.target.Lane); err != nil {
				return Summary{}, err
			}
		}
		if d.status != "paired" {
			continue
		}
		lidarSpeed := d.candidates[0].reading.SpeedMPS
		var difference any
		if d.correctedMPS != nil {
			delta := *d.correctedMPS - lidarSpeed
			difference = delta
			speeds.add(delta)
			summary.SpeedComparisons++
		}
		var radarRadial, lidarRadial, radialDifference any
		if d.radial != nil {
			delta := d.radial.radarMPS - d.radial.lidarMPS
			radarRadial, lidarRadial, radialDifference = d.radial.radarMPS, d.radial.lidarMPS, delta
			radialResiduals.add(delta)
			summary.RadialComparisons++
		}
		summary.CorrectionMethods[d.speedReason]++
		if err := w.exec(`INSERT INTO speed_comparison VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT (run_id, radar_id) DO NOTHING`, runID, radarID, d.correctedMPS,
			lidarSpeed, difference, d.speedReason, radarRadial, lidarRadial, radialDifference); err != nil {
			return Summary{}, err
		}
	}
	summary.LidarUnpaired = summary.LidarTotal - summary.Paired
	summary.TimingNS, summary.RadarMinusLidarMPS, summary.RadialResidualMPS = timing.result(), speeds.result(), radialResiduals.result()
	if err := tx.Commit(); err != nil {
		return Summary{}, err
	}
	return summary, nil
}

type surveyWriter struct {
	ctx context.Context
	tx  *sql.Tx
}

func (w surveyWriter) exec(query string, args ...any) error {
	_, err := w.tx.ExecContext(w.ctx, query, args...)
	return err
}

func sourceID(kind string, source Source) string {
	return kind + "/sha256/" + source.SHA256
}

func radarKey(source Source, key string) string {
	id, _ := digest([2]string{sourceID("radar", source), key})
	return "radar/v1/" + id
}

func (w surveyWriter) storeRun(s Survey, runID, build string) error {
	radarSource := sourceID("radar", s.RadarSource.Source)
	lidarSource := sourceID("lidar", s.LidarSource.Source)
	for _, item := range []struct {
		id, kind string
		source   Source
	}{{radarSource, "radar", s.RadarSource.Source}, {lidarSource, "lidar", s.LidarSource.Source}} {
		if err := w.exec("INSERT INTO source VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING",
			item.id, item.kind, item.source.SHA256, item.source.Clock); err != nil {
			return err
		}
		row := w.tx.QueryRowContext(w.ctx, "SELECT native_clock FROM source WHERE id = ?", item.id)
		if err := requireStoredValue(row, item.source.Clock, "clock declaration", item.id); err != nil {
			return err
		}
	}
	settingsID, err := w.storeModel("radar_settings", s.RadarSource)
	if err != nil {
		return err
	}
	clockID, err := w.storeModel("clock_model", s.Clock)
	if err != nil {
		return err
	}
	geometryID, err := w.storeModel("geometry_model", s.Geometry)
	if err != nil {
		return err
	}
	// A coverage window consists of two integer timestamps.
	coverage, _ := json.Marshal(s.LidarCoverage)
	if err := w.exec(`INSERT INTO pairing_run (id, survey_id, placement_evidence, radar_source_id,
		lidar_source_id, lidar_estimator_id, radar_settings_id, clock_model_id,
		geometry_model_id, policy_version, build, pair_tolerance_ns, lidar_coverage,
		lidar_observation_source, lidar_pose_calibration)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (id) DO NOTHING`, runID, s.SurveyID, s.PlacementEvidence, radarSource, lidarSource,
		s.LidarEstimator, settingsID, clockID, geometryID, ModelVersion, build, s.PairToleranceNS, string(coverage),
		s.LidarSource.ObservationSource, s.LidarSource.PoseCalibration); err != nil {
		return err
	}
	for _, reading := range s.Radar {
		id := radarKey(s.RadarSource.Source, reading.Key)
		speed, _ := reportedSpeed(reading.RawEvent)
		times := observationTimes{reading.NativeNS, reading.ClockEpoch, reading.SensorUptimeNS, reading.HostWriteNS}
		if err := w.storeObservation(runID, radarSource, id, reading.Key, times, speed, string(reading.RawEvent)); err != nil {
			return err
		}
	}
	for _, reading := range s.Lidar {
		id := s.LidarSource.key(observationRef{reading.FrameNS, reading.ClusterID})
		payload := fmt.Sprintf(`{"frame_ns":%d,"cluster_id":%d}`, reading.FrameNS, reading.ClusterID)
		if err := w.storeObservation(runID, lidarSource, id, id, observationTimes{NativeNS: reading.NativeNS}, nil, payload); err != nil {
			return err
		}
		if err := w.exec(`INSERT INTO lidar_speed_estimate VALUES (?, ?, ?)
			ON CONFLICT (estimator_id, observation_id) DO NOTHING`, s.LidarEstimator, id, reading.SpeedMPS); err != nil {
			return err
		}
		row := w.tx.QueryRowContext(w.ctx, `SELECT speed_mps FROM lidar_speed_estimate
			WHERE estimator_id = ? AND observation_id = ?`, s.LidarEstimator, id)
		if err := requireStoredValue(row, reading.SpeedMPS, "LiDAR estimate", id); err != nil {
			return err
		}
	}
	return nil
}

func (w surveyWriter) storeModel(table string, value any) (string, error) {
	record, err := json.Marshal(value)
	if err != nil {
		return "", err
	}
	id := digestBytes(record)
	// Table names are selected by storeRun, never from the manifest.
	err = w.exec("INSERT INTO "+table+" VALUES (?, ?) ON CONFLICT (id) DO NOTHING", id, string(record))
	return id, err
}

type observationTimes struct {
	NativeNS              int64
	Epoch                 string
	UptimeNS, HostWriteNS *int64
}

func (w surveyWriter) storeObservation(run, source, id, key string, times observationTimes, speed *float64, payload string) error {
	// The fingerprint input contains strings and integer timestamps only.
	evidence, _ := json.Marshal(struct {
		Source, Payload string
		Times           observationTimes
	}{source, payload, times})
	fingerprint := digestBytes(evidence)
	if err := w.exec(`INSERT INTO observation VALUES (?, ?, ?, ?, NULLIF(?, ''), ?, ?, ?, ?, ?)
		ON CONFLICT (id) DO NOTHING`, id, source, key, times.NativeNS, times.Epoch,
		times.UptimeNS, times.HostWriteNS, speed, payload, fingerprint); err != nil {
		return err
	}
	row := w.tx.QueryRowContext(w.ctx, "SELECT fingerprint FROM observation WHERE id = ?", id)
	if err := requireStoredValue(row, fingerprint, "observation", id); err != nil {
		return err
	}
	return w.exec("INSERT INTO run_observation VALUES (?, ?) ON CONFLICT (run_id, observation_id) DO NOTHING", run, id)
}

func requireStoredValue[T comparable](row *sql.Row, want T, kind, id string) error {
	var stored T
	if err := row.Scan(&stored); err != nil {
		return fmt.Errorf("read immutable %s %s: %w", kind, id, err)
	}
	if stored != want {
		return fmt.Errorf("immutable %s %s conflicts with earlier import", kind, id)
	}
	return nil
}
