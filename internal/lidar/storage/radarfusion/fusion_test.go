package radarfusion

import (
	"database/sql"
	_ "embed"
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
)

//go:embed migrations/000001_survey.down.sql
var migrateDown string

func syntheticSurvey(t *testing.T) Survey {
	t.Helper()
	bytes, err := os.ReadFile("../../../../cmd/tools/radar-lidar-survey/testdata/synthetic.json")
	if err != nil {
		t.Fatal(err)
	}
	var s Survey
	if err := json.Unmarshal(bytes, &s); err != nil {
		t.Fatal(err)
	}
	return s
}

func TestDeterministicSurveyImport(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "survey.db")
	db, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := syntheticSurvey(t)
	first, err := db.Import(ctx, s, "test")
	if err != nil {
		t.Fatal(err)
	}
	if first.Paired != 1 || first.Ambiguous != 1 || first.Unmatched != 1 || first.Unsupported != 2 ||
		first.LidarUnpaired != 4 || first.SpeedComparisons != 1 || first.TimingNS.Mean != 10_000 ||
		math.Abs(first.RadarMinusLidarMPS.Mean-1) > 1e-12 || first.RadialComparisons != 1 ||
		math.Abs(first.RadialResidualMPS.Mean-0.5) > 1e-12 {
		t.Fatalf("unexpected summary %+v", first)
	}
	assertCount(t, db, "pair_candidate", 4)
	assertCount(t, db, "observation", 10)
	var key, input string
	if err := db.QueryRow(`SELECT source_key, raw_event FROM observation WHERE source_key = 'two-lanes'`).Scan(&key, &input); err != nil ||
		key != "two-lanes" || input != string(s.Radar[1].RawEvent) {
		t.Fatalf("raw JSON did not round trip: %q %q %v", key, input, err)
	}
	slices.Reverse(s.Radar)
	slices.Reverse(s.Lidar)
	slices.Reverse(s.Geometry.Targets)
	again, err := db.Import(ctx, s, "test")
	if err != nil || !reflect.DeepEqual(first, again) {
		t.Fatalf("reimport differs: %+v %v", again, err)
	}
	assertCount(t, db, "pairing_run", 1)
	assertCount(t, db, "observation", 10)
	assertCount(t, db, "pair_decision", 5)
	s.Radar[0].RawEvent = json.RawMessage(`{"speed":1}`)
	if _, err := db.Import(ctx, s, "test"); err == nil || !strings.Contains(err.Error(), "immutable observation") {
		t.Fatalf("unexpected conflict result: %v", err)
	}
	assertCount(t, db, "pairing_run", 1)
	assertCount(t, db, "observation", 10)
}

func TestVersionedCorrectionAndDirection(t *testing.T) {
	ctx := t.Context()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "survey.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := syntheticSurvey(t)
	for _, tc := range []struct {
		correction string
		angle      *float64
		method     string
		speed      *float64
	}{
		{"unknown", nil, "unknown_correction", nil},
		{"firmware_corrected", nil, "unknown_upstream_angle", nil},
		{"firmware_corrected", new(30.0), "firmware_corrected", new(5.0)},
		{"application_corrected", new(21.0), "application_corrected", new(5.0)},
	} {
		s.RadarSource.Correction, s.RadarSource.AppliedApproachDeg = tc.correction, tc.angle
		out, err := db.Import(ctx, s, "test")
		if err != nil || out.Paired != 1 || out.CorrectionMethods[tc.method] != 1 {
			t.Fatalf("%s: got %+v, %v", tc.method, out, err)
		}
		var stored *float64
		err = db.QueryRow("SELECT radar_mps FROM speed_comparison WHERE run_id=?", out.RunID).Scan(&stored)
		if err != nil || !reflect.DeepEqual(stored, tc.speed) {
			t.Fatalf("%s: incorrect speed %v, %v", tc.method, stored, err)
		}
	}
	assertCount(t, db, "observation", 10)
	assertCount(t, db, "clock_model", 1)
	assertCount(t, db, "geometry_model", 1)
	assertCount(t, db, "radar_settings", 4)
	s.RadarSource.PositiveDirection = "unknown"
	out, err := db.Import(ctx, s, "test")
	if err != nil || out.Paired != 0 || out.Ambiguous != 2 || out.Unmatched != 1 {
		t.Fatalf("unknown direction must remain unresolved: %+v, %v", out, err)
	}
}

func TestLidarEstimateVersion(t *testing.T) {
	ctx := t.Context()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "survey.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := syntheticSurvey(t)
	if _, err := db.Import(ctx, s, "test"); err != nil {
		t.Fatal(err)
	}
	s.Lidar[0].SpeedMPS = 10
	if _, err := db.Import(ctx, s, "test"); err == nil || !strings.Contains(err.Error(), "immutable LiDAR estimate") {
		t.Fatalf("unexpected estimate conflict result: %v", err)
	}
	s.LidarEstimator = "synthetic-speed-reference-v2"
	out, err := db.Import(ctx, s, "test")
	if err != nil || out.SpeedComparisons != 1 || math.Abs(out.RadarMinusLidarMPS.Mean) > 1e-12 {
		t.Fatalf("new estimate did not create its own comparison: %+v, %v", out, err)
	}
	assertCount(t, db, "observation", 10)
	assertCount(t, db, "lidar_speed_estimate", 10)
	assertCount(t, db, "pairing_run", 2)
}

func TestCompetingRadarAndUncertainty(t *testing.T) {
	s := syntheticSurvey(t)
	s.Radar = append(s.Radar, RadarReading{Key: "another", NativeNS: 2_000_000_000, ClockEpoch: "synthetic-boot-1", RawEvent: json.RawMessage(`{"speed":5}`)})
	s = s.normalise()
	if err := s.validate(); err != nil {
		t.Fatal(err)
	}
	for _, d := range s.pair() {
		if (d.radar.Key == "near" || d.radar.Key == "another") && d.reason != "multiple_radar_claims" {
			t.Fatalf("expected competing radar claims: %+v", d)
		}
	}
	s = syntheticSurvey(t).normalise()
	s.PairToleranceNS = 25_000
	for _, d := range s.pair() {
		if d.radar.Key == "near" && d.reason != "clock_uncertainty" {
			t.Fatalf("expected unsupported clock uncertainty: %+v", d)
		}
	}
}

func TestSurveyMigrationRoundTripAndIsolation(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "survey.db")
	db, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Import(ctx, syntheticSurvey(t), "test"); err != nil {
		t.Fatal(err)
	}
	// The disposable rollback removes the schema and resets its header.
	if _, err := db.ExecContext(ctx, migrateDown); err != nil {
		t.Fatal(err)
	}
	assertCount(t, db, "sqlite_schema", 0)
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db, err = Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	assertCount(t, db, "observation", 0)

	otherPath := filepath.Join(t.TempDir(), "other.db")
	other, err := sql.Open("sqlite", otherPath)
	if err != nil {
		t.Fatal(err)
	}
	defer other.Close()
	if _, err := other.Exec("CREATE TABLE radar_data (id INTEGER)"); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(ctx, otherPath); err == nil || !strings.Contains(err.Error(), "non-survey") {
		t.Fatalf("expected foreign database refusal: %v", err)
	}
	if _, err := other.Exec("INSERT INTO radar_data VALUES (1)"); err != nil {
		t.Fatal(err)
	}
}

func assertCount(t *testing.T, db *DB, table string, want int) {
	t.Helper()
	var count int
	if err := db.QueryRowContext(t.Context(), "SELECT count(*) FROM "+table).Scan(&count); err != nil || count != want {
		t.Fatalf("%s count = %d, want %d (%v)", table, count, want, err)
	}
}

func TestRejectInvalidEvidence(t *testing.T) {
	tests := []struct {
		name string
		edit func(*Survey)
	}{
		{"missing placement", func(s *Survey) { s.PlacementEvidence = "" }},
		{"invalid source digest", func(s *Survey) { s.RadarSource.SHA256 = "bad" }},
		{"missing observation source", func(s *Survey) { s.LidarSource.ObservationSource = "" }},
		{"unknown unit token", func(s *Survey) { s.RadarSource.Unit = "knots" }},
		{"unproven settings", func(s *Survey) { s.RadarSource.SettingsEvidence = "" }},
		{"inconsistent correction", func(s *Survey) { s.RadarSource.AppliedApproachDeg = new(21.0) }},
		{"invalid beam angle", func(s *Survey) { s.Geometry.ApproachDeg = new(91.0) }},
		{"negative tolerance", func(s *Survey) { s.PairToleranceNS = -1 }},
		{"no recorded coverage", func(s *Survey) { s.LidarCoverage = nil }},
		{"overlapping coverage", func(s *Survey) { s.LidarCoverage[1].StartNS = s.LidarCoverage[0].StartNS }},
		{"missing clock segments", func(s *Survey) { s.Clock.Segments = nil }},
		{"unbounded drift", func(s *Survey) { s.Clock.Segments[0].DriftPPM = 1e9 }},
		{"clock reset without mapping", func(s *Survey) { s.Clock.Segments[1].AlignedStartNS = 1 }},
		{"negative clock epoch", func(s *Survey) { s.Clock.Segments[0].StartNS = -1 }},
		{"aligned epoch overflow", func(s *Survey) { s.Clock.Segments[0].AlignedStartNS = maxTimestamp }},
		{"duplicate radar key", func(s *Survey) { s.Radar[1].Key = s.Radar[0].Key }},
		{"invalid radar event", func(s *Survey) { s.Radar[0].RawEvent = json.RawMessage(`[]`) }},
		{"boolean speed", func(s *Survey) { s.Radar[0].RawEvent = json.RawMessage(`{"speed":true}`) }},
		{"invalid speed text", func(s *Survey) { s.Radar[0].RawEvent = json.RawMessage(`{"speed":"five"}`) }},
		{"nonfinite speed text", func(s *Survey) { s.Radar[0].RawEvent = json.RawMessage(`{"speed":"NaN"}`) }},
		{"duplicate LiDAR key", func(s *Survey) { s.Lidar[1] = s.Lidar[0] }},
		{"geometry for unknown observation", func(s *Survey) { s.Geometry.Targets[0].ClusterID = 42 }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := syntheticSurvey(t)
			tc.edit(&s)
			if err := s.normalise().validate(); err == nil {
				t.Fatal("invalid survey was accepted")
			}
		})
	}
}

func TestClockAndBeamAdmissions(t *testing.T) {
	s := syntheticSurvey(t).normalise()
	for i := range s.Geometry.Targets {
		if s.Geometry.Targets[i].ClusterID == 1 {
			s.Geometry.Targets = slices.Delete(s.Geometry.Targets, i, i+1)
			break
		}
	}
	for _, d := range s.pair() {
		if d.radar.Key == "near" && d.reason != "unknown_beam_membership" {
			t.Fatalf("unreviewed beam candidate was lost: %+v", d)
		}
	}
	negative := -5.0
	if d := s.RadarSource.direction(&negative); d != "receding" {
		t.Fatalf("negative speed in approaching-positive mode implies %q", d)
	}
	s.RadarSource.PositiveDirection = "receding"
	if d := s.RadarSource.direction(&negative); d != "approaching" {
		t.Fatalf("negative speed in receding-positive mode implies %q", d)
	}
	s.Geometry.RecedeDeg = new(30.0)
	s.RadarSource.Unit = "mph"
	speed, method := s.correctedSpeed(10, "receding")
	if speed == nil || math.Abs(*speed-4.4704/math.Cos(math.Pi/6)) > 1e-12 || method != "geometry_cosine" {
		t.Fatalf("unexpected signed geometry conversion %v (%s)", speed, method)
	}
	for _, tc := range []struct {
		unit   string
		dir    string
		value  float64
		reason string
	}{
		{"unknown", "approaching", 5, "unknown_units"},
		{"m/s", "receding", 5, "unknown_geometry_angle"},
		{"m/s", "approaching", math.MaxFloat64, "speed_overflow"},
	} {
		s.RadarSource.Unit, s.Geometry.RecedeDeg = tc.unit, nil
		if speed, reason := s.correctedSpeed(tc.value, tc.dir); speed != nil || reason != tc.reason {
			t.Fatalf("expected suppression %s, saw %v (%s)", tc.reason, speed, reason)
		}
	}
	if speed, err := reportedSpeed(json.RawMessage(`{"magnitude":40}`)); speed != nil || err != nil {
		t.Fatalf("magnitude-only record has no speed: %v %v", speed, err)
	}
}

func TestImportRollbackAfterDatabaseFailure(t *testing.T) {
	for _, table := range []string{"source", "radar_settings", "clock_model", "geometry_model",
		"pairing_run", "observation", "run_observation", "lidar_speed_estimate",
		"pair_decision", "pair_candidate", "speed_comparison"} {
		t.Run(table, func(t *testing.T) {
			ctx := t.Context()
			db, err := Open(ctx, filepath.Join(t.TempDir(), "survey.db"))
			if err != nil {
				t.Fatal(err)
			}
			defer db.Close()
			if _, err := db.Exec(`CREATE TRIGGER break_import BEFORE INSERT ON ` + table +
				` BEGIN SELECT RAISE(ABORT, 'forced survey write failure'); END`); err != nil {
				t.Fatal(err)
			}
			if _, err := db.Import(ctx, syntheticSurvey(t), "test"); err == nil ||
				!strings.Contains(err.Error(), "forced survey write failure") {
				t.Fatalf("unexpected import result: %v", err)
			}
			assertCount(t, db, "observation", 0)
			assertCount(t, db, "pairing_run", 0)
			if _, err := db.Exec("DROP TRIGGER break_import"); err != nil {
				t.Fatal(err)
			}
			if _, err := db.Import(ctx, syntheticSurvey(t), "test"); err != nil {
				t.Fatalf("retry failed: %v", err)
			}
		})
	}
}

func TestDistinctClockEpochsAndRadialOnlyNearPerpendicular(t *testing.T) {
	ctx := t.Context()
	db, err := Open(ctx, filepath.Join(t.TempDir(), "survey.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := syntheticSurvey(t)
	second := &s.Clock.Segments[1]
	second.ClockEpoch = "synthetic-boot-2"
	second.StartNS, second.EndNS = 1_000_000_000, 3_000_000_000
	s.LidarCoverage[1].StartNS = 11_100_000_000
	radar := &s.Radar[4]
	radar.ClockEpoch = second.ClockEpoch
	radar.NativeNS = s.Radar[0].NativeNS
	s.Geometry.ApproachDeg = new(89.0)
	out, err := db.Import(ctx, s, "test")
	if err != nil || out.Paired != 2 || out.SpeedComparisons != 0 || out.RadialComparisons != 2 ||
		out.CorrectionMethods["near_perpendicular"] != 2 {
		t.Fatalf("unexpected epoch and projection results: %+v %v", out, err)
	}
	var first, next int64
	err = db.QueryRow(`SELECT min(aligned_ns), max(aligned_ns)
		FROM pair_decision WHERE status = 'paired'`).Scan(&first, &next)
	if err != nil || first != 2_200_100_000 || next != 11_200_000_000 {
		t.Fatalf("clock mappings for equal native times: %d, %d (%v)", first, next, err)
	}
	var epoch string
	var native, uptime, write int64
	err = db.QueryRow(`SELECT clock_epoch, native_ns, sensor_uptime_ns, host_write_ns
		FROM observation WHERE source_key = 'near'`).Scan(&epoch, &native, &uptime, &write)
	if err != nil || epoch != "synthetic-boot-1" || native != 2_000_000_000 ||
		uptime != 2_000_000_000 || write != 2_200_300_000 {
		t.Fatalf("source clocks were lost: %q %d %d %d (%v)", epoch, native, uptime, write, err)
	}
}

func TestSignedRadialProjection(t *testing.T) {
	s := syntheticSurvey(t)
	s.Geometry.RecedeDeg = new(60.0)
	projected := s.radialSpeed(-5, 9, "receding")
	if projected == nil || projected.radarMPS != -5 || math.Abs(projected.lidarMPS+4.5) > 1e-12 {
		t.Fatalf("unexpected signed projection: %+v", projected)
	}
	s.RadarSource.Correction = "firmware_corrected"
	if projected := s.radialSpeed(-5, 9, "receding"); projected != nil {
		t.Fatalf("a firmware-corrected report is not a radial measurement: %+v", projected)
	}
}

func TestIdenticalAcquisitionTimesRetainFrameIdentity(t *testing.T) {
	s := syntheticSurvey(t)
	s.Lidar = []LidarReading{
		{NativeNS: 4_200_300_000, FrameNS: 4_200_000_000, ClusterID: 1},
		{NativeNS: 4_200_300_000, FrameNS: 4_100_000_000, ClusterID: 1},
	}
	ordered := s.normalise().Lidar
	if ordered[0].FrameNS != 4_100_000_000 || ordered[1].FrameNS != 4_200_000_000 {
		t.Fatalf("acquisition timestamp tie changed frame ordering: %+v", ordered)
	}
}

func TestOverlappingNativeWindowsCannotShareAnEpoch(t *testing.T) {
	s := syntheticSurvey(t)
	s.Clock.Segments[1].StartNS = s.Clock.Segments[0].EndNS - 1
	if err := s.normalise().validate(); err == nil || !strings.Contains(err.Error(), "clock segments") {
		t.Fatalf("overlapping native windows error = %v", err)
	}
}

func TestCoveredAcrossAdjacentWindows(t *testing.T) {
	windows := []Window{{100, 200}, {200, 300}, {300, 400}, {401, 500}}
	for _, tc := range []struct {
		name   string
		lo, hi int64
		want   bool
	}{
		{"within one", 190, 199, true},
		{"touching boundary", 190, 200, true},
		{"across two", 190, 210, true},
		{"across three", 190, 399, true},
		{"start on next window", 200, 210, true},
		{"point on boundary", 300, 300, true},
		{"half-open endpoint", 390, 400, false},
		{"one timestamp gap", 390, 410, false},
		{"before coverage", 99, 110, false},
		{"after coverage", 500, 510, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := covered(windows, tc.lo, tc.hi); got != tc.want {
				t.Fatalf("covered(%d, %d) = %v, want %v", tc.lo, tc.hi, got, tc.want)
			}
		})
	}
}

func TestPairCoverageContiguousUnion(t *testing.T) {
	for _, tc := range []struct {
		name string
		gap  int64
		want string
	}{
		{"touching", 0, "unique_supported_candidate"},
		{"one nanosecond gap", 1, "lidar_coverage_gap"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := syntheticSurvey(t).normalise()
			const boundary = 2_200_100_000
			s.LidarCoverage = []Window{
				{s.LidarCoverage[0].StartNS, boundary},
				{boundary + tc.gap, s.LidarCoverage[0].EndNS},
				s.LidarCoverage[1],
			}
			if err := s.validate(); err != nil {
				t.Fatal(err)
			}
			for _, d := range s.pair() {
				if d.radar.Key == "near" && d.reason != tc.want {
					t.Fatalf("unexpected decision: %+v", d)
				}
			}
		})
	}
}
